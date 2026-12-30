import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { githubSlug, readActions, readIssues, readJobs, repoSlug, runAction, stateOf } from './github'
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
const RUN_FIELDS = 'databaseId,workflowName,displayTitle,event,status,conclusion,createdAt,updatedAt,url,headBranch'
const RUNS = [
  { databaseId: 11, workflowName: 'test', displayTitle: 'broken', event: 'push', status: 'completed', conclusion: 'failure', createdAt: at, updatedAt: at, url: 'https://github.com/me/demo/actions/runs/11', headBranch: 'main' },
  { databaseId: 12, workflowName: 'test', displayTitle: 'busy', event: 'push', status: 'in_progress', conclusion: '', createdAt: at, updatedAt: at, url: 'https://github.com/me/demo/actions/runs/12', headBranch: 'main' },
  { databaseId: 13, workflowName: 'lint', displayTitle: 'fine', event: 'pull_request', status: 'completed', conclusion: 'success', createdAt: '0001-01-01T00:00:00Z', updatedAt: at, url: 'https://github.com/me/demo/actions/runs/13', headBranch: 'local-only' },
  { databaseId: 14, workflowName: 'fork', displayTitle: 'remote', event: 'push', status: 'completed', conclusion: 'success', createdAt: at, updatedAt: at, url: 'https://github.com/org/demo/actions/runs/14', headBranch: 'feat/x' }
]
const JOBS = [
  { id: 1, name: 'mac', status: 'completed', conclusion: 'success', started_at: '2026-12-23T08:00:00Z', completed_at: '2026-12-23T08:01:12Z', html_url: 'u1' },
  { id: 2, name: 'win', status: 'in_progress', conclusion: null, started_at: '2020-01-01T00:00:00Z', completed_at: null, html_url: 'u2' },
  { id: 3, name: 'queued', status: 'queued', conclusion: null, started_at: null, completed_at: null, html_url: 'u3' }
]
const OPEN_ISSUES = Array.from({ length: 105 }, (_, index) => ({
  number: 100 + index,
  title: 'Open issue ' + index,
  state: 'OPEN',
  url: 'https://github.com/me/demo/issues/' + (100 + index),
  createdAt: at,
  updatedAt: at,
  author: index === 0 ? { login: 'alice' } : index === 1 ? null : { login: 'george' },
  labels: {
    nodes:
      index === 0
        ? [{ name: 'bug' }, { name: 'p1' }, { name: 'ui' }, { name: 'extra' }]
        : []
  },
  comments: { totalCount: index === 0 ? 1 : 2 }
}))
const CLOSED_ISSUES = [
  {
    number: 7,
    title: 'Closed issue',
    state: 'CLOSED',
    url: 'https://github.com/me/demo/issues/7',
    createdAt: at,
    updatedAt: at,
    author: { login: 'carol' },
    labels: { nodes: [] },
    comments: { totalCount: 0 }
  },
  {
    number: 8,
    title: 'Another closed issue',
    state: 'CLOSED',
    url: 'https://github.com/me/demo/issues/8',
    createdAt: at,
    updatedAt: at,
    author: null,
    labels: { nodes: [] },
    comments: { totalCount: 3 }
  }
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
if (args[1] === 'graphql') {
  if (mode === 'graphql-message') { process.stdout.write(JSON.stringify({ errors: [{ message: 'Resource not accessible' }] })); return }
  if (mode === 'graphql-blank') { process.stdout.write(JSON.stringify({ errors: [{}] })); return }
  if (mode === 'graphql-null') { process.stdout.write(JSON.stringify({ data: { repository: null } })); return }
  const query = (args.find((arg) => arg.startsWith('query=')) || '').slice(6)
  const repository = {}
  for (const [state, list] of [['open', ${JSON.stringify(OPEN_ISSUES)}], ['closed', ${JSON.stringify(CLOSED_ISSUES)}]]) {
    const marker = state + ': issues(states: [' + state.toUpperCase() + '], first: '
    const at = query.indexOf(marker)
    if (at < 0) continue
    if (mode === 'graphql-null-cursor' || mode === 'graphql-stall') {
      repository[state] = { totalCount: 0, pageInfo: { hasNextPage: true, endCursor: mode === 'graphql-stall' ? 'c0' : null }, nodes: [] }
      continue
    }
    const rest = query.slice(at + marker.length)
    const first = Number(rest.slice(0, rest.indexOf(',')))
    const afterArg = args.find((arg) => arg.startsWith(state + 'After='))
    const start = afterArg ? Number(afterArg.slice((state + 'After=').length + 1)) : 0
    const end = start + first
    repository[state] = {
      totalCount: list.length,
      pageInfo: { hasNextPage: end < list.length, endCursor: end < list.length ? 'c' + end : null },
      nodes: list.slice(start, end)
    }
  }
  process.stdout.write(JSON.stringify({ data: { repository } }))
  return
}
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

test('lists runs per branch, re-runs and cancels only listed runs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gh-'))
  const previous = process.env.MULTI_REPO_GIT_GH
  try {
    const repo = join(root, 'repo')
    const other = join(root, 'other')
    const plain = join(root, 'plain')
    const empty = join(root, 'empty')
    for (const dir of [repo, other, plain, empty]) mkdirSync(dir)
    initRepo(repo, 'git@github.com:me/demo.git')
    initRepo(other, 'https://github.com/me/other.git')
    initRepo(plain, 'https://gitlab.com/me/plain.git')
    git(empty, ['init', '-b', 'main'])
    git(empty, ['remote', 'add', 'origin', 'git@github.com:me/empty.git'])
    git(repo, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
    git(repo, ['branch', '--set-upstream-to=origin/main'])
    git(repo, ['branch', 'local-only'])
    git(repo, ['branch', 'tracked'])
    git(repo, ['branch', '--set-upstream-to=origin/main', 'tracked'])
    git(repo, ['remote', 'add', 'gl', 'https://gitlab.com/me/demo.git'])
    git(repo, ['update-ref', 'refs/remotes/gl/main', 'HEAD'])
    git(repo, ['branch', 'glbranch'])
    git(repo, ['branch', '--set-upstream-to=gl/main', 'glbranch'])
    git(repo, ['remote', 'add', 'upstream', 'https://github.com/org/demo'])
    git(repo, ['update-ref', 'refs/remotes/upstream/feat/x', 'HEAD'])
    git(other, ['checkout', '--detach'])
    const gh = fakeGh(root)

    const snap = await readActions([{ path: repo }, { path: other }, { path: plain }, { path: repo, view: '-bad' }])
    assert.equal(snap.gh, 'ok')
    assert.deepEqual(
      snap.repos.map((item) => [item.path, item.slug, item.branches.map((branch) => branch.name)]),
      [
        [repo, 'me/demo', ['main', 'glbranch', 'local-only', 'tracked']],
        [other, 'me/other', ['main']]
      ]
    )
    const branches = snap.repos[0]!.branches
    assert.deepEqual(branches[0]!.runs.map((run) => run.state), ['failed', 'running'])
    assert.equal(branches[0]!.runs[0]!.createdAt, Date.parse('2026-12-23T08:00:00Z'))
    assert.equal(branches[0]!.runs[0]!.id, 11)
    assert.deepEqual(branches[1]!.runs, [])
    assert.equal(branches[1]!.slug, 'me/demo')
    assert.deepEqual(branches[2]!.runs.map((run) => [run.id, run.createdAt]), [[13, null]])
    assert.deepEqual(branches[3]!.runs.map((run) => run.id), [11, 12])
    const listCalls = calls(gh.log)
    assert.equal(listCalls.length, 2)
    assert.deepEqual(listCalls.map((call) => call[3]).sort(), ['me/demo', 'me/other'])
    assert.deepEqual(listCalls.find((call) => call[3] === 'me/demo'), ['run', 'list', '-R', 'me/demo', '--limit', '30', '--json', RUN_FIELDS])

    // Cached for 30 s; `fresh` asks again. Views add a remote branch or select a local one.
    await readActions([{ path: repo }])
    assert.equal(calls(gh.log).length, 2)
    const emptySnap = await readActions([{ path: empty }])
    assert.deepEqual(emptySnap.repos.map((item) => [item.slug, item.branches.length]), [['me/empty', 0]])
    assert.equal(calls(gh.log).length, 2)
    const views = await readActions(
      [
        { path: repo, view: 'upstream/feat/x' },
        { path: repo, view: 'local-only' },
        { path: repo, view: 'tracked' },
        { path: repo, view: 'origin/main' },
        { path: repo, view: 'ghost/x' }
      ],
      true
    )
    assert.equal(calls(gh.log).length, 8)
    assert.deepEqual(
      views.repos.map((item) => item.branches.find((branch) => branch.name === 'feat/x')?.slug),
      ['org/demo', undefined, undefined, undefined, undefined]
    )
    assert.deepEqual(views.repos[0]!.branches.find((branch) => branch.name === 'feat/x')?.runs.map((run) => run.id), [14])
    assert.deepEqual(views.repos[0]!.branches.map((branch) => branch.name), ['main', 'feat/x', 'glbranch', 'local-only', 'tracked'])
    assert.deepEqual(views.repos[4]!.branches.map((branch) => branch.name), ['main', 'ghost/x', 'glbranch', 'local-only', 'tracked'])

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
    assert.equal(cancelled.branches.find((branch) => branch.current)?.name, 'main')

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
    assert.equal(moved.slug, 'me/other')
    assert.equal(moved.branches.find((branch) => branch.runs.some((run) => run.id === 11))?.name, 'main')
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
    assert.equal((await readActions([{ path: repo }])).repos[0]?.branches[0]?.runs.length, 2)
    assert.equal(calls(gh.log).length, count + 2)

    gh.mode('fail')
    const failed = await readActions([{ path: repo }], true)
    assert.equal(failed.repos[0]?.error, 'HTTP 404: Not Found')
    assert.deepEqual(failed.repos[0]?.branches[0]?.runs, [])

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
    assert.equal(snap.repos[0]?.branches.find((branch) => branch.current)?.name, 'main')
    assert.equal((await worker.request('scm.actions', {} as never)).repos.length, 1)
    assert.equal((await worker.request('scm.actions', { views: 'x' } as never)).repos.length, 1)
    assert.equal((await worker.request('scm.actions', { paths: [root], fresh: true })).repos.length, 1)
    assert.equal((await worker.request('scm.actions', { paths: [join(root, 'missing')], fresh: true })).repos.length, 0)
    await assert.rejects(worker.request('scm.actions', { paths: 'x' } as never), /Invalid repository list/)
    await assert.rejects(worker.request('scm.actions', { paths: [3] } as never), /Invalid repository list/)

    // A newer Actions request from the same panel aborts the one still running.
    gh.mode('slow')
    const count = calls(gh.log).length
    const stale = assert.rejects(worker.request('scm.actions', { fresh: true }), /abort/i)
    await waitForCalls(gh.log, count + 1)
    gh.mode('ok')
    const latest = await worker.request('scm.actions', {})
    assert.equal(latest.repos[0]?.branches[0]?.runs.length, 2)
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

test('lists open and closed issues, paginates and handles gh failures', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gh-issues-'))
  const previous = process.env.MULTI_REPO_GIT_GH
  try {
    const repo = join(root, 'repo')
    const plain = join(root, 'plain')
    mkdirSync(repo)
    mkdirSync(plain)
    initRepo(repo, 'git@github.com:me/demo.git')
    initRepo(plain, 'https://gitlab.com/me/plain.git')
    const gh = fakeGh(root)

    const snap = await readIssues([{ path: repo }, { path: plain }])
    assert.equal(snap.gh, 'ok')
    assert.deepEqual(
      snap.repos.map((item) => [item.path, item.slug]),
      [[repo, 'me/demo']]
    )
    const item = snap.repos[0]!
    assert.equal(item.open.total, 105)
    assert.equal(item.open.issues.length, 10)
    assert.equal(item.open.more, true)
    assert.equal(item.closed.total, 2)
    assert.equal(item.closed.issues.length, 2)
    assert.equal(item.closed.more, false)
    assert.deepEqual(item.open.issues[0], {
      number: 100,
      title: 'Open issue 0',
      state: 'open',
      author: 'alice',
      labels: [{ name: 'bug' }, { name: 'p1' }, { name: 'ui' }, { name: 'extra' }],
      comments: 1,
      updatedAt: Date.parse(at),
      url: 'https://github.com/me/demo/issues/100'
    })
    assert.equal(item.open.issues[1]!.author, '')
    assert.equal(item.closed.issues[1]!.author, '')
    assert.equal(item.closed.issues[0]!.state, 'closed')
    assert.equal(calls(gh.log).length, 1)
    const query = calls(gh.log)[0]![3]!
    assert.equal(query.includes('open: issues'), true)
    assert.equal(query.includes('closed: issues'), true)
    assert.equal(query.includes('"'), false)
    assert.equal(await repoSlug(repo), 'me/demo')
    assert.equal(await repoSlug(plain), null)

    await readIssues([{ path: repo }])
    assert.equal(calls(gh.log).length, 1)
    const two = await readIssues([{ path: repo, pages: { open: 2 } }], true)
    assert.equal(two.repos[0]!.open.issues.length, 20)
    assert.equal(two.repos[0]!.open.more, true)
    assert.equal(two.repos[0]!.closed.issues.length, 2)
    assert.equal(calls(gh.log).length, 2)
    const many = await readIssues([{ path: repo, pages: { open: 11, closed: 1 } }], true)
    assert.equal(many.repos[0]!.open.issues.length, 105)
    assert.equal(many.repos[0]!.open.more, false)
    const chunkCalls = calls(gh.log).slice(-2)
    assert.equal(chunkCalls[0]![3]!.includes('first: 100'), true)
    assert.equal(chunkCalls[1]!.includes('openAfter=c100'), true)
    assert.equal(chunkCalls[1]![3]!.includes('closed: issues'), false)

    gh.mode('slow')
    const stop = new AbortController()
    const slow = readIssues([{ path: repo }], true, stop.signal)
    const count = calls(gh.log).length
    await waitForCalls(gh.log, count + 1)
    stop.abort()
    await assert.rejects(slow, { name: 'AbortError' })
    await assert.rejects(readIssues([{ path: repo }], false, stop.signal), { name: 'AbortError' })
    assert.equal(calls(gh.log).length, count + 1)
    gh.mode('ok')
    assert.equal((await readIssues([{ path: repo }])).repos[0]?.open.issues.length, 10)

    gh.mode('graphql-null-cursor')
    const nullStart = calls(gh.log).length
    const nullCursor = await readIssues([{ path: repo }], true)
    assert.equal(nullCursor.repos[0]?.open.more, false)
    assert.equal(calls(gh.log).length, nullStart + 1)
    gh.mode('graphql-stall')
    const stallStart = calls(gh.log).length
    const stalled = await readIssues([{ path: repo }], true)
    assert.equal(stalled.repos[0]?.closed.more, false)
    assert.equal(calls(gh.log).length, stallStart + 2)
    gh.mode('ok')

    gh.mode('graphql-message')
    const message = await readIssues([{ path: repo }], true)
    assert.equal(message.repos[0]?.error, 'Resource not accessible')
    assert.deepEqual(message.repos[0]?.open, { total: 0, issues: [], more: false })
    gh.mode('graphql-blank')
    assert.equal((await readIssues([{ path: repo }], true)).repos[0]?.error, 'GitHub API error.')
    gh.mode('graphql-null')
    assert.equal((await readIssues([{ path: repo }], true)).repos[0]?.error, 'GitHub repository not found.')
    gh.mode('fail')
    assert.equal((await readIssues([{ path: repo }], true)).repos[0]?.error, 'HTTP 404: Not Found')

    gh.mode('auth')
    assert.deepEqual(await readIssues([{ path: repo }], true), { gh: 'unauthenticated', repos: [] })
    process.env.MULTI_REPO_GIT_GH = join(root, 'no-such-gh')
    assert.deepEqual(await readIssues([{ path: repo }], true), { gh: 'missing', repos: [] })
  } finally {
    if (previous === undefined) delete process.env.MULTI_REPO_GIT_GH
    else process.env.MULTI_REPO_GIT_GH = previous
    rmSync(root, { recursive: true, force: true })
  }
})

test('serves Issues requests for scanned repos only and opens issues in Orca browser tabs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gh-issues-worker-'))
  const tools = mkdtempSync(join(tmpdir(), 'scm-gh-issues-tools-'))
  const previous = { gh: process.env.MULTI_REPO_GIT_GH, cli: process.env.ORCA_CLI_COMMAND }
  try {
    initRepo(root, 'git@github.com:me/demo.git')
    const gh = fakeGh(root)
    const log = join(tools, 'orca.log')
    writeFileSync(log, '')
    process.env.ORCA_CLI_COMMAND = nodeBin(
      tools,
      'orca-stub',
      `const fs = require('fs')
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + '\\n')
const mode = process.env.ORCA_OPEN_MODE || 'ok'
if (mode === 'fail') { process.stderr.write('nope\\n'); process.exit(1) }
if (mode === 'false') { process.stdout.write('{"ok":false}'); return }
if (mode === 'bad') { process.stdout.write('not json'); return }
process.stdout.write('{"ok":true}')
`
    )
    const host = mockHost({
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
    try {
      const snap = await worker.request('scm.issues', { pages: { [root]: { open: 2 } }, fresh: true })
      assert.equal(snap.repos[0]?.open.issues.length, 20)
      assert.equal(snap.repos[0]?.closed.issues.length, 2)
      const defaults = await worker.request('scm.issues', { pages: { [root]: {} } as never, fresh: true })
      assert.equal(defaults.repos[0]?.open.issues.length, 10)
      assert.equal((await worker.request('scm.issues', {} as never)).repos.length, 1)
      assert.equal((await worker.request('scm.issues', { paths: [root], fresh: true })).repos.length, 1)
      assert.equal((await worker.request('scm.issues', { paths: [join(root, 'missing')], fresh: true })).repos.length, 0)
      await assert.rejects(worker.request('scm.issues', { paths: 'x' } as never), /Invalid repository list/)
      await assert.rejects(worker.request('scm.issues', { pages: 'x' } as never), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: null } } as never), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: 3 } } as never), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: [] } } as never), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: { open: 0 } } }), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: { open: 1.5 } } }), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: { open: 1001 } } }), /Invalid issue page/)
      await assert.rejects(worker.request('scm.issues', { pages: { [root]: { closed: 'x' } } }), /Invalid issue page/)

      gh.mode('slow')
      const count = calls(gh.log).length
      const stale = assert.rejects(worker.request('scm.issues', { fresh: true }), /abort/i)
      await waitForCalls(gh.log, count + 1)
      gh.mode('ok')
      const latest = await worker.request('scm.issues', {} as never)
      assert.equal(latest.repos[0]?.open.issues.length, 10)
      await stale

      const opened = await worker.request('scm.issueOpen', { path: root, number: 42 })
      assert.deepEqual(opened, { opened: true, url: 'https://github.com/me/demo/issues/42' })
      assert.deepEqual(JSON.parse(readFileSync(log, 'utf8').trim().split('\n')[0]!), [
        'browser',
        'tab',
        'create',
        '--url',
        'https://github.com/me/demo/issues/42',
        '--worktree',
        'path:' + root,
        '--focus',
        '--json'
      ])
      process.env.ORCA_OPEN_MODE = 'false'
      assert.equal((await worker.request('scm.issueOpen', { path: root, number: 42 })).opened, false)
      process.env.ORCA_OPEN_MODE = 'bad'
      assert.equal((await worker.request('scm.issueOpen', { path: root, number: 42 })).opened, false)
      process.env.ORCA_OPEN_MODE = 'fail'
      assert.equal((await worker.request('scm.issueOpen', { path: root, number: 42 })).opened, false)
      delete process.env.ORCA_OPEN_MODE
      await assert.rejects(worker.request('scm.issueOpen', { path: root, number: 0 }), /Invalid issue number/)
      await assert.rejects(worker.request('scm.issueOpen', { path: root } as never), /Invalid issue number/)
      await assert.rejects(worker.request('scm.issueOpen', { path: root, number: 1.5 }), /Invalid issue number/)
      await assert.rejects(worker.request('scm.issueOpen', { path: tmpdir(), number: 1 }), /Unknown repository/)
      git(root, ['remote', 'set-url', 'origin', 'https://gitlab.com/me/plain.git'])
      await assert.rejects(worker.request('scm.issueOpen', { path: root, number: 1 }), /No GitHub remote/)
    } finally {
      await worker.deactivate()
    }
  } finally {
    if (previous.gh === undefined) delete process.env.MULTI_REPO_GIT_GH
    else process.env.MULTI_REPO_GIT_GH = previous.gh
    if (previous.cli === undefined) delete process.env.ORCA_CLI_COMMAND
    else process.env.ORCA_CLI_COMMAND = previous.cli
    delete process.env.ORCA_OPEN_MODE
    rmSync(root, { recursive: true, force: true })
    rmSync(tools, { recursive: true, force: true })
  }
})
