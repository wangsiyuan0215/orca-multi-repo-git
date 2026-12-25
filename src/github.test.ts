import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { githubSlug, readActions, readJobs, runAction, stateOf } from './github'
import { nodeBin } from './test-support'
import * as main from './worker'

function git(cwd: string, args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
}

function initRepo(dir: string, remote: string): void {
  git(dir, ['init', '-b', 'main'])
  git(dir, ['config', 'user.email', 'git@example.test'])
  git(dir, ['config', 'user.name', 'Git Test'])
  writeFileSync(join(dir, 'README.md'), 'hello\n')
  git(dir, ['add', 'README.md'])
  git(dir, ['commit', '-m', 'init'])
  if (remote) git(dir, ['remote', 'add', 'origin', remote])
}

const at = '2026-12-23T08:00:00Z'
const RUNS = [
  { databaseId: 11, workflowName: 'test', displayTitle: 'broken', event: 'push', status: 'completed', conclusion: 'failure', createdAt: at, updatedAt: at, url: 'https://github.com/me/demo/actions/runs/11' },
  { databaseId: 12, workflowName: 'test', displayTitle: 'busy', event: 'push', status: 'in_progress', conclusion: '', createdAt: at, updatedAt: at, url: 'https://github.com/me/demo/actions/runs/12' },
  { databaseId: 13, workflowName: 'lint', displayTitle: 'fine', event: 'pull_request', status: 'completed', conclusion: 'success', createdAt: '0001-01-01T00:00:00Z', updatedAt: at, url: 'https://github.com/me/demo/actions/runs/13' }
]
const JOBS = [
  { id: 1, name: 'mac', status: 'completed', conclusion: 'success', started_at: '2026-12-23T08:00:00Z', completed_at: '2026-12-23T08:01:12Z', html_url: 'u1' },
  { id: 2, name: 'win', status: 'in_progress', conclusion: null, started_at: '2020-01-01T00:00:00Z', completed_at: null, html_url: 'u2' },
  { id: 3, name: 'queued', status: 'queued', conclusion: null, started_at: null, completed_at: null, html_url: 'u3' }
]

/** A fake `gh`: logs its arguments and answers from MODE (ok | auth | fail). */
function fakeGh(dir: string): { log: string; mode: (value: string) => void } {
  const log = join(dir, 'gh.log')
  const modeFile = join(dir, 'gh.mode')
  writeFileSync(modeFile, 'ok')
  writeFileSync(log, '')
  const bin = nodeBin(
    dir,
    'gh',
    `const fs = require('fs')
const args = process.argv.slice(2)
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n')
const mode = fs.readFileSync(${JSON.stringify(modeFile)}, 'utf8')
if (mode === 'auth') { process.stderr.write('To get started with GitHub CLI, please run:  gh auth login\\n'); process.exit(4) }
if (mode === 'fail') { process.stderr.write('HTTP 404: Not Found\\nmore detail\\n'); process.exit(1) }
if (mode === 'slow') setTimeout(() => {}, 60000)
if (mode === 'conflict' && args[1] === 'cancel') { process.stderr.write('Cannot cancel a workflow run that is completed\\n'); process.exit(1) }
if (args[1] === 'list') process.stdout.write(${JSON.stringify(JSON.stringify(RUNS))})
if (args[0] === 'api') process.stdout.write(${JSON.stringify(JSON.stringify({ jobs: JOBS }))})
`
  )
  process.env.MULTI_REPO_GIT_GH = bin
  return { log, mode: (value) => writeFileSync(modeFile, value) }
}

const calls = (log: string): string[][] =>
  readFileSync(log, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as string[])

async function waitForCalls(log: string, count: number): Promise<void> {
  while (calls(log).length < count) await new Promise((done) => setTimeout(done, 20))
}

test('parses github.com remotes only', () => {
  assert.equal(githubSlug('git@github.com:me/demo.git'), 'me/demo')
  assert.equal(githubSlug('https://github.com/me/demo'), 'me/demo')
  assert.equal(githubSlug('https://token@github.com/me/demo.git/'), 'me/demo')
  assert.equal(githubSlug('ssh://git@ssh.github.com:443/me/my.repo.git'), 'me/my.repo')
  assert.equal(githubSlug('https://gitlab.com/me/demo.git'), null)
  assert.equal(githubSlug('https://github.com/me'), null)
  assert.equal(githubSlug(''), null)
})

test('maps run status and conclusion to one state', () => {
  assert.equal(stateOf('queued', null), 'running')
  assert.equal(stateOf('COMPLETED', 'SUCCESS'), 'passed')
  assert.equal(stateOf('completed', 'cancelled'), 'cancelled')
  assert.equal(stateOf('completed', 'timed_out'), 'failed')
  assert.equal(stateOf('completed', 'skipped'), 'idle')
  assert.equal(stateOf('completed', null), 'idle')
})

test('lists runs per viewed branch, re-runs and cancels only listed runs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gh-'))
  const previous = process.env.MULTI_REPO_GIT_GH
  try {
    const repo = join(root, 'repo')
    const other = join(root, 'other')
    const plain = join(root, 'plain')
    for (const dir of [repo, other, plain]) mkdirSync(dir)
    initRepo(repo, 'git@github.com:me/demo.git')
    initRepo(other, 'https://github.com/me/other.git')
    initRepo(plain, 'https://gitlab.com/me/plain.git')
    git(repo, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
    git(repo, ['branch', '--set-upstream-to=origin/main'])
    git(repo, ['branch', 'local-only'])
    git(repo, ['branch', 'tracked'])
    git(repo, ['branch', '--set-upstream-to=origin/main', 'tracked'])
    git(repo, ['remote', 'add', 'upstream', 'https://github.com/org/demo'])
    git(repo, ['update-ref', 'refs/remotes/upstream/feat/x', 'HEAD'])
    git(other, ['checkout', '--detach'])
    const gh = fakeGh(root)

    const snap = await readActions([{ path: repo }, { path: other }, { path: plain }, { path: repo, view: '-bad' }])
    assert.equal(snap.gh, 'ok')
    assert.deepEqual(
      snap.repos.map((item) => [item.path, item.slug, item.branch, item.runs.length]),
      [
        [repo, 'me/demo', 'main', 3],
        [other, 'me/other', '', 0]
      ]
    )
    const runs = snap.repos[0]!.runs
    assert.deepEqual(runs.map((run) => run.state), ['failed', 'running', 'passed'])
    assert.equal(runs[0]!.createdAt, Date.parse('2026-12-23T08:00:00Z'))
    assert.equal(runs[2]!.createdAt, null)
    assert.deepEqual(calls(gh.log), [['run', 'list', '-R', 'me/demo', '--branch', 'main', '--limit', '10', '--json', 'databaseId,workflowName,displayTitle,event,status,conclusion,createdAt,updatedAt,url']])

    // Cached for 30 s; `fresh` asks again. Views resolve to the branch name on its own remote.
    await readActions([{ path: repo }])
    assert.equal(calls(gh.log).length, 1)
    const views = await readActions(
      [
        { path: repo, view: 'upstream/feat/x' },
        { path: repo, view: 'local-only' },
        { path: repo, view: 'tracked' }
      ],
      true
    )
    assert.deepEqual(
      views.repos.map((item) => [item.slug, item.branch]),
      [
        ['org/demo', 'feat/x'],
        ['me/demo', 'local-only'],
        ['me/demo', 'main']
      ]
    )

    const jobs = await readJobs(repo, 11)
    assert.deepEqual(jobs.map((job) => [job.name, job.state, job.seconds]), [
      ['mac', 'passed', 72],
      ['win', 'running', jobs[1]!.seconds],
      ['queued', 'running', null]
    ])
    assert.equal((jobs[1]!.seconds ?? 0) > 0, true)
    assert.deepEqual(calls(gh.log).at(-1), ['api', 'repos/me/demo/actions/runs/11/jobs?per_page=100'])

    // Jobs of a finished run, and of a running one for 10 s, come from the cache; parallel asks share one call.
    const before = calls(gh.log).length
    await Promise.all([readJobs(repo, 11), readJobs(repo, 12), readJobs(repo, 12)])
    assert.equal(calls(gh.log).length, before + 1)
    await readJobs(repo, 12)
    assert.equal(calls(gh.log).length, before + 1)

    await assert.rejects(readJobs(repo, 99), /Unknown workflow run/)
    await assert.rejects(runAction(repo, 12, 'rerun'), /cannot do that now/)
    await assert.rejects(runAction(repo, 11, 'cancel'), /cannot do that now/)
    await assert.rejects(runAction(repo, 13, 'rerunFailed'), /cannot do that now/)

    const rerun = await runAction(repo, 11, 'rerunFailed')
    assert.equal(rerun.slug, 'me/demo')
    assert.deepEqual(calls(gh.log).at(-2), ['run', 'rerun', '11', '-R', 'me/demo', '--failed'])
    await runAction(repo, 13, 'rerun')
    assert.deepEqual(calls(gh.log).at(-2), ['run', 'rerun', '13', '-R', 'me/demo'])
    const cancelled = await runAction(repo, 12, 'cancel')
    assert.deepEqual(calls(gh.log).at(-2), ['run', 'cancel', '12', '-R', 'me/demo'])
    assert.equal(cancelled.branch, 'main')

    // GitHub's 409 for a run still listed as running falls back to force-cancel; other failures surface.
    gh.mode('conflict')
    await runAction(repo, 12, 'cancel')
    assert.deepEqual(calls(gh.log).at(-2), ['api', '-X', 'POST', 'repos/me/demo/actions/runs/12/force-cancel'])
    gh.mode('fail')
    await assert.rejects(runAction(repo, 12, 'cancel'), /HTTP 404/)
    gh.mode('ok')

    // A run listed only under a viewed branch; the remote then moves off GitHub, so the listed repo comes back.
    await readActions([{ path: other, view: 'main' }])
    git(other, ['remote', 'set-url', 'origin', 'https://gitlab.com/me/other.git'])
    const moved = await runAction(other, 11, 'rerun')
    assert.deepEqual([moved.slug, moved.branch], ['me/other', 'main'])
    assert.deepEqual(calls(gh.log).at(-1), ['run', 'rerun', '11', '-R', 'me/other'])

    // Aborting kills the running gh; the aborted load is neither cached nor reported as a repo error.
    gh.mode('slow')
    const stop = new AbortController()
    const slow = readActions([{ path: repo }], true, stop.signal)
    const count = calls(gh.log).length
    await waitForCalls(gh.log, count + 1)
    const started = Date.now()
    stop.abort()
    await assert.rejects(slow, { name: 'AbortError' })
    assert.equal(Date.now() - started < 5000, true)
    await assert.rejects(readActions([{ path: repo }], false, stop.signal), { name: 'AbortError' })
    assert.equal(calls(gh.log).length, count + 1)
    gh.mode('ok')
    assert.equal((await readActions([{ path: repo }])).repos[0]?.runs.length, 3)
    assert.equal(calls(gh.log).length, count + 2)

    gh.mode('fail')
    const failed = await readActions([{ path: repo }], true)
    assert.equal(failed.repos[0]?.error, 'HTTP 404: Not Found')
    assert.deepEqual(failed.repos[0]?.runs, [])

    gh.mode('auth')
    assert.deepEqual(await readActions([{ path: repo }], true), { gh: 'unauthenticated', repos: [] })

    process.env.MULTI_REPO_GIT_GH = join(root, 'no-such-gh')
    assert.deepEqual(await readActions([{ path: repo }], true), { gh: 'missing', repos: [] })
    // A failed jobs read is not cached.
    await assert.rejects(readJobs(repo, 13), /not installed/)
    await assert.rejects(readJobs(repo, 13), /not installed/)
  } finally {
    if (previous === undefined) delete process.env.MULTI_REPO_GIT_GH
    else process.env.MULTI_REPO_GIT_GH = previous
    rmSync(root, { recursive: true, force: true })
  }
})

test('serves Actions requests for scanned repos only', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gh-worker-'))
  const previous = process.env.MULTI_REPO_GIT_GH
  try {
    initRepo(root, 'git@github.com:me/demo.git')
    const gh = fakeGh(root)
    const host = mockHost({
      // The remote is github.com: no background fetch over the network from a test.
      storage: { autoFetch: false },
      results: {
        'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': {
          workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
          truncated: false
        }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = await worker.request('scm.actions', { views: { [root]: 'main', other: 3 } as never, fresh: true })
    assert.equal(snap.repos[0]?.branch, 'main')
    assert.equal((await worker.request('scm.actions', {} as never)).repos.length, 1)
    assert.equal((await worker.request('scm.actions', { views: 'x' } as never)).repos.length, 1)

    // A newer Actions request from the same panel aborts the one still running.
    gh.mode('slow')
    const count = calls(gh.log).length
    const stale = assert.rejects(worker.request('scm.actions', { fresh: true }), /abort/i)
    await waitForCalls(gh.log, count + 1)
    gh.mode('ok')
    const latest = await worker.request('scm.actions', {})
    assert.equal(latest.repos[0]?.runs.length, 3)
    await stale
    const { jobs } = await worker.request('scm.actionJobs', { path: root, runId: 11 })
    assert.equal(jobs.length, 3)
    const after = await worker.request('scm.actionOp', { path: root, runId: 11, op: 'rerunFailed' })
    assert.equal(after.slug, 'me/demo')
    assert.deepEqual(calls(gh.log).at(-2), ['run', 'rerun', '11', '-R', 'me/demo', '--failed'])

    await assert.rejects(worker.request('scm.actionJobs', { path: root, runId: 0 }), /Invalid workflow run/)
    await assert.rejects(worker.request('scm.actionJobs', { path: root } as never), /Invalid workflow run/)
    await assert.rejects(worker.request('scm.actionOp', { path: root, runId: 11, op: 'delete' } as never), /Unknown Actions operation/)
    await assert.rejects(worker.request('scm.actionOp', { path: tmpdir(), runId: 11, op: 'rerun' }), /Unknown repository/)
    await worker.deactivate()
  } finally {
    if (previous === undefined) delete process.env.MULTI_REPO_GIT_GH
    else process.env.MULTI_REPO_GIT_GH = previous
    rmSync(root, { recursive: true, force: true })
  }
})
