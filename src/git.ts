// Local git only. Callers pass absolute repo paths that the worker has already
// checked against the current workspace scan.
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { GitOp, ScmBranch, ScmCommit, ScmCommitInfo, ScmCommitPage, ScmCommitRange, ScmFile, ScmOperation, ScmRef, ScmRepoDetail, ScmRepoSummary, ScmStash } from './protocol'

const GIT_TIMEOUT_MS = 30_000
const PULL_TIMEOUT_MS = 110_000
const SYNC_STEP_TIMEOUT_MS = 35_000
const GIT_MAX_BUFFER = 64 * 1024 * 1024
const SUMMARY_CONCURRENCY = 8
const GIT_CONCURRENCY = 8
const SCAN_MAX_DEPTH = 3
const SCAN_MAX_REPOS = 64
// shortcut: generated folders are skipped unless that folder is itself a repo
const SCAN_SKIP = new Set(['.git', 'node_modules', 'dist', 'build', 'target', 'out', '.next', '.turbo', 'coverage', '.cache', '.output', '.nuxt'])
export const FILES_LIMIT = 2000
const REF_FORMAT = [
  'for-each-ref',
  '--format=%(refname)%09%(HEAD)%09%(upstream:short)%09%(upstream:track)%09%(committerdate:unix)%09%(push:remotename)%09%(push:remoteref)',
  'refs/heads',
  'refs/remotes',
  'refs/tags'
]
const STASH_ARGS = ['stash', 'list', '--format=%gd%x09%ct%x09%s']

export class GitError extends Error {
  readonly code = 'action_failed'
  constructor(message: string) {
    super(message)
    this.name = 'GitError'
  }
}

export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  // relative() returns an absolute path when the two sit on different Windows drives.
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

export function safeRepoFile(repo: string, file: string): string {
  if (typeof file !== 'string' || !file || file.includes('\0')) throw new GitError('Invalid file path.')
  const abs = resolve(repo, file)
  if (abs === resolve(repo) || !isInside(repo, abs)) throw new GitError('File is outside the repository.')
  const parent = dirname(abs)
  if (existsSync(parent)) {
    const realRepo = realpathSync(resolve(repo))
    const realParent = realpathSync(parent)
    if (realParent !== realRepo && !isInside(realRepo, realParent)) throw new GitError('File is outside the repository.')
  }
  return file
}

const REVISION_DIR = 'orca-multi-repo-git'
export const REVISION_TTL_MS = 24 * 60 * 60 * 1000

/**
 * Writes `file` as of commit or stash `hash` under `<git dir>/orca-multi-repo-git/<sha>/` and returns its absolute path,
 * so Orca's editor can open a version that is not in the working tree. A file the commit deleted comes from its parent.
 */
export function writeRevisionFile(repo: string, hash: string, file: string): string {
  safeHashOrStash(hash)
  safeRepoFile(repo, file)
  const sha = git(repo, ['rev-parse', '--verify', `${hash}^{commit}`]).trim()
  const specs = [`${sha}:${file}`, `${sha}^:${file}`, ...(hash.startsWith('stash@') ? [`${sha}^3:${file}`] : [])]
  let content: Buffer | null = null
  for (const spec of specs) {
    const shown = spawnSync(gitBin(), gitArgs(repo, ['show', spec]), { ...spawnOptions(GIT_TIMEOUT_MS, repo), encoding: 'buffer' })
    if (shown.status === 0) {
      content = shown.stdout
      break
    }
  }
  if (!content) throw new GitError(`${file} is not in that commit.`)
  const root = join(git(repo, ['rev-parse', '--absolute-git-dir']).trim(), REVISION_DIR)
  // shortcut: copies are pruned a day after they were written, not when their editor tab closes (Orca has no such event)
  if (existsSync(root)) {
    for (const entry of readdirSync(root)) {
      if (Date.now() - statSync(join(root, entry)).mtimeMs > REVISION_TTL_MS) rmSync(join(root, entry), { recursive: true, force: true })
    }
  }
  const target = join(root, sha, file)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
  return target
}

export function workspaceRelative(workspace: string, repo: string, file: string): string {
  const abs = resolve(repo, safeRepoFile(repo, file))
  let real = ''
  try {
    real = realpathSync(abs)
  } catch {
    // Missing files still open by their repo-relative path; safeRepoFile already checked their parent.
  }
  if (!isInside(workspace, abs) || (real && !isInside(realpathSync(resolve(workspace)), real))) {
    throw new GitError('File is outside the workspace.')
  }
  const rel = relative(resolve(workspace), abs)
  if (!rel || rel.startsWith('..')) throw new GitError('File is outside the workspace.')
  return rel.split(sep).join('/')
}

export function findRepos(root: string, options: { maxDepth?: number; maxRepos?: number } = {}): string[] {
  return scanRepos(root, options).repos
}

export function readDirEntries(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return null
  }
}

export function scanRepos(
  root: string,
  options: { maxDepth?: number; maxRepos?: number } = {}
): { repos: string[]; truncated: boolean } {
  const maxDepth = options.maxDepth ?? SCAN_MAX_DEPTH
  const maxRepos = options.maxRepos ?? SCAN_MAX_REPOS
  const found: string[] = []
  let truncated = false
  let probes = 0
  const walk = (dir: string, depth: number) => {
    if (found.length >= maxRepos) {
      if (hasRepo(dir, 0)) truncated = true
      return
    }
    const entries = readDirEntries(dir)
    if (!entries) return
    if (entries.some((entry) => entry.name === '.git')) found.push(dir)
    const children = entries.filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !skipScanDir(dir, entry.name))
    if (depth >= maxDepth) {
      if (children.some((entry) => hasRepo(join(dir, entry.name), 0))) truncated = true
      return
    }
    for (let i = 0; i < children.length; i++) {
      if (found.length >= maxRepos) {
        if (children.slice(i).some((entry) => hasRepo(join(dir, entry.name), 0))) truncated = true
        return
      }
      walk(join(dir, children[i]!.name), depth + 1)
    }
  }
  const hasRepo = (dir: string, depth: number): boolean => {
    if (depth > 16 || probes > 4000) {
      truncated = true
      return false
    }
    probes++
    const entries = readDirEntries(dir)
    if (!entries) return false
    if (entries.some((entry) => entry.name === '.git')) return true
    return entries.some(
      (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !skipScanDir(dir, entry.name) && hasRepo(join(dir, entry.name), depth + 1)
    )
  }
  walk(resolve(root), 0)
  return { repos: found, truncated }
}

function skipScanDir(parent: string, name: string): boolean {
  if (name === '.git' || name === 'node_modules') return true
  return SCAN_SKIP.has(name) && !existsSync(join(parent, name, '.git'))
}

export async function summarizeRepos(
  workspacePath: string,
  repoPaths: string[],
  guard?: <T>(path: string, work: () => Promise<T>) => Promise<T>
): Promise<ScmRepoSummary[]> {
  return mapLimit(repoPaths, SUMMARY_CONCURRENCY, async (path) => {
    const parent = repoPaths
      .filter((other) => other !== path && isInside(other, path))
      .sort((a, b) => b.length - a.length)[0]
    const base = {
      path,
      name: basename(path),
      rel: relative(workspacePath, path) || '.',
      parentRel: parent ? relative(workspacePath, parent) || '.' : null
    }
    const work = async (): Promise<ScmRepoSummary> => {
      try {
        const status = parseStatus(await gitAsync(path, STATUS_ARGS), path)
        return {
          ...base,
          branch: status.branch,
          upstream: status.upstream,
          ahead: status.ahead,
          behind: status.behind,
          dirty: status.files.length,
          token: status.token,
          refsToken: readRefsToken(path)
        }
      } catch (error) {
        return {
          ...base,
          branch: '?',
          upstream: null,
          ahead: 0,
          behind: 0,
          dirty: 0,
          token: '',
          refsToken: '',
          error: errorMessage(error)
        }
      }
    }
    return guard ? guard(path, work) : work()
  })
}

export function readRepo(path: string): ScmRepoDetail {
  return assembleRepo(
    path,
    readStatus(path),
    parseRefs(git(path, REF_FORMAT)),
    parseStashes(gitAllowDiff(path, STASH_ARGS)),
    gitAllowDiff(path, ['remote', '-v'])
  )
}

export async function readRepoAsync(path: string): Promise<ScmRepoDetail> {
  const [raw, refsRaw, stashRaw, remoteRaw] = await Promise.all([
    gitAsync(path, STATUS_ARGS),
    gitAsync(path, REF_FORMAT),
    gitAllowDiffAsync(path, STASH_ARGS),
    gitAllowDiffAsync(path, ['remote', '-v'])
  ])
  return assembleRepo(path, parseStatus(raw, path), parseRefs(refsRaw), parseStashes(stashRaw), remoteRaw)
}

function assembleRepo(
  path: string,
  status: Status,
  refs: { branches: ScmBranch[]; remotes: ScmRef[]; tags: ScmRef[] },
  stashes: ScmStash[],
  remoteRaw: string
): ScmRepoDetail {
  return {
    path,
    token: status.token,
    refsToken: readRefsToken(path),
    operation: readOperation(path),
    files: status.files,
    remoteUrl: pickRemoteUrl(remoteRaw, status.upstream),
    ...refs,
    stashes
  }
}

export async function readRemoteUrl(path: string, upstream: string | null): Promise<string> {
  return pickRemoteUrl(await gitAllowDiffAsync(path, ['remote', '-v']), upstream)
}

/** The checked-out branch, or `view` (local, or remote like `origin/x`), as named on its remote, plus that remote's URL. */
export async function readBranchRemote(path: string, view?: string): Promise<{ branch: string; remoteUrl: string }> {
  if (view) safeRef(view)
  const name = view || (await gitAllowDiffAsync(path, ['symbolic-ref', '--short', '-q', 'HEAD'])).trim()
  if (!name) return { branch: '', remoteUrl: await readRemoteUrl(path, null) }
  const listed = await gitAllowDiffAsync(path, ['for-each-ref', '--format=%(refname)%09%(upstream:short)', 'refs/heads/' + name, 'refs/remotes/' + name])
  const rows = new Map(listed.split('\n').map((line) => [line.split('\t')[0], line.split('\t')[1] ?? ''] as const))
  const upstream = rows.get('refs/heads/' + name) ?? (rows.has('refs/remotes/' + name) ? name : '')
  const branch = upstream.includes('/') ? upstream.slice(upstream.indexOf('/') + 1) : name
  return { branch, remoteUrl: await readRemoteUrl(path, upstream || null) }
}

function pickRemoteUrl(listed: string, upstream: string | null): string {
  const fetch = new Map<string, string>()
  for (const line of listed.split('\n')) {
    const match = /^(\S+)\s+(\S+)\s+\(fetch\)$/.exec(line)
    if (match?.[1] && match[2]) fetch.set(match[1], match[2])
  }
  const prefer = upstream?.includes('/') ? upstream.slice(0, upstream.indexOf('/')) : ''
  const url = (prefer && fetch.get(prefer)) || fetch.get('origin') || fetch.values().next().value || ''
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/i, '$1')
}

export async function mapLimit<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const lane = async () => {
    while (next < items.length) {
      const index = next++
      out[index] = await work(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane))
  return out
}

export function readCommitDraft(repo: string): { branch: string; files: string; patch: string } {
  const status = readStatus(repo)
  if (status.files.length === 0) throw new GitError('Nothing to commit.')
  const staged = status.files.some((file) => file.group === 'staged')
  const files = staged
    ? git(repo, ['diff', '--cached', '--name-status'])
    : status.files.map((file) => `${file.label}\t${file.path}`).join('\n')
  const patch = staged
    ? git(repo, ['diff', '--cached'])
    : [gitAllowDiff(repo, ['diff']), untrackedPatch(repo, status.files)].filter(Boolean).join('\n')
  return { branch: status.branch, files, patch }
}

export function stageFile(repo: string, file: string): void {
  const path = safeRepoFile(repo, file)
  refuseNestedRepo(repo, path)
  git(repo, ['add', '--', path])
}

export function unstageFile(repo: string, file: string): void {
  const path = safeRepoFile(repo, file)
  if (hasHead(repo)) git(repo, ['restore', '--staged', '--', path])
  else git(repo, ['rm', '--cached', '--', path])
}

export function stageFiles(repo: string, files: string[]): void {
  const paths = files.map((file) => safeRepoFile(repo, file)).filter((file) => !isNestedRepoPath(repo, file))
  if (paths.length === 0) throw new GitError('Nothing to stage.')
  for (let i = 0; i < paths.length; i += 200) git(repo, ['add', '--', ...paths.slice(i, i + 200)])
}

export function stageGroups(repo: string, groups: ScmFile['group'][]): void {
  const want = new Set(groups)
  stageFiles(
    repo,
    readStatus(repo).files.filter((file) => want.has(file.group)).map((file) => file.path)
  )
}

export function discardFile(repo: string, file: string, group: ScmFile['group']): void {
  const path = safeRepoFile(repo, file)
  refuseNestedRepo(repo, path)
  if (group === 'untracked') {
    removeUntracked(repo, path)
    return
  }
  if (group === 'staged' || group === 'conflict') {
    if (hasHead(repo)) git(repo, ['restore', '--source=HEAD', '--staged', '--worktree', '--', path])
    else git(repo, ['rm', '-f', '--', path])
    return
  }
  git(repo, ['restore', '--worktree', '--', path])
}

export function discardFiles(repo: string, files: { path: string; group: ScmFile['group'] }[]): void {
  const kept = files.filter((file) => !isNestedRepoPath(repo, file.path))
  if (kept.length === 0) throw new GitError('Nothing to discard.')
  for (const file of kept) discardFile(repo, file.path, file.group)
}

export function discardGroups(repo: string, groups: ScmFile['group'][]): void {
  const want = new Set(groups)
  discardFiles(
    repo,
    readStatus(repo).files.filter((file) => want.has(file.group)).map((file) => ({ path: file.path, group: file.group }))
  )
}

function removeUntracked(repo: string, file: string): void {
  const abs = resolve(repo, file)
  if (!isInside(repo, abs)) throw new GitError('File is outside the repository.')
  try {
    const stat = lstatSync(abs)
    if (stat.isSymbolicLink() || stat.isFile()) unlinkSync(abs)
    else rmSync(abs, { recursive: true, force: true })
  } catch (error) {
    throw new GitError(error instanceof Error ? error.message : String(error))
  }
}

export function commitRepo(repo: string, message: string): void {
  const text = message.trim()
  if (!text) throw new GitError('Commit message is empty.')
  const status = readStatus(repo)
  if (status.files.some((file) => file.group === 'conflict')) throw new GitError('Resolve conflicts before committing.')
  if (!status.files.some((file) => file.group === 'staged')) {
    const paths = [...new Set(status.files.map((file) => file.path))]
      .filter((file) => !isNestedRepoPath(repo, file))
      .map((file) => safeRepoFile(repo, file))
    if (paths.length === 0) throw new GitError('Nothing to commit.')
    git(repo, ['add', '--', ...paths])
  }
  git(repo, ['commit', '-m', text])
}

export function pullRepo(repo: string): void {
  git(repo, ['pull', '--ff-only'], PULL_TIMEOUT_MS)
}

/** Fetches the default remote, or only the remote of `ref` (a remote-tracking ref like `upstream/main`). */
export function fetchRepo(repo: string, ref?: string): void {
  git(repo, ['fetch', '--prune', ...(ref ? [splitRemoteRef(repo, ref)[0]] : [])], PULL_TIMEOUT_MS)
}

export function pushRepo(repo: string, branch?: string): void {
  const status = readStatus(repo)
  const target = branch || status.branch
  if (!branch && (status.upstream || status.branch === 'HEAD')) {
    git(repo, ['push'], PULL_TIMEOUT_MS)
    return
  }
  safeRef(target)
  if (target === status.branch && status.upstream) {
    git(repo, ['push'], PULL_TIMEOUT_MS)
    return
  }
  const remote = pushRemoteFor(repo, target)
  if (target === status.branch) git(repo, ['push', '-u', remote, target], PULL_TIMEOUT_MS)
  else git(repo, ['push', remote, target], PULL_TIMEOUT_MS)
}

function pushRemoteFor(repo: string, branch: string): string {
  const atom = gitAllowDiff(repo, ['for-each-ref', `refs/heads/${branch}`, '--format=%(push:remotename)']).trim()
  if (atom) return atom
  const configured =
    gitAllowDiff(repo, ['config', '--get', `branch.${branch}.pushRemote`]).trim() ||
    gitAllowDiff(repo, ['config', '--get', 'remote.pushDefault']).trim()
  return configured || remoteName(repo)
}

export function syncRepo(repo: string): void {
  if (readOperation(repo)) throw new GitError('Finish the current git operation before syncing.')
  const start = readStatus(repo)
  if (start.files.some((file) => file.group === 'conflict')) throw new GitError('Resolve conflicts before syncing.')
  if (start.branch === 'HEAD') throw new GitError('Cannot sync a detached HEAD.')
  if (!start.upstream) throw new GitError('Branch has no upstream.')
  git(repo, ['fetch'], SYNC_STEP_TIMEOUT_MS)
  const status = readStatus(repo)
  if (!status.upstream) throw new GitError('Branch has no upstream.')
  if (status.behind) {
    safeRef(status.upstream)
    if (status.ahead) {
      try {
        git(repo, ['merge', '--no-edit', status.upstream], SYNC_STEP_TIMEOUT_MS)
      } catch (error) {
        if (syncBlocked(repo)) throw new GitError('Resolve conflicts before syncing.')
        throw error
      }
    } else {
      git(repo, ['merge', '--ff-only', status.upstream], SYNC_STEP_TIMEOUT_MS)
    }
  }
  if (syncBlocked(repo)) throw new GitError('Resolve conflicts before syncing.')
  if (readStatus(repo).ahead) git(repo, ['push'], SYNC_STEP_TIMEOUT_MS)
}

function syncBlocked(repo: string): boolean {
  return Boolean(readOperation(repo) || readStatus(repo).files.some((file) => file.group === 'conflict'))
}

export const GIT_OPS: readonly GitOp[] = [
  'pullBranch',
  'setUpstream',
  'merge',
  'rebase',
  'reset',
  'renameBranch',
  'deleteBranch',
  'forceDeleteBranch',
  'createBranch',
  'createTag',
  'deleteTag',
  'deleteRemoteBranch',
  'stash',
  'stashApply',
  'stashPop',
  'stashDrop',
  'stashFile',
  'ignoreFile',
  'forcePush',
  'revert',
  'abortMerge',
  'continueMerge',
  'continueRebase',
  'abortRebase',
  'continueCherryPick',
  'abortCherryPick',
  'continueRevert',
  'abortRevert',
  'continueAm',
  'abortAm'
]

export function runOp(repo: string, op: GitOp, ref = '', name = ''): void {
  if (op === 'stash') {
    git(repo, ['stash', 'push', '--include-untracked', ...(name.trim() ? ['-m', name.trim()] : [])])
    return
  }
  if (op === 'stashFile') {
    git(repo, ['stash', 'push', '--include-untracked', ...(name.trim() ? ['-m', name.trim()] : []), '--', safeRepoFile(repo, ref)])
    return
  }
  if (op === 'ignoreFile') return ignoreFile(repo, safeRepoFile(repo, ref))
  if (op === 'forcePush') {
    git(repo, ['push', '--force-with-lease'], PULL_TIMEOUT_MS)
    return
  }
  if (op === 'abortMerge') return void git(repo, ['merge', '--abort'])
  if (op === 'continueMerge') return void git(repo, ['-c', 'core.editor=true', 'merge', '--continue'])
  if (op === 'abortRebase') return void git(repo, ['rebase', '--abort'])
  if (op === 'continueRebase') return void git(repo, ['-c', 'core.editor=true', 'rebase', '--continue'])
  if (op === 'abortCherryPick') return void git(repo, ['cherry-pick', '--abort'])
  if (op === 'continueCherryPick') return void git(repo, ['-c', 'core.editor=true', 'cherry-pick', '--continue'])
  if (op === 'abortRevert') return void git(repo, ['revert', '--abort'])
  if (op === 'continueRevert') return void git(repo, ['-c', 'core.editor=true', 'revert', '--continue'])
  if (op === 'abortAm') return void git(repo, ['am', '--abort'])
  if (op === 'continueAm') return void git(repo, ['-c', 'core.editor=true', 'am', '--continue'])
  safeRef(ref)
  if (op === 'stashApply' || op === 'stashPop' || op === 'stashDrop') {
    if (!/^stash@\{\d+\}$/.test(ref)) throw new GitError('Invalid stash.')
    git(repo, ['stash', op === 'stashApply' ? 'apply' : op === 'stashPop' ? 'pop' : 'drop', ref])
    return
  }
  if (op === 'pullBranch') return pullBranch(repo, ref)
  if (op === 'merge') return void git(repo, ['merge', '--no-edit', ref])
  if (op === 'revert') return void git(repo, ['revert', '--no-edit', ref])
  if (op === 'rebase') return void git(repo, ['rebase', ref])
  if (op === 'reset') return void git(repo, ['reset', '--mixed', ref])
  if (op === 'deleteBranch') return void git(repo, ['branch', '-d', ref])
  if (op === 'forceDeleteBranch') return void git(repo, ['branch', '-D', ref])
  if (op === 'deleteTag') return void git(repo, ['tag', '-d', ref])
  if (op === 'deleteRemoteBranch') {
    const [remote, branch] = splitRemoteRef(repo, ref)
    git(repo, ['push', remote, '--delete', branch], PULL_TIMEOUT_MS)
    return
  }
  safeRef(name)
  if (op === 'setUpstream') git(repo, ['branch', `--set-upstream-to=${name}`, ref])
  else if (op === 'renameBranch') git(repo, ['branch', '-m', ref, name])
  else if (op === 'createBranch') git(repo, ['switch', '-c', name, ref])
  else git(repo, ['tag', name, ref])
}

export const BATCH_OPS: readonly GitOp[] = ['pullBranch', 'deleteBranch', 'forceDeleteBranch', 'deleteTag', 'deleteRemoteBranch', 'stashDrop']

export function runOps(repo: string, op: GitOp, refs: string[]): void {
  if (!BATCH_OPS.includes(op)) throw new GitError('This operation cannot run on several refs.')
  // Dropping stash@{0} renumbers the rest, so drop the highest index first.
  const index = (ref: string) => Number(ref.match(/^stash@\{(\d+)\}$/)?.[1] ?? 0)
  const ordered = op === 'stashDrop' ? [...refs].sort((a, b) => index(b) - index(a)) : refs
  const errors: string[] = []
  for (const ref of ordered) {
    try {
      runOp(repo, op, ref)
    } catch (error) {
      errors.push(`${ref}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (errors.length) throw new GitError(errors.join('\n'))
}

function pullBranch(repo: string, branch: string): void {
  if (branch === readStatus(repo).branch) {
    git(repo, ['pull', '--ff-only'], PULL_TIMEOUT_MS)
    return
  }
  const raw = gitAllowDiff(repo, ['for-each-ref', 'refs/heads/' + branch, '--format=%(upstream:remotename)%09%(upstream:remoteref)']).trim()
  const [remote, remoteRef] = raw.split('\t')
  if (!remote || !remoteRef) throw new GitError('Branch has no upstream.')
  git(repo, ['fetch', remote, `${remoteRef}:refs/heads/${branch}`], PULL_TIMEOUT_MS)
}

export function checkoutBranch(repo: string, branch: string): void {
  checkoutRef(repo, branch, 'local')
}

export function checkoutRef(repo: string, ref: string, kind: 'local' | 'remote' | 'tag'): void {
  safeRef(ref)
  if (kind === 'tag') {
    git(repo, ['switch', '--detach', ref])
    return
  }
  if (kind === 'remote') {
    const local = ref.includes('/') ? ref.slice(ref.indexOf('/') + 1) : ref
    if (!hasLocalBranch(repo, local)) return void git(repo, ['switch', '--track', ref])
    git(repo, ['switch', local])
    // Catch the local branch up with the clicked remote branch; a diverged branch stays as it is.
    gitOk(repo, ['merge', '--ff-only', ref])
    return
  }
  git(repo, ['switch', ref])
}

export const COMMIT_PAGE = 10

export function readCommits(repo: string, ref: string, skip = 0, range?: ScmCommitRange): ScmCommitPage {
  safeRef(ref)
  if (!range && /^stash@\{\d+\}$/.test(ref)) {
    const stash = readStashes(repo).find((item) => item.name === ref)
    return { commits: stash ? [{ hash: stash.name, subject: stash.subject, committedAt: stash.committedAt }] : [], more: false }
  }
  const rev = range === 'incoming' ? `${ref}..${ref}@{upstream}` : range === 'outgoing' ? `${ref}@{upstream}..${ref}` : ref
  const raw = gitAllowDiff(repo, ['log', '-n', String(COMMIT_PAGE + 1), '--skip', String(skip), '--format=%H%x09%ct%x09%s', rev])
  const commits = parseLog(raw)
  return { commits: commits.slice(0, COMMIT_PAGE), more: commits.length > COMMIT_PAGE }
}

function parseLog(raw: string): ScmCommit[] {
  if (!raw.trim()) return []
  return raw
    .trim()
    .split('\n')
    .map((line) => {
      const [hash, date, ...subject] = line.split('\t')
      return {
        hash: hash ?? '',
        subject: subject.join('\t'),
        committedAt: date ? Number(date) * 1000 : null
      }
    })
    .filter((commit) => commit.hash)
}

function ignoreFile(repo: string, file: string): void {
  // Anchored to the repo root; glob characters and a trailing space are escaped so only this path matches.
  const line = '/' + file.replace(/[\\*?[]/g, '\\$&').replace(/ $/, '\\ ')
  const target = join(repo, '.gitignore')
  const old = existsSync(target) ? readFileSync(target, 'utf8') : ''
  if (old.split(/\r?\n/).includes(line)) return
  appendFileSync(target, (old && !old.endsWith('\n') ? '\n' : '') + line + '\n')
}

export function readFilePatch(repo: string, file: string, group: ScmFile['group']): string {
  const path = safeRepoFile(repo, file)
  if (group === 'untracked') return untrackedPatch(repo, [{ path, group }])
  return git(repo, group === 'staged' ? ['diff', '--cached', '--', path] : ['diff', '--', path])
}

export function readPatch(repo: string, hash: string): string {
  safeHashOrStash(hash)
  return hash.startsWith('stash@{')
    ? git(repo, ['stash', 'show', '-p', '--include-untracked', hash])
    : git(repo, ['format-patch', '-1', '--stdout', hash])
}

export function readCommitInfo(repo: string, hash: string): ScmCommitInfo {
  safeHashOrStash(hash)
  const raw = git(repo, ['show', '--diff-merges=first-parent', '--numstat', '--summary', '-M', '--format=%H%x00%an%x00%ae%x00%ct%x00%D%x00%B%x00', hash])
  const [full = hash, author = '', email = '', date = '', refs = '', message = '', rest = ''] = raw.split('\0')
  const info: ScmCommitInfo = {
    hash: full,
    author,
    email,
    committedAt: date ? Number(date) * 1000 : null,
    refs: refs.split(', ').map((ref) => ref.replace(/^HEAD -> /, '')).filter((ref) => ref && ref !== 'HEAD'),
    message: message.trim(),
    added: 0,
    modified: 0,
    deleted: 0,
    insertions: 0,
    deletions: 0
  }
  let files = 0
  for (const line of rest.split('\n')) {
    const num = line.match(/^(\d+|-)\t(\d+|-)\t/)
    if (num) {
      files++
      info.insertions += Number(num[1]) || 0
      info.deletions += Number(num[2]) || 0
    } else if (line.startsWith(' create mode ')) info.added++
    else if (line.startsWith(' delete mode ')) info.deleted++
  }
  info.modified = files - info.added - info.deleted
  return info
}

export function readCommitFiles(repo: string, hash: string): ScmFile[] {
  safeHashOrStash(hash)
  const raw = hash.startsWith('stash@{')
    ? git(repo, ['stash', 'show', '-z', '--name-status', '--include-untracked', hash])
    : git(repo, ['diff-tree', '-z', '-M', '--no-commit-id', '--name-status', '-r', '--root', '--diff-merges=first-parent', hash])
  const fields = raw.split('\0')
  const files: ScmFile[] = []
  // -z: `<status>\0<path>\0`, renames and copies add the new path; names are raw bytes, never quoted.
  for (let i = 0; i < fields.length - 1; ) {
    const label = String(fields[i++]).slice(0, 1)
    if (label === 'R' || label === 'C') i++
    files.push({ path: String(fields[i++]), group: 'changes', label })
  }
  return files
}

type Status = { branch: string; upstream: string | null; ahead: number; behind: number; files: ScmFile[]; token: string }

const STATUS_ARGS = ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']

function readStatus(repo: string): Status {
  return parseStatus(git(repo, STATUS_ARGS), repo)
}

function parseStatus(raw: string, repo = ''): Status {
  const parsed = parsePorcelainV2(raw)
  if (repo) parsed.files = parsed.files.filter((file) => file.group !== 'untracked' || !isNestedRepoPath(repo, file.path))
  return { ...parsed, token: repo ? readStatusToken(repo, raw, parsed.files) : '' }
}

function isNestedRepoPath(repo: string, file: string): boolean {
  const abs = resolve(repo, file.replace(/\/+$/, ''))
  return abs !== resolve(repo) && isInside(repo, abs) && existsSync(join(abs, '.git'))
}

function refuseNestedRepo(repo: string, file: string): void {
  if (isNestedRepoPath(repo, file)) throw new GitError('Cannot change a nested repository from the parent repo.')
}

function parseRefs(raw: string): { branches: ScmBranch[]; remotes: ScmRef[]; tags: ScmRef[] } {
  const refs = { branches: [] as ScmBranch[], remotes: [] as ScmRef[], tags: [] as ScmRef[] }
  for (const line of raw.split('\n')) {
    const [ref = '', head, upstream, track, date, pushRemote, pushRef] = line.split('\t')
    const committedAt = date ? Number(date) * 1000 : null
    if (ref.startsWith('refs/heads/')) {
      refs.branches.push({
        name: ref.slice(11),
        current: head === '*',
        upstream: upstream || null,
        ...parseTrack(track ?? ''),
        gone: track === '[gone]',
        committedAt,
        pushRemote: pushRemote || null,
        pushRef: pushRef || null
      })
    } else if (ref.startsWith('refs/remotes/') && !ref.endsWith('/HEAD')) {
      refs.remotes.push({ name: ref.slice(13), committedAt })
    } else if (ref.startsWith('refs/tags/')) {
      refs.tags.push({ name: ref.slice(10), committedAt })
    }
  }
  refs.branches.sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name))
  return refs
}

function readOperation(repo: string): ScmOperation | null {
  const dir = gitDir(repo)
  const has = (...parts: string[]) => existsSync(join(dir, ...parts))
  if (has('rebase-merge')) return 'rebase'
  if (has('rebase-apply')) return has('rebase-apply', 'applying') ? 'am' : 'rebase'
  if (has('MERGE_HEAD')) return 'merge'
  if (has('CHERRY_PICK_HEAD')) return 'cherry-pick'
  if (has('REVERT_HEAD')) return 'revert'
  return null
}

function gitDir(repo: string): string {
  const dotGit = join(repo, '.git')
  try {
    const stat = lstatSync(dotGit)
    if (stat.isDirectory()) return dotGit
    if (stat.isFile()) {
      const match = readFileSync(dotGit, 'utf8').match(/^gitdir:\s*(.+)$/m)
      if (match?.[1]) return resolve(repo, match[1].trim())
    }
  } catch {
    // fall through to the conventional path
  }
  return dotGit
}

function gitMetaDirs(repo: string): string[] {
  const dir = gitDir(repo)
  const dirs = [dir]
  try {
    const common = readFileSync(join(dir, 'commondir'), 'utf8').trim()
    if (common) {
      const resolved = resolve(dir, common)
      if (resolved !== dir) dirs.push(resolved)
    }
  } catch {
    // regular repositories have no commondir file
  }
  return dirs
}

function statKey(dir: string, name: string): string {
  try {
    const stat = lstatSync(join(dir, name))
    return `${stat.ino}:${stat.size}:${stat.mtimeMs}`
  } catch {
    return '-'
  }
}

function readStatusToken(repo: string, raw: string, files: ScmFile[]): string {
  const hash = createHash('sha256')
  hash.update(repo)
  hash.update('\0')
  hash.update(raw)
  for (const file of files) hash.update(`\0${file.group}:${file.path}`)
  return hash.digest('hex').slice(0, 24)
}

function readRefsToken(repo: string): string {
  const hash = createHash('sha256')
  for (const dir of gitMetaDirs(repo)) {
    for (const name of ['HEAD', 'packed-refs', 'logs/HEAD', 'FETCH_HEAD', 'ORIG_HEAD', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']) {
      hash.update(`|${name}:${statKey(dir, name)}`)
    }
    hashRefTree(join(dir, 'refs'), hash)
  }
  return hash.digest('hex').slice(0, 24)
}

function hashRefTree(dir: string, hash: ReturnType<typeof createHash>): void {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
    const stat = lstatSync(dir)
    hash.update(`|${stat.ino}:${stat.mtimeMs}`)
  } catch {
    hash.update('|-')
    return
  }
  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    hash.update(`|${entry.name}:${statKey(dir, entry.name)}`)
    if (entry.isDirectory() && !entry.isSymbolicLink()) hashRefTree(join(dir, entry.name), hash)
  }
}

function readStashes(repo: string): ScmStash[] {
  return parseStashes(gitAllowDiff(repo, STASH_ARGS))
}

function parseStashes(raw: string): ScmStash[] {
  if (!raw.trim()) return []
  return raw
    .trim()
    .split('\n')
    .map((line) => {
      const [name, date, ...subject] = line.split('\t')
      return {
        name: name ?? '',
        subject: subject.join('\t'),
        committedAt: date ? Number(date) * 1000 : null
      }
    })
    .filter((item) => item.name)
}

function hasLocalBranch(repo: string, name: string): boolean {
  return gitOk(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${name}`])
}

/** `upstream/feature/x` → `['upstream', 'feature/x']`, matched against the configured remotes (names may contain `/`). */
function splitRemoteRef(repo: string, ref: string): [string, string] {
  safeRef(ref)
  const remote = gitAllowDiff(repo, ['remote'])
    .split('\n')
    .filter((name) => name && ref.startsWith(name + '/'))
    .sort((a, b) => b.length - a.length)[0]
  if (!remote) throw new GitError('Unknown remote.')
  return [remote, ref.slice(remote.length + 1)]
}

function remoteName(repo: string): string {
  const raw = gitAllowDiff(repo, ['remote']).trim().split('\n').filter(Boolean)
  return raw[0] ?? 'origin'
}

function safeRef(ref: string): void {
  if (
    !ref ||
    ref.includes('\0') ||
    ref.startsWith('-') ||
    ref.startsWith('/') ||
    ref.endsWith('/') ||
    ref.endsWith('.') ||
    ref.includes('..') ||
    ref.includes('//') ||
    /\s/.test(ref) ||
    /[~^:?*[\\\x00-\x1f\x7f]/.test(ref) ||
    (ref.includes('@{') && !/^stash@\{\d+\}$/.test(ref)) ||
    ref.split('/').some((part) => !part || part.startsWith('.') || part.endsWith('.lock'))
  ) {
    throw new GitError('Invalid ref name.')
  }
}

function safeHashOrStash(value: string): void {
  if (/^[0-9a-f]{7,40}$/i.test(value) || /^stash@\{\d+\}$/.test(value)) return
  throw new GitError('Invalid commit.')
}

function parseTrack(track: string): { ahead: number; behind: number } {
  const ahead = Number(track.match(/ahead (\d+)/)?.[1] ?? 0)
  const behind = Number(track.match(/behind (\d+)/)?.[1] ?? 0)
  return { ahead, behind }
}

function parsePorcelainV2(raw: string): Omit<Status, 'token'> {
  const records = splitZ(raw)
  const status: Omit<Status, 'token'> = { branch: 'HEAD', upstream: null, ahead: 0, behind: 0, files: [] }
  for (let i = 0; i < records.length; i++) {
    const record = records[i] ?? ''
    if (!record) continue
    if (record.startsWith('# ')) {
      const line = record.slice(2)
      if (line.startsWith('branch.head ')) {
        const name = line.slice('branch.head '.length)
        status.branch = name === '(detached)' ? 'HEAD' : name || 'HEAD'
      } else if (line.startsWith('branch.upstream ')) {
        status.upstream = line.slice('branch.upstream '.length) || null
      } else if (line.startsWith('branch.ab ')) {
        const match = line.match(/^branch\.ab \+(\d+) -(\d+)$/)
        if (match) {
          status.ahead = Number(match[1])
          status.behind = Number(match[2])
        }
      }
      continue
    }
    const kind = record[0]
    if (kind === '?') {
      const path = record.slice(2)
      if (path) status.files.push({ path, group: 'untracked', label: 'U' })
      continue
    }
    if (kind === 'u') {
      const path = record.split(' ').slice(10).join(' ')
      if (path) status.files.push({ path, group: 'conflict', label: 'C' })
      continue
    }
    if (kind === '1') {
      const parts = record.split(' ')
      pushXY(status.files, parts[1] ?? '..', parts.slice(8).join(' '))
      continue
    }
    if (kind === '2') {
      const parts = record.split(' ')
      const path = parts.slice(9).join(' ')
      i += 1 // -z type 2: new path in this record, original path in the next
      pushXY(status.files, parts[1] ?? '..', path)
    }
  }
  return status
}

function pushXY(files: ScmFile[], xy: string, path: string): void {
  if (!path) return
  const x = xy[0] ?? '.'
  const y = xy[1] ?? '.'
  if (x !== '.' && x !== ' ') files.push({ path, group: 'staged', label: x })
  if (y !== '.' && y !== ' ') files.push({ path, group: 'changes', label: y })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function splitZ(raw: string): string[] {
  return raw.split('\0').filter((part) => part.length > 0)
}

function gitAllowDiff(repo: string, args: string[]): string {
  try {
    return git(repo, args)
  } catch {
    return ''
  }
}

async function gitAllowDiffAsync(repo: string, args: string[]): Promise<string> {
  try {
    return await gitAsync(repo, args)
  } catch {
    return ''
  }
}

function untrackedPatch(repo: string, files: Pick<ScmFile, 'path' | 'group'>[]): string {
  const chunks: string[] = []
  for (const file of files) {
    if (file.group !== 'untracked') continue
    // --no-index exits 1 when the files differ, which is always the case here.
    const shown = spawnSync(gitBin(), gitArgs(repo, ['diff', '--no-index', '--', '/dev/null', file.path]), spawnOptions(GIT_TIMEOUT_MS, repo)).stdout
    chunks.push(shown || `diff --git a/${file.path} b/${file.path}\nnew file\n`)
    if (chunks.join('\n').length > 200_000) break
  }
  return chunks.join('\n')
}

function hasHead(repo: string): boolean {
  return gitOk(repo, ['rev-parse', '--verify', 'HEAD'])
}

let gitBinary = ''

function gitBin(): string {
  if (gitBinary) return gitBinary
  // macOS /usr/bin/git is an xcrun shim that costs ~30 ms per spawn; the exec-path binary is the real git.
  // Elsewhere keep the PATH git: Git for Windows' libexec git.exe needs the DLL path its wrapper sets up.
  const exec = process.platform === 'darwin' ? spawnSync('git', ['--exec-path'], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS }).stdout?.trim() : ''
  const real = exec ? join(exec, 'git') : ''
  gitBinary = real && existsSync(real) ? real : 'git'
  return gitBinary
}

// core.quotepath=false: print non-ASCII paths as UTF-8 instead of quoted octal escapes, whatever the user's git config says.
function gitArgs(repo: string, args: string[]): string[] {
  return ['-C', repo, '-c', 'core.quotepath=false', ...args]
}

function spawnOptions(timeout: number, repo: string) {
  const ceiling = dirname(resolve(repo))
  const existing = process.env.GIT_CEILING_DIRECTORIES
  const GIT_CEILING_DIRECTORIES = existing ? ceiling + (process.platform === 'win32' ? ';' : ':') + existing : ceiling
  return {
    encoding: 'utf8' as const,
    timeout,
    maxBuffer: GIT_MAX_BUFFER,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_CEILING_DIRECTORIES }
  }
}

function gitOk(repo: string, args: string[]): boolean {
  return spawnSync(gitBin(), gitArgs(repo, args), spawnOptions(GIT_TIMEOUT_MS, repo)).status === 0
}

let gitActive = 0
const gitWait: (() => void)[] = []

async function withGitSlot<T>(work: () => Promise<T>): Promise<T> {
  while (gitActive >= GIT_CONCURRENCY) await new Promise<void>((resolveWait) => gitWait.push(resolveWait))
  gitActive++
  try {
    return await work()
  } finally {
    gitActive--
    gitWait.shift()?.()
  }
}

function gitAsync(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): Promise<string> {
  if (!existsSync(join(repo, '.git'))) return Promise.reject(new GitError(`Not a git repository: ${repo}`))
  return withGitSlot(
    () =>
      new Promise((resolveGit, reject) => {
        execFile(gitBin(), gitArgs(repo, args), spawnOptions(timeout, repo), (error, stdout, stderr) => {
          if (error) reject(new GitError((stderr || stdout || error.message).trim()))
          else resolveGit(stdout)
        })
      })
  )
}

function git(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): string {
  if (!existsSync(join(repo, '.git'))) throw new GitError(`Not a git repository: ${repo}`)
  // shortcut: mutations and repo detail still use spawnSync and block the worker per call; move them to gitAsync if a slow repo stalls other requests
  const result = spawnSync(gitBin(), gitArgs(repo, args), spawnOptions(timeout, repo))
  if (result.error) throw new GitError(result.error.message)
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || `git ${args[0]} failed`).trim()
    throw new GitError(detail)
  }
  return result.stdout
}
