// Trusted worker: resolve the focused local workspace, scan its git repos, and
// run git only on paths that scan returned.
import { execFile, spawnSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { commandLine, generateCommitMessage, stopCommitMessage } from './commit-ai'
import {
  checkoutRef,
  commitRepo,
  fetchRepo,
  scanRepos,
  discardGroups,
  FILES_LIMIT,
  GitError,
  GIT_OPS,
  pullRepo,
  pushRepo,
  runOp,
  runOps,
  readCommitFiles,
  readCommitInfo,
  readCommits,
  readFilePatch,
  readPatch,
  readRepoAsync,
  safeRepoFile,
  discardFile,
  discardFiles,
  stageFile,
  stageFiles,
  stageGroups,
  readRemoteUrl,
  summarizeRepos,
  syncRepo,
  unstageFile,
  isInside,
  workspaceRelative,
  writeRevisionFile
} from './git'
import { readActions, readJobs, runAction } from './github'
import { chromeIcons, readOrcaSettings, resolveFileIcon, resolveFolderIcon } from './icons'
import type { ActionOp, FileGroup, GitOp, ScmCommitRange, ScmFile, ScmRepoDetail, ScmSnapshot, ScmUi } from './protocol'

type Workspace = { id: string; path: string }

const locks = new Map<string, Promise<unknown>>()
const repoCache = new Map<string, { at: number; repos: string[]; truncated: boolean }>()
/** Per panel: the Actions request still running, aborted when that panel asks again. */
const actionsRuns = new Map<string, AbortController>()
// shortcut: new or deleted nested repos show up within this TTL, or at once when a request names an unknown one
const REPO_SCAN_TTL_MS = 30_000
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

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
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
      await orca.host.call('notifications.show', { title: 'Multi-Repo Git', body: message }).catch(() => {})
    }
  })
  orca.events.on('workspace.changed', async () => {
    await refreshStatusBar(orca)
  })
  await refreshStatusBar(orca)
  scheduleStatusBar(orca, generation)
  orca.panels.handle('scm.snapshot', async () => snapshot(orca))
  orca.panels.handle('scm.ui', async () => readUi())

  orca.panels.handle('scm.repo', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => viewRepo(path))
  })

  orca.panels.handle('scm.stage', async (input) =>
    mutate(orca, repoPath(input), () => stageFile(repoPath(input), filePath(input)))
  )
  orca.panels.handle('scm.unstage', async (input) =>
    mutate(orca, repoPath(input), () => unstageFile(repoPath(input), filePath(input)))
  )
  orca.panels.handle('scm.stageAll', async (input) =>
    mutate(orca, repoPath(input), () => {
      const groups = groupList(input)
      if (groups) stageGroups(repoPath(input), groups)
      else stageFiles(repoPath(input), fileList(input))
    })
  )
  orca.panels.handle('scm.discard', async (input) =>
    mutate(orca, repoPath(input), () => discardFile(repoPath(input), filePath(input), groupOf(input)))
  )
  orca.panels.handle('scm.discardAll', async (input) =>
    mutate(orca, repoPath(input), () => {
      const groups = groupList(input)
      if (groups) discardGroups(repoPath(input), groups)
      else discardFiles(repoPath(input), discardList(input))
    })
  )
  orca.panels.handle('scm.commit', async (input) =>
    mutate(orca, repoPath(input), () => commitRepo(repoPath(input), messageOf(input)))
  )
  orca.panels.handle('scm.generate', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    await withRepo(workspace, path, () => null)
    return { message: await generateCommitMessage(path) }
  })
  orca.panels.handle('scm.generateStop', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    await withRepo(workspace, path, () => null)
    return { stopped: stopCommitMessage(path) }
  })
  orca.panels.handle('scm.pull', async (input) => mutate(orca, repoPath(input), () => pullRepo(repoPath(input))))
  orca.panels.handle('scm.fetch', async (input) => mutate(orca, repoPath(input), () => fetchRepo(repoPath(input), field(input, 'ref'))))
  orca.panels.handle('scm.push', async (input) =>
    mutate(orca, repoPath(input), () => pushRepo(repoPath(input), field(input, 'branch')))
  )
  orca.panels.handle('scm.sync', async (input) => mutate(orca, repoPath(input), () => syncRepo(repoPath(input))))
  orca.panels.handle('scm.op', async (input) => {
    const refs = refsOf(input)
    return mutate(orca, repoPath(input), () =>
      refs ? runOps(repoPath(input), opOf(input), refs) : runOp(repoPath(input), opOf(input), field(input, 'ref'), field(input, 'name'))
    )
  })
  orca.panels.handle('scm.checkout', async (input) =>
    mutate(orca, repoPath(input), () => checkoutRef(repoPath(input), branchOf(input), checkoutKind(input)))
  )
  orca.panels.handle('scm.commits', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => readCommits(path, refOf(input), skipOf(input), rangeOf(input)))
  })
  orca.panels.handle('scm.commitFiles', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => readCommitFiles(path, hashOf(input)).map(decorateFile))
  })

  orca.panels.handle('scm.commitInfo', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => readCommitInfo(path, hashOf(input)))
  })

  orca.panels.handle('scm.patch', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => ({
      patch: field(input, 'file') === undefined ? readPatch(path, hashOf(input)) : readFilePatch(path, filePath(input), groupOf(input))
    }))
  })

  orca.panels.handle('scm.reveal', async (input) => {
    const workspace = await requireLocalWorkspace(orca)
    const path = repoPath(input)
    const file = filePath(input)
    return withRepo(workspace, path, () => {
      revealPath(resolve(path, safeRepoFile(path, file)))
      return { revealed: true as const }
    })
  })

  orca.panels.handle('scm.actions', async (input, { panel, signal }) => {
    actionsRuns.get(panel.id)?.abort()
    const run = new AbortController()
    actionsRuns.set(panel.id, run)
    try {
      const workspace = await requireLocalWorkspace(orca)
      const views = viewsOf(input)
      const fresh = Boolean(input && typeof input === 'object' && (input as { fresh?: unknown }).fresh === true)
      return await readActions(knownRepos(workspace.path).map((path) => ({ path, view: views[path] })), fresh, AbortSignal.any([signal, run.signal]))
    } finally {
      if (actionsRuns.get(panel.id) === run) actionsRuns.delete(panel.id)
    }
  })
  orca.panels.handle('scm.actionJobs', async (input) => {
    const path = repoPath(input)
    await withRepo(await requireLocalWorkspace(orca), path, () => null)
    return { jobs: await readJobs(path, runIdOf(input)) }
  })
  orca.panels.handle('scm.actionOp', async (input) => {
    const path = repoPath(input)
    await withRepo(await requireLocalWorkspace(orca), path, () => null)
    return runAction(path, runIdOf(input), actionOpOf(input))
  })

  orca.panels.handle('scm.copy', async (input) => {
    const text = field(input, 'text')
    if (text === undefined) throw fail('invalid_params', 'Missing copy text.')
    if (text.length > 1_000_000) throw fail('invalid_params', 'Copy text is too large.')
    writeClipboard(text)
    return { copied: true as const }
  })

  orca.panels.handle('scm.open', async (input) => {
    const workspace = await requireLocalWorkspace(orca)
    const path = repoPath(input)
    const file = filePath(input)
    const group = optionalGroup(input)
    const hash = field(input, 'hash')
    return withRepo(workspace, path, async () => {
      if (hash) {
        // git prints the real long path: compare real paths (macOS /var vs /private/var, symlinks, Windows 8.3 names like RUNNER~1).
        const copy = realpathSync.native(writeRevisionFile(path, hash, file))
        const root = realpathSync.native(workspace.path)
        if (!isInside(root, copy)) throw fail('action_failed', 'This repository keeps its git folder outside the workspace, so Orca cannot open that version.')
        await orca.host.call('editor.open', { workspaceId: workspace.id, path: relative(root, copy).split(sep).join('/') })
        return { opened: true as const }
      }
      const rel = workspaceRelative(workspace.path, path, file)
      // shortcut: editor.openDiff is not in host API 1.10; open the native tab through the Orca CLI until it ships
      if (group && (await readRepoAsync(path)).files.some((item) => item.path === file && item.group === group)) {
        if (await openNativeDiff(workspace.path, resolve(workspace.path, rel), group === 'staged')) return { opened: true as const }
        if (!existsSync(resolve(path, file))) throw fail('action_failed', 'Could not open the diff.')
      }
      await orca.host.call('editor.open', { workspaceId: workspace.id, path: rel })
      return { opened: true as const }
    })
  })
}

function readUi(): ScmUi {
  const settings = readOrcaSettings()
  const source = settings.sourceControlAi && typeof settings.sourceControlAi === 'object' ? (settings.sourceControlAi as Record<string, unknown>) : {}
  const legacy = settings.commitMessageAi && typeof settings.commitMessageAi === 'object' ? (settings.commitMessageAi as Record<string, unknown>) : {}
  return {
    chrome: chromeIcons(),
    viewMode: settings.sourceControlViewMode === 'tree' ? 'tree' : 'list',
    ai: source.enabled !== false && !(source.enabled !== true && legacy.enabled === false),
    file: resolveFileIcon('file'),
    folder: resolveFolderIcon('', false),
    folderOpen: resolveFolderIcon('', true)
  }
}

async function viewRepo(path: string): Promise<ScmRepoDetail> {
  const detail = await readRepoAsync(path)
  const filesMore = Math.max(0, detail.files.length - FILES_LIMIT)
  const files = filesMore ? detail.files.slice(0, FILES_LIMIT) : detail.files
  const icons: NonNullable<ScmRepoDetail['icons']> = {}
  const bySvg = new Map<string, string>()
  const decorated = files.map((file) => {
    const icon = resolveFileIcon(file.path)
    let iconId = bySvg.get(icon.svg)
    if (!iconId) {
      iconId = String(bySvg.size)
      bySvg.set(icon.svg, iconId)
      icons[iconId] = icon
    }
    return { ...file, iconId }
  })
  return { ...detail, files: decorated, ...(filesMore ? { filesMore } : {}), icons }
}

function decorateFile(file: ScmFile): ScmFile {
  return { ...file, icon: resolveFileIcon(file.path) }
}

async function snapshot(orca: OrcaWorkerApi): Promise<ScmSnapshot> {
  const place = await locateWorkspace(orca)
  if (place.unsupported || !place.workspacePath) return { ...place, scanNote: null, repos: [] }
  const scan = knownScan(place.workspacePath)
  return {
    ...place,
    scanNote: scan.truncated ? 'Some repositories were skipped because the workspace scan hit its limit.' : null,
    repos: await summarizeRepos(place.workspacePath, scan.repos, (path, work) => lock(resolve(path), work))
  }
}

async function locateWorkspace(orca: OrcaWorkerApi): Promise<Omit<ScmSnapshot, 'repos' | 'scanNote'>> {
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

function knownScan(workspacePath: string, fresh = false): { repos: string[]; truncated: boolean } {
  const cached = repoCache.get(workspacePath)
  if (!fresh && cached && Date.now() - cached.at < REPO_SCAN_TTL_MS) return cached
  const scan = scanRepos(workspacePath)
  const row = { at: Date.now(), repos: scan.repos, truncated: scan.truncated }
  repoCache.set(workspacePath, row)
  return row
}

function knownRepos(workspacePath: string, fresh = false): string[] {
  return knownScan(workspacePath, fresh).repos
}

async function mutate(orca: OrcaWorkerApi, path: string, work: () => void): Promise<ScmRepoDetail> {
  const workspace = await requireLocalWorkspace(orca)
  const detail = await withRepo(workspace, path, async () => {
    work()
    const detail = await viewRepo(path)
    orca.panels.post('scm.changed', { workspaceId: workspace.id })
    return detail
  })
  await refreshStatusBar(orca)
  return detail
}

export function deactivate(): void {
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

async function refreshStatusBar(orca: OrcaWorkerApi): Promise<void> {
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

async function withRepo<T>(workspace: Workspace, path: string, work: () => T | Promise<T>): Promise<T> {
  const target = resolve(path)
  if (!knownRepos(workspace.path).includes(target) && !knownRepos(workspace.path, true).includes(target)) {
    throw fail('invalid_params', 'Unknown repository.')
  }
  return lock(target, work)
}

async function requireLocalWorkspace(orca: OrcaWorkerApi): Promise<Workspace> {
  const place = await locateWorkspace(orca)
  if (place.unsupported || !place.workspaceId || !place.workspacePath) {
    throw fail('action_failed', place.unsupported ?? 'Workspace unavailable.')
  }
  return { id: place.workspaceId, path: place.workspacePath }
}

function isLocalHost(hostId: string | null, path: string): boolean {
  if (hostId && hostId !== 'local') return false
  const lower = path.toLowerCase()
  return !lower.includes('wsl.localhost') && !lower.includes('wsl$') && !lower.startsWith('//wsl')
}

function repoPath(input: unknown): string {
  const path = field(input, 'path')
  if (!path) throw fail('invalid_params', 'Missing repository path.')
  return path
}

function filePath(input: unknown): string {
  const file = field(input, 'file')
  if (!file) throw fail('invalid_params', 'Missing file path.')
  return file
}

function fileList(input: unknown): string[] {
  const files = input && typeof input === 'object' ? (input as { files?: unknown }).files : undefined
  if (!Array.isArray(files) || files.length === 0 || files.some((file) => typeof file !== 'string' || !file)) {
    throw fail('invalid_params', 'Missing file path.')
  }
  return files
}

function groupList(input: unknown): FileGroup[] | null {
  const groups = input && typeof input === 'object' ? (input as { groups?: unknown }).groups : undefined
  if (groups === undefined) return null
  if (!Array.isArray(groups) || groups.length === 0) throw fail('invalid_params', 'Missing file group.')
  return groups.map((group) => {
    if (group === 'conflict' || group === 'staged' || group === 'changes' || group === 'untracked') return group
    throw fail('invalid_params', 'Missing file group.')
  })
}

function groupOf(input: unknown): 'conflict' | 'staged' | 'changes' | 'untracked' {
  const group = optionalGroup(input)
  if (!group) throw fail('invalid_params', 'Missing file group.')
  return group
}

function optionalGroup(input: unknown): 'conflict' | 'staged' | 'changes' | 'untracked' | undefined {
  const group = field(input, 'group')
  if (group === undefined) return undefined
  if (group === 'conflict' || group === 'staged' || group === 'changes' || group === 'untracked') return group
  throw fail('invalid_params', 'Missing file group.')
}

function openNativeDiff(workspacePath: string, absFile: string, staged: boolean): Promise<boolean> {
  const args = ['file', 'diff', absFile, '--worktree', 'path:' + workspacePath, '--focus', '--json']
  if (staged) args.splice(3, 0, '--staged')
  let command: ReturnType<typeof commandLine>
  try {
    command = commandLine(orcaCli(), args)
  } catch {
    return Promise.resolve(false)
  }
  return new Promise((resolveDiff) => {
    const options = { encoding: 'utf8' as const, timeout: 15_000, windowsVerbatimArguments: command.windowsVerbatimArguments }
    execFile(command.file, command.args, options, (error, stdout) => {
      if (error) return resolveDiff(false)
      try {
        const parsed = JSON.parse(stdout) as { ok?: boolean; result?: { opened?: boolean } }
        resolveDiff(parsed.ok === true && parsed.result?.opened === true)
      } catch {
        resolveDiff(false)
      }
    })
  })
}

export function orcaCliName(platform: string = process.platform): string {
  return platform === 'win32' ? 'orca.cmd' : platform === 'linux' ? 'orca-ide' : 'orca'
}

function orcaCli(): string {
  const configured = process.env.ORCA_CLI_COMMAND?.trim()
  if (configured && existsSync(configured)) return configured
  const bin = orcaCliName()
  let dir = dirname(process.execPath)
  for (let i = 0; i < 8; i++) {
    for (const rel of [join('Resources', 'bin', bin), join('resources', 'bin', bin), join('bin', bin)]) {
      const candidate = join(dir, rel)
      if (existsSync(candidate)) return candidate
    }
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return bin
}

function discardList(input: unknown): { path: string; group: 'conflict' | 'staged' | 'changes' | 'untracked' }[] {
  const files = input && typeof input === 'object' ? (input as { files?: unknown }).files : undefined
  if (!Array.isArray(files) || files.length === 0) throw fail('invalid_params', 'Missing file path.')
  return files.map((file) => {
    if (!file || typeof file !== 'object') throw fail('invalid_params', 'Missing file path.')
    const path = (file as { path?: unknown }).path
    const group = (file as { group?: unknown }).group
    if (typeof path !== 'string' || !path) throw fail('invalid_params', 'Missing file path.')
    if (group !== 'conflict' && group !== 'staged' && group !== 'changes' && group !== 'untracked') {
      throw fail('invalid_params', 'Missing file group.')
    }
    return { path, group }
  })
}

function messageOf(input: unknown): string {
  return field(input, 'message') ?? ''
}

function branchOf(input: unknown): string {
  const branch = field(input, 'branch')
  if (!branch) throw fail('invalid_params', 'Missing branch name.')
  return branch
}

function refOf(input: unknown): string {
  const ref = field(input, 'ref')
  if (!ref) throw fail('invalid_params', 'Missing ref name.')
  return ref
}

function refsOf(input: unknown): string[] | undefined {
  const refs = input && typeof input === 'object' ? (input as { refs?: unknown }).refs : undefined
  if (refs === undefined) return undefined
  if (!Array.isArray(refs) || !refs.length || refs.length > 500 || !refs.every((ref) => typeof ref === 'string' && ref)) {
    throw fail('invalid_params', 'Invalid ref list.')
  }
  return refs
}

function skipOf(input: unknown): number {
  const skip = input && typeof input === 'object' ? (input as { skip?: unknown }).skip : undefined
  if (skip === undefined) return 0
  if (typeof skip !== 'number' || !Number.isInteger(skip) || skip < 0) throw fail('invalid_params', 'Invalid commit offset.')
  return skip
}

function rangeOf(input: unknown): ScmCommitRange | undefined {
  const range = input && typeof input === 'object' ? (input as { range?: unknown }).range : undefined
  if (range === undefined || range === 'incoming' || range === 'outgoing') return range
  throw fail('invalid_params', 'Invalid commit range.')
}

function hashOf(input: unknown): string {
  const hash = field(input, 'hash')
  if (!hash) throw fail('invalid_params', 'Missing commit.')
  return hash
}

function opOf(input: unknown): GitOp {
  const op = field(input, 'op')
  const known = GIT_OPS.find((item) => item === op)
  if (!known) throw fail('invalid_params', 'Unknown git operation.')
  return known
}

function viewsOf(input: unknown): Record<string, string | undefined> {
  const views = input && typeof input === 'object' ? (input as { views?: unknown }).views : undefined
  if (!views || typeof views !== 'object') return {}
  return Object.fromEntries(Object.entries(views).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''))
}

function runIdOf(input: unknown): number {
  const runId = input && typeof input === 'object' ? (input as { runId?: unknown }).runId : undefined
  if (typeof runId !== 'number' || !Number.isSafeInteger(runId) || runId <= 0) throw fail('invalid_params', 'Invalid workflow run.')
  return runId
}

function actionOpOf(input: unknown): ActionOp {
  const op = field(input, 'op')
  if (op === 'rerunFailed' || op === 'rerun' || op === 'cancel') return op
  throw fail('invalid_params', 'Unknown Actions operation.')
}

function checkoutKind(input: unknown): 'local' | 'remote' | 'tag' {
  const kind = field(input, 'kind') ?? 'local'
  if (kind === 'local' || kind === 'remote' || kind === 'tag') return kind
  throw fail('invalid_params', 'Cannot check out this ref.')
}

function field(input: unknown, key: string): string | undefined {
  if (!input || typeof input !== 'object') return undefined
  const value = (input as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : undefined
}

async function lock<T>(key: string, work: () => T | Promise<T>): Promise<T> {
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

function revealPath(abs: string): void {
  let target = abs
  while (!existsSync(target)) target = dirname(target)
  const [bin, args]: [string, string[]] =
    process.platform === 'darwin'
      ? ['open', ['-R', target]]
      : process.platform === 'win32'
        ? ['explorer', [`/select,"${target}"`]]
        : ['xdg-open', [target === abs ? dirname(abs) : target]]
  // explorer exits 1 even after opening the folder, so only a failed launch counts.
  if (spawnSync(bin, args, { stdio: 'ignore', timeout: 5_000, windowsVerbatimArguments: true }).error) {
    throw fail('internal', 'Could not reveal the file.')
  }
}

function writeClipboard(text: string): void {
  const ok = (bin: string, args: string[], input: string | Buffer) => spawnSync(bin, args, { input, timeout: 5_000 }).status === 0
  const copied =
    process.platform === 'darwin'
      ? ok('pbcopy', [], text)
      : process.platform === 'win32'
        ? ok('clip', [], Buffer.from('\uFEFF' + text, 'utf16le'))
        : ok('wl-copy', [], text) || ok('xclip', ['-selection', 'clipboard'], text) || ok('xsel', ['--clipboard', '--input'], text)
  if (!copied) throw fail('internal', 'Could not copy.')
}

function fail(code: string, message: string): Error {
  return Object.assign(new Error(message), { code })
}
