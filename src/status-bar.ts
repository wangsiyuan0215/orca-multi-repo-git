// Status-bar item for the parent repo: branch and ahead/behind, polled on its own timer, plus "Sync Parent Repository".
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { fetchSettled } from './autofetch'
import { readRemoteUrl, summarizeRepos, syncRepo } from './git'
import { readOrcaSettings } from './icons'
import type { ScmSnapshot } from './protocol'
import { fail, knownRepos, locateWorkspace, lock, requireLocalWorkspace, withRepo } from './workspace'

const STATUS_POLL_MS = 4000
const STATUS_TEXT_MAX = 64
const STATUS_TOOLTIP_MAX = 256
const STATUS_GAP = '\u00a0\u00a0\u00a0'
const STATUS_LOADING_GAP = '\u00a0\u00a0'
const statusLast = new Map<string, string>()
let statusTimer: ReturnType<typeof setTimeout> | null = null
let statusGeneration = 0
let statusBusy = false
let statusWarned = ''
let statusSyncing = false
let statusPending = false
let statusLabel = ''
let statusTooltip = ''
let statusRemoteKey = ''
let statusRemoteUrl = ''

type StatusPatch = { text?: string; icon?: 'branch'; tooltip?: string; visible?: boolean }

export async function startStatusBar(orca: OrcaWorkerApi): Promise<void> {
  statusLast.clear()
  statusWarned = ''
  statusPending = false
  statusRemoteKey = ''
  statusRemoteUrl = ''
  const generation = ++statusGeneration
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = null
  orca.commands.register('scm.syncParent', async () => {
    try {
      await syncParentRepo(orca)
    } catch (error) {
      const message = errorText(error)
      orca.log(`scm.syncParent failed: ${message}`)
      // Orca refuses a notification body over 1000 characters, which git errors can exceed.
      await orca.host.call('notifications.show', { title: 'Multi-Repo Git', body: message.slice(0, 1000) }).catch(() => {})
    }
  })
  orca.events.on('workspace.changed', async () => {
    await refreshStatusBar(orca)
  })
  await refreshStatusBar(orca)
  scheduleStatusBar(orca, generation)
}

export function stopStatusBar(): void {
  statusGeneration++
  if (statusTimer) clearTimeout(statusTimer)
  statusTimer = null
  statusLast.clear()
  statusWarned = ''
  statusPending = false
  statusRemoteKey = ''
  statusRemoteUrl = ''
}

function scheduleStatusBar(orca: OrcaWorkerApi, generation: number): void {
  statusTimer = setTimeout(async () => {
    await refreshStatusBar(orca)
    if (generation === statusGeneration) scheduleStatusBar(orca, generation)
  }, STATUS_POLL_MS)
  statusTimer.unref?.()
}

export async function refreshStatusBar(orca: OrcaWorkerApi): Promise<void> {
  if (statusBusy || statusSyncing) {
    statusPending = true
    return
  }
  statusBusy = true
  try {
    const place = await locateWorkspace(orca)
    if (!(await statusPaintReady(orca, place))) return
    if (place.unsupported || !place.workspacePath) {
      await hideStatusBar(orca)
      return
    }
    const parent = parentRepoPath(place.workspacePath)
    if (!parent) {
      if (!(await statusPaintReady(orca, place))) return
      await hideStatusBar(orca)
      return
    }
    const summary = (await summarizeRepos(place.workspacePath, [parent], (path, work) => lock(resolve(path), work)))[0]!
    if (summary.error) {
      if (!(await statusPaintReady(orca, place))) return
      await showStatusBar(orca, '?', statusText(`Parent repository: ${summary.error}`, STATUS_TOOLTIP_MAX))
      return
    }
    const branch = summary.branch || 'HEAD'
    const counts = [summary.behind ? `↓${summary.behind}` : '', summary.ahead ? `↑${summary.ahead}` : ''].filter(Boolean).join(' ')
    const suffix = counts
    const remote = await cachedRemoteUrl(parent, summary.upstream)
    if (!(await statusPaintReady(orca, place))) return
    // NBSP so the status bar does not collapse the gap.
    const room = Math.max(1, STATUS_TEXT_MAX - suffix.length - (suffix ? STATUS_GAP.length : 0))
    await showStatusBar(
      orca,
      `${statusText(branch, room)}${suffix ? STATUS_GAP + suffix : ''}`,
      statusText(remote ? `${remote} · ${branch}` : branch, STATUS_TOOLTIP_MAX)
    )
  } catch (error) {
    const message = errorText(error)
    if (statusWarned !== message) {
      statusWarned = message
      orca.log(`status bar: ${message}`)
    }
    if (!statusSyncing) await hideStatusBar(orca)
  } finally {
    statusBusy = false
    if (statusPending && !statusSyncing) {
      statusPending = false
      await refreshStatusBar(orca)
    }
  }
}

async function statusPaintReady(
  orca: OrcaWorkerApi,
  place: Omit<ScmSnapshot, 'repos' | 'scanNote'>
): Promise<boolean> {
  if (statusSyncing) {
    statusPending = true
    return false
  }
  const now = await locateWorkspace(orca)
  if (now.workspaceId !== place.workspaceId || now.workspacePath !== place.workspacePath) {
    statusPending = true
    return false
  }
  return true
}

async function cachedRemoteUrl(path: string, upstream: string | null): Promise<string> {
  // shortcut: a changed remote URL stays stale until the parent path or upstream changes
  const key = path + '\0' + (upstream ?? '')
  if (key === statusRemoteKey) return statusRemoteUrl
  statusRemoteUrl = await readRemoteUrl(path, upstream)
  statusRemoteKey = key
  return statusRemoteUrl
}

async function hideStatusBar(orca: OrcaWorkerApi): Promise<void> {
  statusLabel = ''
  statusTooltip = ''
  await setStatusItem(orca, 'parent', { visible: false })
}

async function showStatusBar(orca: OrcaWorkerApi, text: string, tooltip: string): Promise<void> {
  statusLabel = text
  statusTooltip = tooltip
  await setStatusItem(orca, 'parent', { visible: true, icon: 'branch', text, tooltip })
}

async function showStatusLoading(orca: OrcaWorkerApi): Promise<void> {
  const loading = statusLoadingText()
  const suffix = STATUS_LOADING_GAP + loading
  const text = (statusLabel ? statusText(statusLabel, STATUS_TEXT_MAX - suffix.length) : '') + suffix
  await setStatusItem(orca, 'parent', { visible: true, icon: 'branch', text, tooltip: statusTooltip || loading })
}

function statusLoadingText(): string {
  return /^zh\b/i.test(statusLocale()) ? '加载中…' : 'Loading…'
}

function statusLocale(): string {
  const settings = readOrcaSettings()
  const lang = typeof settings.uiLanguage === 'string' ? settings.uiLanguage : 'system'
  if (lang && lang !== 'system') {
    const locale = lang.startsWith('plugin:') ? lang.slice(lang.lastIndexOf('/') + 1) : lang
    return locale.replaceAll('_', '-')
  }
  const apple = process.platform === 'darwin' ? (spawnSync('defaults', ['read', '-g', 'AppleLocale'], { encoding: 'utf8' }).stdout?.trim() || '') : ''
  const appleLocale = apple.replaceAll('_', '-')
  if (appleLocale) return appleLocale
  return (process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || 'en').replaceAll('_', '-')
}

async function setStatusItem(orca: OrcaWorkerApi, id: string, patch: StatusPatch): Promise<void> {
  const key = JSON.stringify(patch)
  if (statusLast.get(id) === key) return
  try {
    await orca.host.call('statusBar.update', { id, ...patch })
    statusLast.set(id, key)
    statusWarned = ''
  } catch (error) {
    const message = errorText(error)
    if (statusWarned !== message) {
      statusWarned = message
      orca.log(`statusBar.update ${id}: ${message}`)
    }
  }
}

function parentRepoPath(workspacePath: string): string | null {
  const root = resolve(workspacePath)
  if (!existsSync(join(root, '.git'))) return null
  if (knownRepos(workspacePath).includes(root)) return root
  return knownRepos(workspacePath, true).includes(root) ? root : null
}

async function syncParentRepo(orca: OrcaWorkerApi): Promise<void> {
  const workspace = await requireLocalWorkspace(orca)
  const parent = parentRepoPath(workspace.path)
  if (!parent) throw fail('action_failed', 'No parent repository in this workspace.')
  if (statusSyncing) return
  statusSyncing = true
  await showStatusLoading(orca)
  try {
    await withRepo(workspace, parent, async () => {
      await fetchSettled(parent)
      syncRepo(parent)
      orca.panels.post('scm.changed', { workspaceId: workspace.id })
    })
  } finally {
    statusSyncing = false
    await refreshStatusBar(orca)
  }
}

function statusText(value: string, max: number): string {
  const clean = value
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
  const text = clean || '?'
  return text.length > max ? text.slice(0, max - 1) + '…' : text
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
