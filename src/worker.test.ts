import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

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

    const ui = await worker.request('scm.ui')
    assert.equal(typeof ui.chrome['refresh-cw'], 'string')
    assert.equal(ui.viewMode === 'list' || ui.viewMode === 'tree', true)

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
    const stub = join(root, 'orca-stub')
    const log = join(root, 'orca-args.json')
    writeFileSync(
      stub,
      `#!/usr/bin/env node
const fs = require('fs')
fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)))
if (process.env.ORCA_DIFF_STUB_FAIL) {
  process.stdout.write(JSON.stringify({ ok: false }))
  process.exit(1)
}
process.stdout.write(JSON.stringify({ ok: true, result: { opened: true } }))
`
    )
    chmodSync(stub, 0o755)
    process.env.ORCA_CLI_COMMAND = stub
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

      process.env.ORCA_DIFF_STUB_FAIL = '1'
      writeFileSync(join(root, 'README.md'), 'changed again\n')
      await worker.request('scm.open', { path: root, file: 'README.md', group: 'changes' })
      assert.deepEqual(host.callsOf('editor.open').at(-1), { workspaceId: 'ws1', path: 'README.md' })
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
  await assert.rejects(() => worker.request('scm.copy', {}), /Missing copy text/)
  await worker.deactivate()
})

test('copies text onto the clipboard', async () => {
  if (process.platform !== 'darwin') return
  const previous = spawnSync('pbpaste', { encoding: 'utf8' }).stdout
  const worker = await mountWorker(main, { host: mockHost({ results: {} }) })
  try {
    const marker = 'orca-scm-copy-' + Date.now()
    assert.deepEqual(await worker.request('scm.copy', { text: marker }), { copied: true })
    assert.equal(spawnSync('pbpaste', { encoding: 'utf8' }).stdout, marker)
  } finally {
    spawnSync('pbcopy', [], { input: previous })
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
          return /Loading…|加载中…/.test(String(row.text)) && row.tooltip === `${remote} · main`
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
  const dbPath = join(dbDir, 'profile-state.db')
  const previousDb = process.env.ORCA_PROFILE_DB
  try {
    initRepo(root)
    const db = new DatabaseSync(dbPath)
    db.exec('CREATE TABLE profile_state_documents (domain TEXT, payload TEXT)')
    db.prepare('INSERT INTO profile_state_documents (domain, payload) VALUES (?, ?)').run(
      'settings',
      JSON.stringify({ uiLanguage: 'plugin:acme.zh-pack/zh' })
    )
    db.close()
    process.env.ORCA_PROFILE_DB = dbPath
    await new Promise((resolve) => setTimeout(resolve, 2100))
    const host = localWorkspaceHost(root)
    const worker = await mountWorker(main, { host })
    try {
      await worker.command('scm.syncParent').catch(() => {})
      assert.equal(
        host.callsOf('statusBar.update').some((call) => String((call as Record<string, unknown>).text).includes('加载中…')),
        true
      )
    } finally {
      await worker.deactivate()
    }
  } finally {
    if (previousDb === undefined) delete process.env.ORCA_PROFILE_DB
    else process.env.ORCA_PROFILE_DB = previousDb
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
