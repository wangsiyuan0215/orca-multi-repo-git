// Trusted worker: resolve the focused local workspace, scan its git repos, and
// run git only on paths that scan returned.
import { execFile, spawnSync } from 'node:child_process'
import { existsSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { fetchSettled, startAutoFetch, stopAutoFetch } from './autofetch'
import { generateCommitMessage, stopCommitMessage } from './commit-ai'
import { commandLine } from './exec'
import {
  checkoutRef,
  commitRepo,
  fetchRepo,
  discardGroups,
  FILES_LIMIT,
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
  summarizeRepos,
  syncRepo,
  unstageFile,
  isInside,
  workspaceRelative,
  writeRevisionFile
} from './git'
import { readActions, readIssues, readJobs, repoSlug, runAction } from './github'
import { chromeIcons, readOrcaSettings, resolveFileIcon, resolveFolderIcon } from './icons'
import type { ActionOp, FileGroup, GitOp, ScmCommitRange, ScmFile, ScmRepoDetail, ScmSnapshot, ScmUi } from './protocol'
import { refreshStatusBar, startStatusBar, stopStatusBar } from './status-bar'
import { fail, knownRepos, knownScan, locateWorkspace, lock, requireLocalWorkspace, withRepo } from './workspace'

export function deactivate(): Promise<void> | undefined {
  stopStatusBar()
  return stopAutoFetch()
}

/** Per panel: the Actions request still running, aborted when that panel asks again. */
const actionsRuns = new Map<string, AbortController>()
/** Per panel: the Issues request still running, aborted when that panel asks again. */
const issuesRuns = new Map<string, AbortController>()

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  await startStatusBar(orca)
  startAutoFetch(orca)
  orca.panels.handle('scm.snapshot', async (input) => snapshot(orca, prop(input, 'fresh') === true))
  orca.panels.handle('scm.ui', async () => readUi())

  orca.panels.handle('scm.repo', async (input) => {
    const path = repoPath(input)
    const workspace = await requireLocalWorkspace(orca)
    return withRepo(workspace, path, () => viewRepo(path))
  })

  orca.panels.handle('scm.stage', async (input) =>
    mutate(orca, repoPath(input), () => stageFile(repoPath(input), filePath(input)), false)
  )
  orca.panels.handle('scm.unstage', async (input) =>
    mutate(orca, repoPath(input), () => unstageFile(repoPath(input), filePath(input)), false)
  )
  orca.panels.handle('scm.stageAll', async (input) =>
    mutate(orca, repoPath(input), () => {
      const groups = groupList(input)
      if (groups) stageGroups(repoPath(input), groups)
      else stageFiles(repoPath(input), fileList(input))
    }, false)
  )
  orca.panels.handle('scm.discard', async (input) =>
    mutate(orca, repoPath(input), () => discardFile(repoPath(input), filePath(input), groupOf(input)), false)
  )
  orca.panels.handle('scm.discardAll', async (input) =>
    mutate(orca, repoPath(input), () => {
      const groups = groupList(input)
      if (groups) discardGroups(repoPath(input), groups)
      else discardFiles(repoPath(input), discardList(input))
    }, false)
  )
  orca.panels.handle('scm.commit', async (input) =>
    mutate(orca, repoPath(input), () => commitRepo(repoPath(input), messageOf(input)), false)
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
  orca.panels.handle('scm.sync', async (input) => {
    let synced = { pulled: 0, pushed: 0 }
    const detail = await mutate(orca, repoPath(input), () => {
      synced = syncRepo(repoPath(input))
    })
    return { ...detail, synced }
  })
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
      const only = pathsOf(input)
      const fresh = prop(input, 'fresh') === true
      const paths = knownRepos(workspace.path).filter((path) => !only || only.includes(path))
      return await readActions(paths.map((path) => ({ path, view: views[path] })), fresh, AbortSignal.any([signal, run.signal]))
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

  orca.panels.handle('scm.issues', async (input, { panel, signal }) => {
    issuesRuns.get(panel.id)?.abort()
    const run = new AbortController()
    issuesRuns.set(panel.id, run)
    try {
      const workspace = await requireLocalWorkspace(orca)
      const pages = issuePagesOf(input)
      const only = pathsOf(input)
      const fresh = prop(input, 'fresh') === true
      const paths = knownRepos(workspace.path).filter((path) => !only || only.includes(path))
      return await readIssues(paths.map((path) => ({ path, pages: pages[path] })), fresh, AbortSignal.any([signal, run.signal]))
    } finally {
      if (issuesRuns.get(panel.id) === run) issuesRuns.delete(panel.id)
    }
  })
  orca.panels.handle('scm.issueOpen', async (input) => {
    const workspace = await requireLocalWorkspace(orca)
    const path = repoPath(input)
    const number = issueNumberOf(input)
    return withRepo(workspace, path, async () => {
      const slug = await repoSlug(path)
      if (!slug) throw fail('action_failed', 'No GitHub remote for this repository.')
      const url = `https://github.com/${slug}/issues/${number}`
      return { opened: await openBrowserTab(workspace.path, url), url }
    })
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

async function snapshot(orca: OrcaWorkerApi, fresh = false): Promise<ScmSnapshot> {
  const place = await locateWorkspace(orca)
  if (place.unsupported || !place.workspacePath) return { ...place, scanNote: null, repos: [] }
  const scan = knownScan(place.workspacePath, fresh)
  return {
    ...place,
    scanNote: scan.truncated ? 'Some repositories were skipped because the workspace scan hit its limit.' : null,
    repos: await summarizeRepos(place.workspacePath, scan.repos, (path, work) => lock(resolve(path), work))
  }
}



// `refs = false` for index / commit work: it never touches the refs a fetch writes, so it does not wait for one
// while holding the lock (the poll's `git status` needs that lock too).
async function mutate(orca: OrcaWorkerApi, path: string, work: () => void, refs = true): Promise<ScmRepoDetail> {
  const workspace = await requireLocalWorkspace(orca)
  const detail = await withRepo(workspace, path, async () => {
    // Inside the lock: a background fetch queued before us is awaited here, one queued after us waits for the lock.
    if (refs) await fetchSettled(path)
    work()
    const detail = await viewRepo(path)
    orca.panels.post('scm.changed', { workspaceId: workspace.id })
    return detail
  })
  await refreshStatusBar(orca)
  return detail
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
  const files = prop(input, 'files')
  if (!Array.isArray(files) || files.length === 0 || files.some((file) => typeof file !== 'string' || !file)) {
    throw fail('invalid_params', 'Missing file path.')
  }
  return files
}

function groupList(input: unknown): FileGroup[] | null {
  const groups = prop(input, 'groups')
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

type OrcaCliResult = { ok?: boolean; result?: { opened?: boolean } }

function runOrcaCli(args: string[]): Promise<OrcaCliResult | null> {
  let command: ReturnType<typeof commandLine>
  try {
    command = commandLine(orcaCli(), args)
  } catch {
    return Promise.resolve(null)
  }
  return new Promise((resolveCli) => {
    const options = { encoding: 'utf8' as const, timeout: 15_000, windowsVerbatimArguments: command.windowsVerbatimArguments }
    execFile(command.file, command.args, options, (error, stdout) => {
      if (error) return resolveCli(null)
      try {
        resolveCli(JSON.parse(stdout) as OrcaCliResult)
      } catch {
        resolveCli(null)
      }
    })
  })
}

function openNativeDiff(workspacePath: string, absFile: string, staged: boolean): Promise<boolean> {
  const args = ['file', 'diff', absFile, '--worktree', 'path:' + workspacePath, '--focus', '--json']
  if (staged) args.splice(3, 0, '--staged')
  return runOrcaCli(args).then((parsed) => parsed?.ok === true && parsed.result?.opened === true)
}

async function openBrowserTab(workspacePath: string, url: string): Promise<boolean> {
  const parsed = await runOrcaCli(['browser', 'tab', 'create', '--url', url, '--worktree', 'path:' + workspacePath, '--focus', '--json'])
  return parsed?.ok === true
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
  const files = prop(input, 'files')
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
  const refs = prop(input, 'refs')
  if (refs === undefined) return undefined
  if (!Array.isArray(refs) || !refs.length || refs.length > 500 || !refs.every((ref) => typeof ref === 'string' && ref)) {
    throw fail('invalid_params', 'Invalid ref list.')
  }
  return refs
}

function skipOf(input: unknown): number {
  const skip = prop(input, 'skip')
  if (skip === undefined) return 0
  if (typeof skip !== 'number' || !Number.isInteger(skip) || skip < 0) throw fail('invalid_params', 'Invalid commit offset.')
  return skip
}

function rangeOf(input: unknown): ScmCommitRange | undefined {
  const range = prop(input, 'range')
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
  const views = prop(input, 'views')
  if (!views || typeof views !== 'object') return {}
  return Object.fromEntries(Object.entries(views).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''))
}

function pathsOf(input: unknown): string[] | null {
  const paths = prop(input, 'paths')
  if (paths === undefined) return null
  if (!Array.isArray(paths) || paths.some((item) => typeof item !== 'string')) throw fail('invalid_params', 'Invalid repository list.')
  return paths as string[]
}

function runIdOf(input: unknown): number {
  const runId = prop(input, 'runId')
  if (typeof runId !== 'number' || !Number.isSafeInteger(runId) || runId <= 0) throw fail('invalid_params', 'Invalid workflow run.')
  return runId
}

function actionOpOf(input: unknown): ActionOp {
  const op = field(input, 'op')
  if (op === 'rerunFailed' || op === 'rerun' || op === 'cancel') return op
  throw fail('invalid_params', 'Unknown Actions operation.')
}

function issueNumberOf(input: unknown): number {
  const number = prop(input, 'number')
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0) throw fail('invalid_params', 'Invalid issue number.')
  return number
}

function issuePagesOf(input: unknown): Record<string, { open: number; closed: number }> {
  const pages = prop(input, 'pages')
  if (pages === undefined) return {}
  if (!pages || typeof pages !== 'object' || Array.isArray(pages)) throw fail('invalid_params', 'Invalid issue page.')
  const out: Record<string, { open: number; closed: number }> = {}
  for (const [path, value] of Object.entries(pages)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail('invalid_params', 'Invalid issue page.')
    const counts = value as { open?: unknown; closed?: unknown }
    out[path] = { open: issuePageCount(counts.open), closed: issuePageCount(counts.closed) }
  }
  return out
}

function issuePageCount(value: unknown): number {
  if (value === undefined) return 1
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1000) throw fail('invalid_params', 'Invalid issue page.')
  return value
}

function checkoutKind(input: unknown): 'local' | 'remote' | 'tag' {
  const kind = field(input, 'kind') ?? 'local'
  if (kind === 'local' || kind === 'remote' || kind === 'tag') return kind
  throw fail('invalid_params', 'Cannot check out this ref.')
}

function prop(input: unknown, key: string): unknown {
  return input && typeof input === 'object' ? (input as Record<string, unknown>)[key] : undefined
}

function field(input: unknown, key: string): string | undefined {
  const value = prop(input, key)
  return typeof value === 'string' ? value : undefined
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

