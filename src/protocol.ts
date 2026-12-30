// The panel <-> worker contract, declared once: src/panel/*.js and src/worker.ts both read it.
export {}

export type FileGroup = 'conflict' | 'staged' | 'changes' | 'untracked'

export type ScmIcon = { svg: string; lucide: boolean }

export type ScmFile = {
  path: string
  group: FileGroup
  label: string
  icon?: ScmIcon
  iconId?: string
}

export type ScmRepoSummary = {
  path: string
  name: string
  rel: string
  parentRel: string | null
  branch: string
  upstream: string | null
  ahead: number
  behind: number
  dirty: number
  token: string
  refsToken: string
  error?: string
}

export type ScmOperation = 'merge' | 'rebase' | 'cherry-pick' | 'revert' | 'am'

export type ScmBranch = {
  name: string
  current: boolean
  upstream: string | null
  ahead: number
  behind: number
  gone?: boolean
  committedAt: number | null
  pushRemote?: string | null
  pushRef?: string | null
}

export type ScmRef = {
  name: string
  committedAt: number | null
}

export type ScmStash = {
  name: string
  subject: string
  committedAt: number | null
}

export type ScmCommit = {
  hash: string
  subject: string
  committedAt: number | null
}

export type ScmCommitInfo = {
  hash: string
  author: string
  email: string
  committedAt: number | null
  refs: string[]
  message: string
  added: number
  modified: number
  deleted: number
  insertions: number
  deletions: number
}

export type ScmCommitPage = {
  commits: ScmCommit[]
  more: boolean
}

/** Commits between a local branch and its upstream: `incoming` to pull, `outgoing` to push. */
export type ScmCommitRange = 'incoming' | 'outgoing'

export type ScmSnapshot = {
  unsupported: string | null
  workspaceId: string | null
  workspacePath: string | null
  scanNote: string | null
  repos: ScmRepoSummary[]
}

export type ScmRepoDetail = {
  path: string
  token: string
  refsToken: string
  operation: ScmOperation | null
  files: ScmFile[]
  filesMore?: number
  /** The repo has no commits yet, so discarding a staged file deletes it. */
  unborn?: true
  icons?: Record<string, ScmIcon>
  remoteUrl: string
  branches: ScmBranch[]
  remotes: ScmRef[]
  tags: ScmRef[]
  stashes: ScmStash[]
}

export type ScmUi = {
  chrome: Record<string, string>
  viewMode: 'list' | 'tree'
  ai: boolean
  file: ScmIcon
  folder: ScmIcon
  folderOpen: ScmIcon
}

export type RefKind = 'local' | 'remote' | 'tag' | 'stash'

export type GitOp =
  | 'pullBranch'
  | 'setUpstream'
  | 'merge'
  | 'rebase'
  | 'reset'
  | 'renameBranch'
  | 'deleteBranch'
  | 'forceDeleteBranch'
  | 'createBranch'
  | 'createTag'
  | 'deleteTag'
  /** `ref` is a remote-tracking branch such as `origin/feature`; deletes it on that remote. */
  | 'deleteRemoteBranch'
  | 'stash'
  | 'stashApply'
  | 'stashPop'
  | 'stashDrop'
  /** `ref` is the repo-relative file. */
  | 'stashFile'
  /** `ref` is the repo-relative file; appends it to the repo's root `.gitignore`. */
  | 'ignoreFile'
  | 'forcePush'
  | 'revert'
  | 'abortMerge'
  | 'continueMerge'
  | 'continueRebase'
  | 'abortRebase'
  | 'continueCherryPick'
  | 'abortCherryPick'
  | 'continueRevert'
  | 'abortRevert'
  | 'continueAm'
  | 'abortAm'

export type RunState = 'running' | 'passed' | 'failed' | 'cancelled' | 'idle'

export type ActionRun = {
  id: number
  workflow: string
  title: string
  event: string
  state: RunState
  createdAt: number | null
  /** Changes when the run is re-run; its jobs are cached until then. */
  updatedAt: number | null
  url: string
}

export type ActionJob = {
  id: number
  name: string
  state: RunState
  seconds: number | null
  url: string
}

export type ActionBranch = {
  name: string
  current: boolean
  /** `owner/name` on github.com for the branch's remote. */
  slug: string
  runs: ActionRun[]
}

export type RepoActions = {
  path: string
  /** `owner/name` on github.com. */
  slug: string
  branches: ActionBranch[]
  error?: string
}

export type ActionsSnapshot = {
  gh: 'ok' | 'missing' | 'unauthenticated'
  repos: RepoActions[]
}

export type ActionOp = 'rerunFailed' | 'rerun' | 'cancel'

export type IssueState = 'open' | 'closed'

export type Issue = {
  number: number
  title: string
  state: IssueState
  author: string
  labels: { name: string }[]
  comments: number
  updatedAt: number | null
  url: string
}

export type IssuePage = {
  total: number
  issues: Issue[]
  more: boolean
}

export type RepoIssues = {
  path: string
  /** `owner/name` on github.com. */
  slug: string
  open: IssuePage
  closed: IssuePage
  error?: string
}

export type IssuesSnapshot = {
  gh: 'ok' | 'missing' | 'unauthenticated'
  repos: RepoIssues[]
}

/** Pages loaded per status in the panel; a repo missing here starts at page 1. */
export type IssuePages = { open?: number; closed?: number }

declare module 'orca' {
  interface PluginRequests {
    /** `fresh` skips the 30 s repo-list cache and walks the workspace again (the Refresh buttons). */
    'scm.snapshot': { input?: { fresh?: boolean }; output: ScmSnapshot }
    'scm.ui': { output: ScmUi }
    'scm.repo': { input: { path: string }; output: ScmRepoDetail }
    'scm.stage': { input: { path: string; file: string }; output: ScmRepoDetail }
    'scm.unstage': { input: { path: string; file: string }; output: ScmRepoDetail }
    'scm.stageAll': { input: { path: string; files?: string[]; groups?: FileGroup[] }; output: ScmRepoDetail }
    'scm.discard': { input: { path: string; file: string; group: FileGroup }; output: ScmRepoDetail }
    'scm.discardAll': { input: { path: string; files?: { path: string; group: FileGroup }[]; groups?: FileGroup[] }; output: ScmRepoDetail }
    'scm.commit': { input: { path: string; message: string }; output: ScmRepoDetail }
    'scm.generate': { input: { path: string }; output: { message: string } }
    'scm.generateStop': { input: { path: string }; output: { stopped: boolean } }
    'scm.pull': { input: { path: string }; output: ScmRepoDetail }
    /** With `ref` (a remote-tracking branch), fetches only that branch's remote. */
    'scm.fetch': { input: { path: string; ref?: string }; output: ScmRepoDetail }
    'scm.push': { input: { path: string; branch?: string }; output: ScmRepoDetail }
    'scm.sync': { input: { path: string }; output: ScmRepoDetail & { synced: { pulled: number; pushed: number } } }
    'scm.op': { input: { path: string; op: GitOp; ref?: string; refs?: string[]; name?: string }; output: ScmRepoDetail }
    'scm.checkout': { input: { path: string; branch: string; kind?: RefKind }; output: ScmRepoDetail }
    'scm.commits': { input: { path: string; ref: string; skip?: number; range?: ScmCommitRange }; output: ScmCommitPage }
    'scm.commitFiles': { input: { path: string; hash: string }; output: ScmFile[] }
    'scm.commitInfo': { input: { path: string; hash: string }; output: ScmCommitInfo }
    'scm.patch': { input: { path: string; hash: string } | { path: string; file: string; group: FileGroup }; output: { patch: string } }
    /** `hash` opens the file as of that commit or stash (a copy in the repo's git dir) instead of the working tree. */
    'scm.open': { input: { path: string; file: string; group?: FileGroup; hash?: string }; output: { opened: true } }
    /** Shows the file in Finder / File Explorer; Linux opens its folder. */
    'scm.reveal': { input: { path: string; file: string }; output: { revealed: true } }
    'scm.copy': { input: { text: string }; output: { copied: true } }
    /** `views`: repo path → branch (local, or remote like `origin/x`) to add/select. `paths`: refresh only these repos. */
    'scm.actions': { input: { views?: Record<string, string>; fresh?: boolean; paths?: string[] }; output: ActionsSnapshot }
    'scm.actionJobs': { input: { path: string; runId: number }; output: { jobs: ActionJob[] } }
    'scm.actionOp': { input: { path: string; runId: number; op: ActionOp }; output: RepoActions }
    /** `pages`: repo path → loaded pages per status (10 issues each). `paths`: refresh only these repos. */
    'scm.issues': { input?: { pages?: Record<string, IssuePages>; fresh?: boolean; paths?: string[] }; output: IssuesSnapshot }
    /** Opens the issue in an Orca browser tab; `opened` is false when the Orca CLI could not open one. */
    'scm.issueOpen': { input: { path: string; number: number }; output: { opened: boolean; url: string } }
  }
  interface PluginPanelEvents {
    'scm.changed': { workspaceId: string | null }
  }
}
