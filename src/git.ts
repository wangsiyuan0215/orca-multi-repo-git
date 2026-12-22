// Local git only. Callers pass absolute repo paths that the worker has already
// checked against the current workspace scan.
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, rmSync, unlinkSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import type { GitOp, ScmBranch, ScmCommit, ScmCommitInfo, ScmCommitPage, ScmFile, ScmOperation, ScmRef, ScmRepoDetail, ScmRepoSummary, ScmStash } from './protocol'

const GIT_TIMEOUT_MS = 30_000
const PULL_TIMEOUT_MS = 110_000
const SYNC_STEP_TIMEOUT_MS = 50_000
const GIT_MAX_BUFFER = 64 * 1024 * 1024
const SUMMARY_CONCURRENCY = 8
const SCAN_MAX_DEPTH = 3
const SCAN_MAX_REPOS = 64
const SCAN_SKIP = new Set(['.git', 'node_modules'])

export class GitError extends Error {
  readonly code = 'action_failed'
  constructor(message: string) {
    super(message)
    this.name = 'GitError'
  }
}

export function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target))
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !rel.startsWith(sep))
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

export function workspaceRelative(workspace: string, repo: string, file: string): string {
  const abs = resolve(repo, safeRepoFile(repo, file))
  if (!isInside(workspace, abs)) throw new GitError('File is outside the workspace.')
  const rel = relative(resolve(workspace), abs)
  if (!rel || rel.startsWith('..')) throw new GitError('File is outside the workspace.')
  return rel.split(sep).join('/')
}

export function findRepos(root: string, options: { maxDepth?: number; maxRepos?: number } = {}): string[] {
  return scanRepos(root, options).repos
}

export function scanRepos(
  root: string,
  options: { maxDepth?: number; maxRepos?: number } = {}
): { repos: string[]; truncated: boolean } {
  const maxDepth = options.maxDepth ?? SCAN_MAX_DEPTH
  const maxRepos = options.maxRepos ?? SCAN_MAX_REPOS
  const found: string[] = []
  let truncated = false
  const walk = (dir: string, depth: number) => {
    if (found.length >= maxRepos) {
      truncated = true
      return
    }
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    if (entries.some((entry) => entry.name === '.git')) found.push(dir)
    const children = entries.filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !SCAN_SKIP.has(entry.name))
    if (depth >= maxDepth) {
      if (children.some((entry) => hasRepo(join(dir, entry.name)))) truncated = true
      return
    }
    for (const entry of children) walk(join(dir, entry.name), depth + 1)
  }
  const hasRepo = (dir: string): boolean => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return false
    }
    if (entries.some((entry) => entry.name === '.git')) return true
    return entries.some(
      (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !SCAN_SKIP.has(entry.name) && hasRepo(join(dir, entry.name))
    )
  }
  walk(resolve(root), 0)
  return { repos: found, truncated }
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
  const status = readStatus(path)
  return {
    path,
    token: status.token,
    refsToken: readRefsToken(path),
    operation: readOperation(path),
    files: status.files,
    ...readRefs(path),
    stashes: readStashes(path)
  }
}

async function mapLimit<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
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
  git(repo, ['add', '--', ...paths])
}

export function discardFile(repo: string, file: string, group: ScmFile['group']): void {
  const path = safeRepoFile(repo, file)
  if (group === 'untracked') {
    refuseNestedRepo(repo, path)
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
  const kept = files.filter((file) => file.group !== 'untracked' || !isNestedRepoPath(repo, file.path))
  if (kept.length === 0) throw new GitError('Nothing to discard.')
  for (const file of kept) discardFile(repo, file.path, file.group)
}

function removeUntracked(repo: string, file: string): void {
  const abs = resolve(repo, file)
  if (!isInside(repo, abs)) throw new GitError('File is outside the repository.')
  const stat = lstatSync(abs)
  if (stat.isSymbolicLink() || stat.isFile()) unlinkSync(abs)
  else rmSync(abs, { recursive: true, force: true })
}

export function commitRepo(repo: string, message: string): void {
  const text = message.trim()
  if (!text) throw new GitError('Commit message is empty.')
  const status = readStatus(repo)
  if (!status.files.some((file) => file.group === 'staged')) {
    if (status.files.length === 0) throw new GitError('Nothing to commit.')
    git(repo, ['add', '--', ...[...new Set(status.files.map((file) => file.path))].map((file) => safeRepoFile(repo, file))])
  }
  git(repo, ['commit', '-m', text])
}

export function pullRepo(repo: string): void {
  git(repo, ['pull', '--ff-only'], PULL_TIMEOUT_MS)
}

export function fetchRepo(repo: string): void {
  git(repo, ['fetch', '--prune'], PULL_TIMEOUT_MS)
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
  git(repo, ['pull', '--ff-only'], SYNC_STEP_TIMEOUT_MS)
  git(repo, ['push'], SYNC_STEP_TIMEOUT_MS)
}

export const GIT_OPS: readonly GitOp[] = [
  'pullBranch',
  'setUpstream',
  'merge',
  'rebase',
  'reset',
  'renameBranch',
  'deleteBranch',
  'createBranch',
  'createTag',
  'deleteTag',
  'stash',
  'stashApply',
  'stashPop',
  'stashDrop',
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
  if (op === 'deleteTag') return void git(repo, ['tag', '-d', ref])
  safeRef(name)
  if (op === 'setUpstream') git(repo, ['branch', `--set-upstream-to=${name}`, ref])
  else if (op === 'renameBranch') git(repo, ['branch', '-m', ref, name])
  else if (op === 'createBranch') git(repo, ['switch', '-c', name, ref])
  else git(repo, ['tag', name, ref])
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
    if (hasLocalBranch(repo, local)) git(repo, ['switch', local])
    else git(repo, ['switch', '--track', ref])
    return
  }
  git(repo, ['switch', ref])
}

export const COMMIT_PAGE = 10

export function readCommits(repo: string, ref: string, skip = 0): ScmCommitPage {
  safeRef(ref)
  if (/^stash@\{\d+\}$/.test(ref)) {
    const stash = readStashes(repo).find((item) => item.name === ref)
    return { commits: stash ? [{ hash: stash.name, subject: stash.subject, committedAt: stash.committedAt }] : [], more: false }
  }
  const raw = gitAllowDiff(repo, ['log', '-n', String(COMMIT_PAGE + 1), '--skip', String(skip), '--format=%H%x09%ct%x09%s', ref])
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
    ? git(repo, ['stash', 'show', '--name-status', '--include-untracked', hash])
    : git(repo, ['diff-tree', '--no-commit-id', '--name-status', '-r', '--root', hash])
  if (!raw.trim()) return []
  return raw
    .trim()
    .split('\n')
    .map((line) => {
      const [label, path, renamed] = line.split('\t')
      return { path: renamed || path || '', group: 'changes' as const, label: (label ?? 'M').slice(0, 1) }
    })
    .filter((file) => file.path)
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

function readRefs(repo: string): { branches: ScmBranch[]; remotes: ScmRef[]; tags: ScmRef[] } {
  const raw = git(repo, [
    'for-each-ref',
    '--format=%(refname)%09%(HEAD)%09%(upstream:short)%09%(upstream:track)%09%(committerdate:unix)%09%(push:remotename)%09%(push:remoteref)',
    'refs/heads',
    'refs/remotes',
    'refs/tags'
  ])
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
  for (const file of files) {
    hash.update(`\0${file.group}:${file.path}:`)
    try {
      const abs = resolve(repo, file.path)
      if (!isInside(repo, abs)) continue
      const stat = lstatSync(abs)
      hash.update(`${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`)
    } catch {
      hash.update('missing')
    }
  }
  return hash.digest('hex').slice(0, 24)
}

function readRefsToken(repo: string): string {
  const hash = createHash('sha256')
  for (const dir of gitMetaDirs(repo)) {
    for (const name of ['HEAD', 'packed-refs', 'logs/HEAD', 'FETCH_HEAD', 'ORIG_HEAD', 'MERGE_HEAD']) {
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
  } catch {
    hash.update('|-')
    return
  }
  try {
    const stat = lstatSync(dir)
    hash.update(`|${stat.ino}:${stat.mtimeMs}`)
  } catch {
    hash.update('|-')
  }
  entries.sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    hash.update(`|${entry.name}:${statKey(dir, entry.name)}`)
    if (entry.isDirectory() && !entry.isSymbolicLink()) hashRefTree(join(dir, entry.name), hash)
  }
}

function readStashes(repo: string): ScmStash[] {
  const raw = gitAllowDiff(repo, ['stash', 'list', '--format=%gd%x09%ct%x09%s'])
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

function untrackedPatch(repo: string, files: ScmFile[]): string {
  const chunks: string[] = []
  for (const file of files) {
    if (file.group !== 'untracked') continue
    const shown = gitAllowDiff(repo, ['diff', '--no-index', '--', '/dev/null', file.path])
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
  const exec = spawnSync('git', ['--exec-path'], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS }).stdout?.trim()
  const real = exec ? join(exec, process.platform === 'win32' ? 'git.exe' : 'git') : ''
  gitBinary = real && existsSync(real) ? real : 'git'
  return gitBinary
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
  return spawnSync(gitBin(), ['-C', repo, ...args], spawnOptions(GIT_TIMEOUT_MS, repo)).status === 0
}

function gitAsync(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): Promise<string> {
  if (!existsSync(join(repo, '.git'))) return Promise.reject(new GitError(`Not a git repository: ${repo}`))
  return new Promise((resolveGit, reject) => {
    execFile(gitBin(), ['-C', repo, ...args], spawnOptions(timeout, repo), (error, stdout, stderr) => {
      if (error) reject(new GitError((stderr || stdout || error.message).trim()))
      else resolveGit(stdout)
    })
  })
}

function git(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): string {
  if (!existsSync(join(repo, '.git'))) throw new GitError(`Not a git repository: ${repo}`)
  // shortcut: mutations and repo detail still use spawnSync and block the worker per call; move them to gitAsync if a slow repo stalls other requests
  const result = spawnSync(gitBin(), ['-C', repo, ...args], spawnOptions(timeout, repo))
  if (result.error) throw new GitError(result.error.message)
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || `git ${args[0]} failed`).trim()
    throw new GitError(detail)
  }
  return result.stdout
}
