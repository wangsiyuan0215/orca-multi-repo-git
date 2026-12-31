import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { assert, hostError, mockHost, mountWorker, test } from 'orca/testing'
import { findBinary } from './exec'
import { nodeBin, resetSettings, useSettings } from './test-support'
import * as main from './worker'

// nodeBin adds .cmd on Windows, matching orca.cmd there.
const ORCA_CLI = process.platform === 'linux' ? 'orca-ide' : 'orca'

function git(cwd: string, args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
}

function initRepo(dir: string): void {
  git(dir, ['init', '-b', 'main'])
  git(dir, ['config', 'user.email', 'git@example.test'])
  git(dir, ['config', 'user.name', 'Git Test'])
  writeFileSync(join(dir, 'README.md'), 'hello\n')
  git(dir, ['add', 'README.md'])
  git(dir, ['commit', '-m', 'init'])
}

test('refuses to open a commit version when the git folder is outside the workspace', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-sepgit-'))
  const gitDir = mkdtempSync(join(tmpdir(), 'scm-sepgit-dir-'))
  try {
    git(root, ['init', '-b', 'main', '--separate-git-dir', join(gitDir, 'repo.git')])
    git(root, ['config', 'user.email', 'git@example.test'])
    git(root, ['config', 'user.name', 'Git Test'])
    writeFileSync(join(root, 'README.md'), 'hello\n')
    git(root, ['add', 'README.md'])
    git(root, ['commit', '-m', 'init'])
    const host = mockHost({
      results: {
        'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }], truncated: false },
        'editor.open': { opened: true }
      }
    })
    const worker = await mountWorker(main, { host })
    try {
      const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
      await assert.rejects(worker.request('scm.open', { path: root, file: 'README.md', hash: sha }), /git folder outside the workspace/)
      assert.deepEqual(host.callsOf('editor.open'), [])
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(gitDir, { recursive: true, force: true })
  }
})

test('lists local repos in the focused workspace and refuses unknown paths', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-worker-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    const host = mockHost({
      results: {
        'workspace.readContext': {
          workspaceId: 'ws1',
          branch: 'main',
          displayName: 'demo',
          terminals: []
        },
        'workspace.list': {
          workspaces: [
            {
              id: 'ws1',
              kind: 'worktree',
              name: 'demo',
              path: root,
              branch: 'main',
              hostId: 'local'
            }
          ],
          truncated: false
        },
        'editor.open': { opened: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const snap = await worker.request('scm.snapshot')
    assert.equal(snap.unsupported, null)
    assert.equal(snap.scanNote, null)
    assert.equal(snap.repos.length, 1)
    assert.equal(snap.repos[0]?.dirty, 1)

    // A repo added later hides behind the 30 s scan cache until a snapshot asks for a fresh walk.
    mkdirSync(join(root, 'late'))
    initRepo(join(root, 'late'))
    assert.equal((await worker.request('scm.snapshot')).repos.length, 1)
    assert.equal((await worker.request('scm.snapshot', { fresh: true })).repos.length, 2)

    const ui = await worker.request('scm.ui')
    assert.equal(typeof ui.chrome['refresh-cw'], 'string')
    assert.equal(ui.viewMode, 'list')

    const detail = await worker.request('scm.repo', { path: root })
    assert.equal(detail.files[0]?.group, 'untracked')
    assert.equal(Object.hasOwn(detail, 'filesMore'), false)
    assert.equal(typeof detail.icons?.[detail.files[0]?.iconId ?? '']?.svg, 'string')
    assert.equal(detail.remoteUrl, '')
    assert.equal(Array.isArray(detail.remotes), true)
    assert.equal(Array.isArray(detail.tags), true)
    assert.equal(Array.isArray(detail.stashes), true)

    const { commits } = await worker.request('scm.commits', { path: root, ref: 'main' })
    assert.equal(commits[0]?.subject, 'init')
    const files = await worker.request('scm.commitFiles', { path: root, hash: commits[0]?.hash ?? '' })
    assert.equal(files.some((file) => file.path === 'README.md'), true)

    await worker.request('scm.stageAll', { path: root, groups: ['untracked'] })
    const staged = await worker.request('scm.repo', { path: root })
    assert.equal(staged.files[0]?.group, 'staged')
    await worker.request('scm.discard', { path: root, file: 'notes.txt', group: 'staged' })
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    await worker.request('scm.stage', { path: root, file: 'notes.txt' })
    await worker.request('scm.commit', { path: root, message: 'add notes' })
    const clean = await worker.request('scm.repo', { path: root })
    assert.equal(clean.files.length, 0)
    assert.equal(worker.posts.at(-1)?.event, 'scm.changed')

    let refused = false
    try {
      await worker.request('scm.repo', { path: '/tmp' })
    } catch {
      refused = true
    }
    assert.equal(refused, true)

    let escaped = false
    try {
      await worker.request('scm.stage', { path: root, file: '../secret' })
    } catch {
      escaped = true
    }
    assert.equal(escaped, true)

    const opened = await worker.request('scm.open', { path: root, file: 'README.md' })
    assert.equal(opened.opened, true)
    assert.deepEqual(host.callsOf('editor.open'), [{ workspaceId: 'ws1', path: 'README.md' }])
    const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
    await worker.request('scm.open', { path: root, file: 'README.md', hash: sha })
    assert.deepEqual(host.callsOf('editor.open').at(-1), { workspaceId: 'ws1', path: `.git/orca-multi-repo-git/${sha}/README.md` })
    assert.deepEqual(worker.refusals, [])
    await worker.deactivate()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('opens a native diff for a changed file and the source file otherwise', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-open-'))
  const previous = process.env.ORCA_CLI_COMMAND
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    const log = join(root, 'orca-args.json')
    process.env.ORCA_CLI_COMMAND = nodeBin(
      root,
      'orca-stub',
      `const fs = require('fs')
fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)))
if (process.env.ORCA_DIFF_STUB_FAIL) {
  process.stdout.write(JSON.stringify({ ok: false }))
  process.exit(1)
}
process.stdout.write(JSON.stringify({ ok: true, result: { opened: true } }))
`
    )
    const host = mockHost({
      results: {
        'workspace.readContext': {
          workspaceId: 'ws1',
          branch: 'main',
          displayName: 'demo',
          terminals: []
        },
        'workspace.list': {
          workspaces: [
            {
              id: 'ws1',
              kind: 'worktree',
              name: 'demo',
              path: root,
              branch: 'main',
              hostId: 'local'
            }
          ],
          truncated: false
        },
        'editor.open': { opened: true }
      }
    })
    const worker = await mountWorker(main, { host })
    try {
      assert.deepEqual(await worker.request('scm.open', { path: root, file: 'README.md', group: 'changes' }), { opened: true })
      assert.deepEqual(JSON.parse(readFileSync(log, 'utf8')), [
        'file',
        'diff',
        join(root, 'README.md'),
        '--worktree',
        'path:' + root,
        '--focus',
        '--json'
      ])
      assert.deepEqual(host.callsOf('editor.open'), [])

      await worker.request('scm.stage', { path: root, file: 'README.md' })
      await worker.request('scm.open', { path: root, file: 'README.md', group: 'staged' })
      assert.equal(JSON.parse(readFileSync(log, 'utf8')).includes('--staged'), true)

      await worker.request('scm.open', { path: root, file: 'README.md' })
      assert.deepEqual(host.callsOf('editor.open'), [{ workspaceId: 'ws1', path: 'README.md' }])

      // cmd.exe would expand the %, so the stub orca.cmd is not run and the editor opens the file.
      const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
      const previousCli = process.env.ORCA_CLI_COMMAND
      try {
        const cmdCli = join(root, 'orca.cmd')
        writeFileSync(cmdCli, '')
        Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
        process.env.ORCA_CLI_COMMAND = cmdCli
        writeFileSync(join(root, '100%.txt'), 'x\n')
        await worker.request('scm.open', { path: root, file: '100%.txt', group: 'untracked' })
        assert.deepEqual(host.callsOf('editor.open').at(-1), { workspaceId: 'ws1', path: '100%.txt' })
      } finally {
        Object.defineProperty(process, 'platform', platform)
        process.env.ORCA_CLI_COMMAND = previousCli
      }

      process.env.ORCA_DIFF_STUB_FAIL = '1'
      writeFileSync(join(root, 'README.md'), 'changed again\n')
      await worker.request('scm.open', { path: root, file: 'README.md', group: 'changes' })
      assert.deepEqual(host.callsOf('editor.open').at(-1), { workspaceId: 'ws1', path: 'README.md' })

      rmSync(join(root, 'README.md'))
      await assert.rejects(worker.request('scm.open', { path: root, file: 'README.md', group: 'changes' }), /Could not open the diff/)
    } finally {
      await worker.deactivate()
    }
  } finally {
    if (previous === undefined) delete process.env.ORCA_CLI_COMMAND
    else process.env.ORCA_CLI_COMMAND = previous
    delete process.env.ORCA_DIFF_STUB_FAIL
    rmSync(root, { recursive: true, force: true })
  }
})

test('refuses a copy request with no text', async () => {
  const worker = await mountWorker(main, { host: mockHost({ results: {} }) })
  await assert.rejects(() => worker.request('scm.copy', {} as never), /Missing copy text/)
  await worker.deactivate()
})

test('copies text onto the clipboard', async () => {
  if (process.platform !== 'darwin' && process.platform !== 'win32') return
  const previous = process.platform === 'darwin' ? spawnSync('pbpaste', { encoding: 'utf8' }).stdout : undefined
  const worker = await mountWorker(main, { host: mockHost({ results: {} }) })
  try {
    const marker = 'orca-scm-copy-' + Date.now()
    assert.deepEqual(await worker.request('scm.copy', { text: marker }), { copied: true })
    if (process.platform === 'darwin') assert.equal(spawnSync('pbpaste', { encoding: 'utf8' }).stdout, marker)
  } finally {
    if (process.platform === 'darwin') spawnSync('pbcopy', [], { input: previous })
    await worker.deactivate()
  }
})

test('caps a huge change list and still stages every untracked file', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-cap-'))
  try {
    initRepo(root)
    for (let i = 0; i < 2001; i++) writeFileSync(join(root, `u${i}.txt`), 'x\n')
    const host = mockHost({
      results: {
        'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': {
          workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
          truncated: false
        }
      }
    })
    const worker = await mountWorker(main, { host })
    const detail = await worker.request('scm.repo', { path: root })
    assert.equal(detail.files.length, 2000)
    assert.equal(detail.filesMore, 1)
    assert.equal(Object.keys(detail.icons ?? {}).length < 8, true)
    assert.equal(JSON.stringify(detail).length < 1024 * 1024, true)
    await worker.request('scm.stageAll', { path: root, groups: ['untracked'] })
    const listed = spawnSync('git', ['diff', '--cached', '--name-only'], { cwd: root, encoding: 'utf8' }).stdout.trim().split('\n')
    assert.equal(listed.filter(Boolean).length, 2001)
    await worker.deactivate()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('restarts the status poll when activated again', async () => {
  const host = mockHost({ results: { 'workspace.readContext': { workspaceId: null, branch: null, displayName: null, terminals: [] } } })
  const first = await mountWorker(main, { host })
  const second = await mountWorker(main, { host })
  await second.deactivate()
  await first.deactivate()
  assert.equal(lastStatus(host, 'parent').visible, false)
})

test('marks SSH workspaces unsupported', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': {
        workspaceId: 'ws2',
        branch: 'main',
        displayName: 'remote',
        terminals: []
      },
      'workspace.list': {
        workspaces: [
          {
            id: 'ws2',
            kind: 'worktree',
            name: 'remote',
            path: '/home/me/repo',
            branch: 'main',
            hostId: 'ssh:box'
          }
        ],
        truncated: false
      }
    }
  })
  const worker = await mountWorker(main, { host })
  const snap = await worker.request('scm.snapshot')
  assert.equal(snap.unsupported, 'SSH and WSL workspaces are not supported.')
  await assert.rejects(worker.request('scm.repo', { path: '/home/me/repo' }), /SSH and WSL/)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

function localWorkspaceHost(path: string): ReturnType<typeof mockHost> {
  return mockHost({
    results: {
      'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
      'workspace.list': {
        workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path, branch: 'main', hostId: 'local' }],
        truncated: false
      }
    }
  })
}

test('shows the parent branch and sync counts in the status bar', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-'))
  const remote = mkdtempSync(join(tmpdir(), 'scm-status-remote-'))
  const other = mkdtempSync(join(tmpdir(), 'scm-status-other-'))
  try {
    git(remote, ['init', '--bare', '-b', 'main'])
    initRepo(root)
    git(root, ['remote', 'add', 'origin', remote])
    git(root, ['push', '-u', 'origin', 'main'])
    git(tmpdir(), ['clone', remote, other])
    git(other, ['config', 'user.email', 'git@example.test'])
    git(other, ['config', 'user.name', 'Git Test'])
    writeFileSync(join(other, 'remote.txt'), 'remote\n')
    git(other, ['add', 'remote.txt'])
    git(other, ['commit', '-m', 'remote'])
    git(other, ['push'])
    writeFileSync(join(root, 'local.txt'), 'local\n')
    git(root, ['add', 'local.txt'])
    git(root, ['commit', '-m', 'local'])

    const host = localWorkspaceHost(root)
    const worker = await mountWorker(main, { host })
    try {
      await worker.request('scm.fetch', { path: root })
      let last = lastStatus(host, 'parent')
      assert.equal(last.visible, true)
      assert.equal(last.icon, 'branch')
      assert.equal(last.text, 'main\u00a0\u00a0\u00a0↓1 ↑1')
      assert.equal(last.tooltip, `${remote} · main`)

      await worker.command('scm.syncParent')
      assert.equal(
        host.callsOf('statusBar.update').some((call) => {
          const row = call as Record<string, unknown>
          return /Loading…/.test(String(row.text)) && row.tooltip === `${remote} · main`
        }),
        true
      )
      last = lastStatus(host, 'parent')
      assert.equal(last.icon, 'branch')
      assert.equal(last.text, 'main')
      assert.equal(last.tooltip, `${remote} · main`)
      assert.match(gitStatus(root), /# branch\.ab \+0 -0/)
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(remote, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})

test('shows the worktree branch and hides the status bar without a parent repo', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-wt-'))
  const worktree = join(root, '..', 'scm-status-wt-branch-' + Date.now())
  const folder = mkdtempSync(join(tmpdir(), 'scm-status-folder-'))
  try {
    initRepo(root)
    git(root, ['worktree', 'add', '-b', 'feature', worktree])
    const wtHost = localWorkspaceHost(worktree)
    const wtWorker = await mountWorker(main, { host: wtHost })
    try {
      const last = lastStatus(wtHost, 'parent')
      assert.equal(last.visible, true)
      assert.equal(last.icon, 'branch')
      assert.equal(last.text, 'feature')
      assert.equal(last.tooltip, 'feature')
    } finally {
      await wtWorker.deactivate()
    }

    mkdirSync(join(folder, 'child'))
    initRepo(join(folder, 'child'))
    const folderHost = localWorkspaceHost(folder)
    const folderWorker = await mountWorker(main, { host: folderHost })
    try {
      const last = lastStatus(folderHost, 'parent')
      assert.equal(last.visible, false)
    } finally {
      await folderWorker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(worktree, { recursive: true, force: true })
    rmSync(folder, { recursive: true, force: true })
  }
})

test('updates the status bar when the focused workspace changes', async () => {
  const first = mkdtempSync(join(tmpdir(), 'scm-status-a-'))
  const second = mkdtempSync(join(tmpdir(), 'scm-status-b-'))
  try {
    initRepo(first)
    initRepo(second)
    git(second, ['switch', '-c', 'feat'])
    const host = mockHost({
      results: {
        'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'one', terminals: [] },
        'workspace.list': {
          workspaces: [
            { id: 'ws1', kind: 'worktree', name: 'one', path: first, branch: 'main', hostId: 'local' },
            { id: 'ws2', kind: 'worktree', name: 'two', path: second, branch: 'feat', hostId: 'local' }
          ],
          truncated: false
        }
      }
    })
    const worker = await mountWorker(main, { host })
    try {
      assert.equal(lastStatus(host, 'parent').text, 'main')
      host.respond('workspace.readContext', { workspaceId: 'ws2', branch: 'feat', displayName: 'two', terminals: [] })
      await worker.emit('workspace.changed', {
        context: { workspaceId: 'ws2', branch: 'feat', displayName: 'two', terminals: [] }
      })
      assert.equal(lastStatus(host, 'parent').text, 'feat')
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(first, { recursive: true, force: true })
    rmSync(second, { recursive: true, force: true })
  }
})

test('shows Chinese loading text for a zh language pack', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-zh-'))
  const dbDir = mkdtempSync(join(tmpdir(), 'scm-status-lang-'))
  try {
    initRepo(root)
    useSettings(dbDir, { uiLanguage: 'plugin:acme.zh-pack/zh' })
    const host = localWorkspaceHost(root)
    const worker = await mountWorker(main, { host })
    try {
      await worker.command('scm.syncParent').catch(() => {})
      assert.equal(
        host.callsOf('statusBar.update').some((call) => String((call as Record<string, unknown>).text).includes('加载中…')),
        true
      )
      assert.deepEqual(host.callsOf('notifications.show'), [{ title: 'Multi-Repo Git', body: 'Branch has no upstream.' }])
      assert.deepEqual(worker.refusals, [])

      host.respond('notifications.show', () => {
        throw hostError('unavailable', 'no notifications')
      })
      await worker.command('scm.syncParent')
      assert.equal(host.callsOf('notifications.show').length, 2)
    } finally {
      await worker.deactivate()
    }
  } finally {
    resetSettings()
    rmSync(root, { recursive: true, force: true })
    rmSync(dbDir, { recursive: true, force: true })
  }
})

function gitStatus(cwd: string): string {
  return spawnSync('git', ['status', '--porcelain=v2', '--branch'], { cwd, encoding: 'utf8' }).stdout
}

function lastStatus(host: ReturnType<typeof mockHost>, id: string): Record<string, unknown> {
  return host.callsOf('statusBar.update').filter((call) => (call as Record<string, unknown>).id === id).at(-1) as Record<string, unknown>
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('runs file, branch, commit and AI actions through the worker', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-actions-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-actions-bare-'))
  const settings = mkdtempSync(join(tmpdir(), 'scm-actions-settings-'))
  try {
    initRepo(root)
    git(bare, ['init', '--bare', '-b', 'main'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    const worker = await mountWorker(main, { host: localWorkspaceHost(root) })
    try {
      const files = async () => (await worker.request('scm.repo', { path: root })).files.map((file) => `${file.group}:${file.path}`)
      writeFileSync(join(root, 'a.txt'), 'a\n')
      writeFileSync(join(root, 'b.txt'), 'b\n')
      await worker.request('scm.stageAll', { path: root, files: ['a.txt'] })
      await worker.request('scm.unstage', { path: root, file: 'a.txt' })
      assert.deepEqual(await files(), ['untracked:a.txt', 'untracked:b.txt'])
      await worker.request('scm.discardAll', { path: root, files: [{ path: 'a.txt', group: 'untracked' }] })
      assert.deepEqual(await files(), ['untracked:b.txt'])
      await worker.request('scm.discardAll', { path: root, groups: ['untracked'] })
      assert.deepEqual(await files(), [])

      writeFileSync(join(root, 'c.txt'), 'c\n')
      await worker.request('scm.commit', { path: root, message: 'add c' })
      const [head] = (await worker.request('scm.commits', { path: root, ref: 'main', skip: 0 })).commits
      const hash = head?.hash ?? ''
      assert.equal((await worker.request('scm.commitInfo', { path: root, hash })).message, 'add c')
      assert.match((await worker.request('scm.patch', { path: root, hash })).patch, /c\.txt/)
      await worker.request('scm.push', { path: root })
      assert.equal(spawnSync('git', ['--git-dir', bare, 'log', '-1', '--format=%s'], { encoding: 'utf8' }).stdout.trim(), 'add c')
      await worker.request('scm.pull', { path: root })
      assert.deepEqual((await worker.request('scm.sync', { path: root })).synced, { pulled: 0, pushed: 0 })

      await worker.request('scm.op', { path: root, op: 'createBranch', ref: 'main', name: 'topic' })
      await worker.request('scm.checkout', { path: root, branch: 'main' })
      await worker.request('scm.op', { path: root, op: 'deleteBranch', refs: ['topic'] })
      assert.deepEqual((await worker.request('scm.repo', { path: root })).branches.map((branch) => branch.name), ['main'])

      assert.deepEqual(await worker.request('scm.generateStop', { path: root }), { stopped: false })
      useSettings(settings, { sourceControlAi: { enabled: false } })
      await assert.rejects(worker.request('scm.generate', { path: root }), /disabled/)
    } finally {
      await worker.deactivate()
    }
  } finally {
    resetSettings()
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
    rmSync(settings, { recursive: true, force: true })
  }
})

test('rejects malformed requests', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-bad-input-'))
  try {
    initRepo(root)
    const worker = await mountWorker(main, { host: localWorkspaceHost(root) })
    try {
      const cases: [string, Record<string, unknown>, RegExp][] = [
        ['scm.stageAll', { files: [] }, /Missing file path/],
        ['scm.stageAll', { groups: ['nope'] }, /Missing file group/],
        ['scm.discardAll', { files: 'a.txt' }, /Missing file path/],
        ['scm.discardAll', { files: [null] }, /Missing file path/],
        ['scm.discardAll', { files: [{ path: '', group: 'staged' }] }, /Missing file path/],
        ['scm.discardAll', { files: [{ path: 'a.txt', group: 'nope' }] }, /Missing file group/],
        ['scm.open', { file: 'README.md', group: 'nope' }, /Missing file group/],
        ['scm.checkout', {}, /Missing branch name/],
        ['scm.checkout', { branch: 'main', kind: 'nope' }, /Cannot check out/],
        ['scm.op', { op: 'deleteBranch', refs: [] }, /Invalid ref list/],
        ['scm.op', { op: 'nope', ref: 'main' }, /Unknown git operation/],
        ['scm.commits', { ref: 'main', skip: -1 }, /Invalid commit offset/],
        ['scm.commits', { ref: 'main', range: 'sideways' }, /Invalid commit range/],
        ['scm.commitInfo', {}, /Missing commit/],
        ['scm.repo', { path: '' }, /Missing repository path/],
        ['scm.stage', {}, /Missing file path/],
        ['scm.stageAll', { groups: [] }, /Missing file group/],
        ['scm.discard', { file: 'README.md' }, /Missing file group/],
        ['scm.commits', {}, /Missing ref name/],
        ['scm.commit', {}, /Commit message is empty/],
        ['scm.copy', { text: 'x'.repeat(1_000_001) }, /Copy text is too large/]
      ]
      for (const [name, input, error] of cases) {
        await assert.rejects(worker.request(name as 'scm.repo', { path: root, ...input } as never), error)
      }
      await assert.rejects(worker.request('scm.repo', null as never), /Missing repository path/)
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('shows a broken parent repository as ? in the status bar', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-broken-'))
  try {
    mkdirSync(join(root, '.git'))
    const host = localWorkspaceHost(root)
    const worker = await mountWorker(main, { host })
    try {
      const last = lastStatus(host, 'parent')
      assert.equal(last.text, '?')
      assert.match(String(last.tooltip), /^Parent repository: /)
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('keeps the status bar going through host failures, focus races and a late parent repo', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'scm-status-flaky-'))
  const other = mkdtempSync(join(tmpdir(), 'scm-status-flaky-other-'))
  try {
    mkdirSync(join(folder, 'child'))
    initRepo(join(folder, 'child'))
    let contextCalls = 0
    let failContext = false
    let failStatus = true
    const host = mockHost({
      results: {
        'workspace.readContext': () => {
          contextCalls++
          if (failContext) throw hostError('unavailable', 'context down')
          // The second read lands on another workspace, as if focus moved mid-refresh.
          return { workspaceId: contextCalls === 2 ? 'ws2' : 'ws1', branch: 'main', displayName: 'demo', terminals: [] }
        },
        'workspace.list': {
          workspaces: [
            { id: 'ws1', kind: 'worktree', name: 'one', path: folder, branch: 'main', hostId: 'local' },
            { id: 'ws2', kind: 'worktree', name: 'two', path: other, branch: 'main', hostId: 'local' }
          ],
          truncated: false
        },
        'statusBar.update': () => {
          if (failStatus) throw hostError('unavailable', 'status down')
          return {}
        }
      }
    })
    const worker = await mountWorker(main, { host })
    try {
      assert.equal(contextCalls > 2, true)
      assert.equal(worker.logs.some((line) => line.includes('status down')), true)

      failStatus = false
      await worker.request('scm.snapshot')
      initRepo(folder)
      const context = { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] }
      await worker.emit('workspace.changed', { context })
      assert.equal(lastStatus(host, 'parent').text, 'main')

      failContext = true
      await worker.emit('workspace.changed', { context })
      assert.equal(lastStatus(host, 'parent').visible, false)
      assert.equal(worker.logs.some((line) => line.includes('context down')), true)

      failContext = false
      const before = contextCalls
      await sleep(4200)
      assert.equal(contextCalls > before, true)
      assert.equal(lastStatus(host, 'parent').text, 'main')
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})

test('does not paint the status bar while the parent repo is syncing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-busy-'))
  try {
    initRepo(root)
    const context = { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] }
    let gate: Promise<void> | null = null
    let openGate = () => {}
    const host = mockHost({
      results: {
        'workspace.readContext': async () => {
          const wait = gate
          gate = null
          if (wait) await wait
          return context
        },
        'workspace.list': {
          workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
          truncated: false
        },
        'statusBar.update': async (params: Record<string, unknown>) => {
          if (/Loading|加载中/.test(String(params.text))) {
            openGate()
            await sleep(50)
          }
          return {}
        }
      }
    })
    const worker = await mountWorker(main, { host })
    try {
      gate = new Promise((resolve) => (openGate = resolve))
      const changed = worker.emit('workspace.changed', { context })
      while (gate) await sleep(0)
      await worker.command('scm.syncParent')
      await changed
      assert.equal(lastStatus(host, 'parent').text, 'main')
    } finally {
      await worker.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('takes the loading language from the system when Orca follows it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-system-lang-'))
  const tools = mkdtempSync(join(tmpdir(), 'scm-status-tools-'))
  const previous = { PATH: process.env.PATH, LC_ALL: process.env.LC_ALL }
  try {
    initRepo(root)
    useSettings(tools, {})
    const host = localWorkspaceHost(root)
    const worker = await mountWorker(main, { host })
    try {
      await worker.command('scm.syncParent')
      // macOS asks `defaults` first; an empty answer falls through to the locale variables.
      nodeBin(tools, 'defaults', '')
      process.env.PATH = tools + delimiter + previous.PATH
      process.env.LC_ALL = 'zh_CN.UTF-8'
      await worker.command('scm.syncParent')
      const loading = host
        .callsOf('statusBar.update')
        .map((call) => String((call as Record<string, unknown>).text))
        .filter((text) => /Loading|加载中/.test(text))
      assert.equal(loading.at(-1)?.endsWith('加载中…'), true)
    } finally {
      await worker.deactivate()
    }
  } finally {
    process.env.PATH = previous.PATH
    if (previous.LC_ALL === undefined) delete process.env.LC_ALL
    else process.env.LC_ALL = previous.LC_ALL
    resetSettings()
    rmSync(root, { recursive: true, force: true })
    rmSync(tools, { recursive: true, force: true })
  }
})

test('finds the Orca CLI next to the app and falls back to the editor without one', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-open-cli-'))
  const tools = mkdtempSync(join(tmpdir(), 'scm-open-cli-tools-'))
  const previous = { cli: process.env.ORCA_CLI_COMMAND, execPath: process.execPath, PATH: process.env.PATH }
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    const log = join(tools, 'args.json')
    const bin = join(tools, 'Orca.app', 'Contents', 'Resources', 'bin')
    mkdirSync(bin, { recursive: true })
    nodeBin(
      bin,
      ORCA_CLI,
      `require('fs').writeFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)))
process.stdout.write(JSON.stringify({ ok: true, result: { opened: true } }))`
    )
    // A PATH with git but no Orca CLI: off macOS the worker finds git through PATH on every spawn.
    const git = findBinary('git')
    const gitOnly = join(tools, 'git-only')
    mkdirSync(gitOnly)
    if (process.platform !== 'win32') symlinkSync(git, join(gitOnly, 'git'))
    const host = mockHost({
      results: {
        'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': {
          workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }],
          truncated: false
        },
        'editor.open': { opened: true }
      }
    })
    const worker = await mountWorker(main, { host })
    const open = () => worker.request('scm.open', { path: root, file: 'README.md', group: 'changes' })
    try {
      process.env.ORCA_CLI_COMMAND = nodeBin(tools, 'not-json', `process.stdout.write('not json')`)
      await open()
      assert.equal(host.callsOf('editor.open').length, 1)

      process.env.ORCA_CLI_COMMAND = join(tools, 'missing')
      process.execPath = join(tools, 'Orca.app', 'Contents', 'MacOS', 'Orca')
      await open()
      assert.deepEqual(JSON.parse(readFileSync(log, 'utf8')).slice(0, 3), ['file', 'diff', join(root, 'README.md')])
      assert.equal(host.callsOf('editor.open').length, 1)

      process.execPath = '/nonexistent-orca-app/node'
      process.env.PATH = process.platform === 'win32' ? dirname(git) : gitOnly
      // On Linux the system install can place orca-ide at /bin/orca-ide; use the macOS name so the fallback runs.
      const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
      Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' })
      try {
        await open()
      } finally {
        Object.defineProperty(process, 'platform', platform)
      }
      assert.equal(host.callsOf('editor.open').length, 2)
    } finally {
      await worker.deactivate()
    }
  } finally {
    if (previous.cli === undefined) delete process.env.ORCA_CLI_COMMAND
    else process.env.ORCA_CLI_COMMAND = previous.cli
    process.execPath = previous.execPath
    process.env.PATH = previous.PATH
    rmSync(root, { recursive: true, force: true })
    rmSync(tools, { recursive: true, force: true })
  }
})

test('reveals a changed file with each platform file manager and copies its patch', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-reveal-'))
  const tools = mkdtempSync(join(tmpdir(), 'scm-reveal-tools-'))
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  const previousPath = process.env.PATH
  const host = mockHost({
    results: {
      'workspace.readContext': { workspaceId: 'ws1', branch: 'main', displayName: 'demo', terminals: [] },
      'workspace.list': { workspaces: [{ id: 'ws1', kind: 'worktree', name: 'demo', path: root, branch: 'main', hostId: 'local' }], truncated: false }
    }
  })
  const worker = await mountWorker(main, { host })
  try {
    initRepo(root)
    mkdirSync(join(root, 'src'))
    writeFileSync(join(root, 'src', 'a.txt'), 'a\n')
    assert.match((await worker.request('scm.patch', { path: root, file: 'src/a.txt', group: 'untracked' })).patch, /\+a/)
    await assert.rejects(worker.request('scm.reveal', { path: root, file: '../x' }), /outside the repository/)
    if (platform.value === 'win32') {
      // Windows cannot run nodeBin's .cmd stubs via spawnSync; copies of a real exe cover the spawn path.
      const exe = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'where.exe')
      for (const name of ['open.exe', 'explorer.exe', 'xdg-open.exe']) copyFileSync(exe, join(tools, name))
      process.env.PATH = tools
      try {
        Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' })
        assert.deepEqual(await worker.request('scm.reveal', { path: root, file: 'src/a.txt' }), { revealed: true })
        Object.defineProperty(process, 'platform', platform)
        assert.deepEqual(await worker.request('scm.reveal', { path: root, file: 'src/a.txt' }), { revealed: true })
        Object.defineProperty(process, 'platform', { ...platform, value: 'linux' })
        assert.deepEqual(await worker.request('scm.reveal', { path: root, file: 'src/a.txt' }), { revealed: true })
        assert.deepEqual(await worker.request('scm.reveal', { path: root, file: 'gone/b.txt' }), { revealed: true })
        rmSync(join(tools, 'xdg-open.exe'))
        await assert.rejects(worker.request('scm.reveal', { path: root, file: 'src/a.txt' }), /Could not reveal/)
      } finally {
        Object.defineProperty(process, 'platform', platform)
      }
      return
    }
    const out = join(tools, 'args.json')
    for (const name of ['open', 'explorer', 'xdg-open']) {
      nodeBin(tools, name, `require('fs').writeFileSync(${JSON.stringify(out)}, JSON.stringify([${JSON.stringify(name)}, ...process.argv.slice(2)]))`)
    }
    process.env.PATH = tools
    const reveal = async (value: string, file: string) => {
      Object.defineProperty(process, 'platform', { ...platform, value })
      assert.deepEqual(await worker.request('scm.reveal', { path: root, file }), { revealed: true })
      return JSON.parse(readFileSync(out, 'utf8'))
    }
    const real = (path: string) => join(root, path)
    assert.deepEqual(await reveal('darwin', 'src/a.txt'), ['open', '-R', real('src/a.txt')])
    assert.deepEqual(await reveal('win32', 'src/a.txt'), ['explorer', `/select,"${real('src/a.txt')}"`])
    assert.deepEqual(await reveal('linux', 'src/a.txt'), ['xdg-open', real('src')])
    assert.deepEqual(await reveal('linux', 'gone/b.txt'), ['xdg-open', root])
    rmSync(join(tools, 'xdg-open'))
    await assert.rejects(worker.request('scm.reveal', { path: root, file: 'src/a.txt' }), /Could not reveal/)
  } finally {
    Object.defineProperty(process, 'platform', platform)
    process.env.PATH = previousPath
    await worker.deactivate()
    rmSync(root, { recursive: true, force: true })
    rmSync(tools, { recursive: true, force: true })
  }
})

test('reports a missing clipboard tool on the other platforms', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'scm-copy-empty-'))
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  const previousPath = process.env.PATH
  const worker = await mountWorker(main, { host: mockHost({ results: {} }) })
  try {
    process.env.PATH = empty
    for (const value of ['darwin', 'win32', 'linux'].filter((name) => name !== platform.value)) {
      Object.defineProperty(process, 'platform', { ...platform, value })
      await assert.rejects(worker.request('scm.copy', { text: 'x' }), /Could not copy/)
    }
    // nodeBin's .cmd stubs are not found by spawnSync on Windows; the fallback order is the same everywhere.
    if (platform.value !== 'win32') {
      Object.defineProperty(process, 'platform', platform)
      const out = join(empty, 'xsel.json')
      nodeBin(empty, 'xclip', 'process.exit(1)')
      nodeBin(
        empty,
        'xsel',
        `const chunks = []
process.stdin.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
  require('fs').writeFileSync(${JSON.stringify(out)}, JSON.stringify([process.argv.slice(2), Buffer.concat(chunks).toString('utf8')]))
})`
      )
      Object.defineProperty(process, 'platform', { ...platform, value: 'linux' })
      assert.deepEqual(await worker.request('scm.copy', { text: '复制 x' }), { copied: true })
      assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')), [['--clipboard', '--input'], '复制 x'])
    }
  } finally {
    Object.defineProperty(process, 'platform', platform)
    process.env.PATH = previousPath
    await worker.deactivate()
    rmSync(empty, { recursive: true, force: true })
  }
})

test('picks the Orca CLI name for each platform', () => {
  assert.equal(main.orcaCliName('win32'), 'orca.cmd')
  assert.equal(main.orcaCliName('linux'), 'orca-ide')
  assert.equal(main.orcaCliName('darwin'), 'orca')
})

test('reads the view mode and AI toggle from Orca settings and generates a message', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-ui-'))
  const settings = mkdtempSync(join(tmpdir(), 'scm-ui-settings-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'a.txt'), 'a\n')
    git(root, ['add', 'a.txt'])
    const agent = nodeBin(settings, 'fake-ai', `process.stdout.write('Add a\\n')`)
    const worker = await mountWorker(main, { host: localWorkspaceHost(root) })
    try {
      useSettings(settings, { sourceControlViewMode: 'tree', commitMessageAi: { enabled: false } })
      const ui = await worker.request('scm.ui')
      assert.equal(ui.viewMode, 'tree')
      assert.equal(ui.ai, false)
      useSettings(settings, { sourceControlAi: { enabled: true }, commitMessageAi: { agentId: 'custom', customAgentCommand: `"${agent}"` } })
      assert.equal((await worker.request('scm.ui')).ai, true)
      assert.deepEqual(await worker.request('scm.generate', { path: root }), { message: 'Add a' })
    } finally {
      await worker.deactivate()
    }
  } finally {
    resetSettings()
    rmSync(root, { recursive: true, force: true })
    rmSync(settings, { recursive: true, force: true })
  }
})

test('notes a truncated scan and an unlisted focused workspace', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-many-'))
  try {
    for (let i = 0; i < 65; i++) mkdirSync(join(root, `r${i}`, '.git'), { recursive: true })
    const worker = await mountWorker(main, { host: localWorkspaceHost(root) })
    try {
      assert.match((await worker.request('scm.snapshot')).scanNote ?? '', /scan hit its limit/)
    } finally {
      await worker.deactivate()
    }
    const host = mockHost({
      results: {
        'workspace.readContext': { workspaceId: 'gone', branch: 'main', displayName: 'demo', terminals: [] },
        'workspace.list': { workspaces: [], truncated: false }
      }
    })
    const unlisted = await mountWorker(main, { host })
    try {
      assert.equal((await unlisted.request('scm.snapshot')).unsupported, 'The focused workspace is not listed.')
    } finally {
      await unlisted.deactivate()
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('logs a non-Error host failure from the status bar', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': () => {
        throw 'host gone'
      }
    }
  })
  const worker = await mountWorker(main, { host })
  try {
    assert.ok(worker.logs.some((line) => line.includes('host gone')))
  } finally {
    await worker.deactivate()
  }
})
