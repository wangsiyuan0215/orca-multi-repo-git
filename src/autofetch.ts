// Background `git fetch` of every repo in the focused workspace, so the ahead/behind counts the 4 s poll
// reads from `git status -b` follow the remotes (VS Code's git.autofetch). The poll picks the new counts up.
import { resolve } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { gitAsync } from './exec'
import { mapLimit } from './git'
import { knownRepos, locateWorkspace, lock } from './workspace'

export const AUTO_FETCH_KEY = 'autoFetch'
const AUTO_FETCH_MS = 180_000
const AUTO_FETCH_TIMEOUT_MS = 60_000
const AUTO_FETCH_CONCURRENCY = 4

const fetching = new Map<string, Promise<unknown>>()
const warned = new Map<string, string>()
let timer: ReturnType<typeof setTimeout> | null = null
let generation = 0
let lastWorkspace = ''
let running: Promise<void> | null = null
let again = false

export function startAutoFetch(orca: OrcaWorkerApi, every = AUTO_FETCH_MS): void {
  stopAutoFetch()
  const current = generation
  orca.events.on('workspace.changed', () => autoFetch(orca, true))
  void autoFetch(orca)
  const schedule = () => {
    timer = setTimeout(async () => {
      await autoFetch(orca)
      if (current === generation) schedule()
    }, every)
    timer.unref?.()
  }
  schedule()
}

/** Stops the timer; resolves once the round already running is done (a git child still holds its repo directory). */
export function stopAutoFetch(): Promise<void> | undefined {
  generation++
  if (timer) clearTimeout(timer)
  timer = null
  lastWorkspace = ''
  again = false
  return running ?? undefined
}

/** Fetches the focused workspace's repos; `onlyNew` skips the workspace fetched last (a focus change back to it). */
export function autoFetch(orca: OrcaWorkerApi, onlyNew = false): Promise<void> {
  if (running) {
    again ||= onlyNew
    return running
  }
  running = fetchWorkspace(orca, onlyNew).finally(() => {
    running = null
    if (!again) return
    again = false
    void autoFetch(orca, true)
  })
  return running
}

/** Resolves once a background fetch of `path` is done, so a user's git action never races it on ref locks. */
export function fetchSettled(path: string): Promise<unknown> {
  return (fetching.get(resolve(path)) ?? Promise.resolve()).catch(() => undefined)
}

async function fetchWorkspace(orca: OrcaWorkerApi, onlyNew: boolean): Promise<void> {
  try {
    if ((await orca.storage.get(AUTO_FETCH_KEY)) === false) return
    const place = await locateWorkspace(orca)
    if (place.unsupported || !place.workspacePath) return
    if (onlyNew && place.workspacePath === lastWorkspace) return
    lastWorkspace = place.workspacePath
    await mapLimit(knownRepos(place.workspacePath), AUTO_FETCH_CONCURRENCY, (path) => fetchRepo(orca, path))
  } catch {
    // The status bar logs host failures; the next tick tries again.
  }
}

async function fetchRepo(orca: OrcaWorkerApi, path: string): Promise<void> {
  const key = resolve(path)
  // Wait for a running user action, then fetch outside the lock so the poll's `git status` is not held up.
  // Registered only once the lock is ours: an action holding the lock awaits `fetchSettled`, so a fetch still
  // queued behind it must not be in the map (it would wait for the action that waits for it).
  let work!: Promise<unknown>
  await lock(key, () => {
    // Never a sign-in window from the background (Git Credential Manager on Windows); a user's own Fetch still may.
    work = gitAsync(path, ['-c', 'credential.interactive=never', 'fetch', '--prune'], AUTO_FETCH_TIMEOUT_MS)
    fetching.set(key, work)
  })
  try {
    await work
    warned.delete(key)
  } catch (error) {
    const message = (error as Error).message
    if (warned.get(key) !== message) orca.log(`auto fetch ${path}: ${message}`)
    warned.set(key, message)
  } finally {
    if (fetching.get(key) === work) fetching.delete(key)
  }
}
