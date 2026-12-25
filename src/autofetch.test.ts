import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { assert, test } from 'orca/testing'
import { AUTO_FETCH_KEY, autoFetch, fetchSettled, startAutoFetch, stopAutoFetch } from './autofetch'
import { summarizeRepos } from './git'
import { lock } from './workspace'

function git(cwd: string, args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('fetches the focused workspace in the background so behind counts follow the remote', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-autofetch-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-autofetch-bare-'))
  const other = join(tmpdir(), 'scm-autofetch-other-' + Date.now())
  const store: Record<string, unknown> = { [AUTO_FETCH_KEY]: false }
  const logs: string[] = []
  const listeners: (() => unknown)[] = []
  let host: (method: string) => unknown = (method) =>
    method === 'workspace.readContext'
      ? { workspaceId: 'ws1' }
      : { workspaces: [{ id: 'ws1', kind: 'folder', name: 'demo', path: root, branch: null, hostId: 'local' }], truncated: false }
  const orca = {
    storage: { get: async (key: string) => store[key] ?? null },
    host: { call: async (method: string) => host(method) },
    events: { on: (_event: string, listener: () => unknown) => listeners.push(listener) },
    log: (line: string) => logs.push(line)
  } as unknown as OrcaWorkerApi
  const behind = async () => (await summarizeRepos(root, [root]))[0]?.behind
  try {
    git(root, ['init', '-b', 'main'])
    git(root, ['config', 'user.email', 'git@example.test'])
    git(root, ['config', 'user.name', 'Git Test'])
    writeFileSync(join(root, 'README.md'), 'hello\n')
    git(root, ['add', 'README.md'])
    git(root, ['commit', '-m', 'init'])
    git(bare, ['init', '--bare', '-b', 'main'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['clone', '--', bare, other])
    git(other, ['config', 'user.email', 'git@example.test'])
    git(other, ['config', 'user.name', 'Git Test'])
    git(other, ['commit', '--allow-empty', '-m', 'remote'])
    git(other, ['push'])

    stopAutoFetch()
    await autoFetch(orca)
    assert.equal(await behind(), 0, 'turned off in storage')

    delete store[AUTO_FETCH_KEY]
    startAutoFetch(orca, 20)
    await fetchSettled(root)
    await autoFetch(orca)
    assert.equal(await behind(), 1)
    await sleep(80)
    // A focus change back to the same workspace, also while a round is running, does not fetch again.
    await Promise.all([autoFetch(orca), listeners[0]?.()])
    await autoFetch(orca, true)
    stopAutoFetch()
    await autoFetch(orca)

    git(root, ['remote', 'set-url', 'origin', join(bare, 'missing')])
    // Hold the repo lock like a running user action, so the failing fetch is still pending below.
    const held = lock(resolve(root), () => sleep(150))
    const failing = autoFetch(orca)
    await sleep(50)
    // An action queued behind the pending fetch finds it already running and waits for it; the fetch must not
    // be visible while it is still queued, or the two would wait for each other.
    await lock(resolve(root), () => fetchSettled(root))
    await Promise.all([held, failing])
    await autoFetch(orca)
    assert.equal(logs.length, 1, 'one log per repeated failure')
    assert.match(logs[0] ?? '', /auto fetch/)
    git(root, ['remote', 'set-url', 'origin', bare])
    await autoFetch(orca)
    assert.equal(logs.length, 1)

    host = (method) => (method === 'workspace.readContext' ? null : {})
    await autoFetch(orca)
    host = () => {
      throw new Error('host gone')
    }
    await autoFetch(orca)
  } finally {
    stopAutoFetch()
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})
