// Workspace resolution, the repo-scan cache and the per-repo lock: the guard every git call goes through.
import { resolve } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { GitError } from './exec'
import { scanRepos } from './scan'
import type { ScmSnapshot } from './protocol'

export type Workspace = { id: string; path: string }

const locks = new Map<string, Promise<unknown>>()
const repoCache = new Map<string, { at: number; repos: string[]; truncated: boolean }>()
// shortcut: new or deleted nested repos show up within this TTL, or at once when a request names an unknown one
const REPO_SCAN_TTL_MS = 30_000

export async function locateWorkspace(orca: OrcaWorkerApi): Promise<Omit<ScmSnapshot, 'repos' | 'scanNote'>> {
  const focused = await orca.host.call('workspace.readContext', {})
  if (!focused?.workspaceId) return { unsupported: 'No workspace is focused.', workspaceId: null, workspacePath: null }
  const listed = await orca.host.call('workspace.list', {})
  const row = listed.workspaces.find((item) => item.id === focused.workspaceId)
  if (!row) return { unsupported: 'The focused workspace is not listed.', workspaceId: focused.workspaceId, workspacePath: null }
  if (!isLocalHost(row.hostId, row.path)) {
    return { unsupported: 'SSH and WSL workspaces are not supported.', workspaceId: row.id, workspacePath: row.path }
  }
  return { unsupported: null, workspaceId: row.id, workspacePath: row.path }
}

export function knownScan(workspacePath: string, fresh = false): { repos: string[]; truncated: boolean } {
  const cached = repoCache.get(workspacePath)
  if (!fresh && cached && Date.now() - cached.at < REPO_SCAN_TTL_MS) return cached
  const scan = scanRepos(workspacePath)
  const row = { at: Date.now(), repos: scan.repos, truncated: scan.truncated }
  repoCache.set(workspacePath, row)
  return row
}

export function knownRepos(workspacePath: string, fresh = false): string[] {
  return knownScan(workspacePath, fresh).repos
}

export async function withRepo<T>(workspace: Workspace, path: string, work: () => T | Promise<T>): Promise<T> {
  const target = resolve(path)
  if (!knownRepos(workspace.path).includes(target) && !knownRepos(workspace.path, true).includes(target)) {
    throw fail('invalid_params', 'Unknown repository.')
  }
  return lock(target, work)
}

export async function requireLocalWorkspace(orca: OrcaWorkerApi): Promise<Workspace> {
  const place = await locateWorkspace(orca)
  if (place.unsupported !== null) throw fail('action_failed', place.unsupported)
  // locateWorkspace sets both whenever unsupported is null.
  return { id: place.workspaceId!, path: place.workspacePath! }
}

function isLocalHost(hostId: string | null, path: string): boolean {
  if (hostId && hostId !== 'local') return false
  const lower = path.toLowerCase()
  return !lower.includes('wsl.localhost') && !lower.includes('wsl$') && !lower.startsWith('//wsl')
}

export async function lock<T>(key: string, work: () => T | Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve()
  let release!: () => void
  const current = new Promise<void>((resolveLock) => {
    release = resolveLock
  })
  const chained = previous.then(() => current)
  locks.set(key, chained)
  // Never rejects: every link only waits on a `current` that is always resolved.
  await previous
  try {
    return await work()
  } catch (error) {
    if (error instanceof GitError) throw fail(error.code, error.message)
    throw error
  } finally {
    release()
    if (locks.get(key) === chained) locks.delete(key)
  }
}

export function fail(code: string, message: string): Error {
  return Object.assign(new Error(message), { code })
}
