const POLL_MS = 4000
const LOCALE = orca.locale || navigator.language || 'en'
const ZH = {
  'Merge Changes': '合并更改',
  'Staged Changes': '暂存的更改',
  Changes: '更改',
  Repositories: '仓库',
  Local: '本地',
  Remote: '远程',
  Stash: '储藏',
  Tag: '标签',
  'Loading…': '加载中…',
  'Loading files…': '正在加载文件…',
  'Loading branches…': '正在加载分支…',
  'Loading commits…': '正在加载提交…',
  'No Git repositories in this workspace.': '此工作区中没有 Git 仓库。',
  'Some repositories were skipped because the workspace scan hit its limit.': '工作区扫描达到上限，部分仓库未显示。',
  'No changes': '没有更改',
  '{0} more files': '还有 {0} 个文件',
  'No remote branches': '没有远程分支',
  'No remote': '没有远程仓库',
  'No tags': '没有标签',
  'No stashes': '没有储藏',
  'No branches yet': '还没有分支',
  'No commits': '没有提交',
  'Load more': '加载更多',
  'This repository keeps its git folder outside the workspace, so Orca cannot open that version.': '这个仓库的 git 目录在工作区之外，Orca 无法打开该版本的文件。',
  'Current branch': '当前分支',
  Incoming: '待拉取',
  Outgoing: '待推送',
  '{0} commits to pull from {1}': '{0} 个提交待从 {1} 拉取',
  '{0} commits to push to {1}': '{0} 个提交待推送到 {1}',
  Collapse: '折叠',
  Expand: '展开',
  'No files': '没有文件',
  'List view': '以列表形式查看',
  'Tree view': '以树形式查看',
  'View & Sort': '查看和排序',
  'Sort by Name': '按名称排序',
  'Sort by Path': '按路径排序',
  'Sort by Status': '按状态排序',
  'Expand All': '全部展开',
  'Collapse All': '全部折叠',
  Refresh: '刷新',
  'Refresh repositories': '刷新仓库',
  'Resize branches': '调整分支区域大小',
  'Resize GitHub Actions': '调整 GitHub Actions 区域大小',
  'More Actions…': '更多操作…',
  Commit: '提交',
  'Commit {0}': '提交 {0}',
  'Sync Changes': '同步更改',
  'Sync {0}': '同步 {0}',
  'Pull {0}': '拉取 {0}',
  'Push {0}': '推送 {0}',
  'Fetch {0}': '抓取 {0}',
  'Refresh {0}': '刷新 {0}',
  'Checkout {0}': '签出 {0}',
  Pull: '拉取',
  Push: '推送',
  Fetch: '抓取',
  Sync: '同步',
  'Checkout to…': '签出到…',
  'Select a branch to checkout': '选择要签出的分支',
  'No matching branches': '没有匹配的分支',
  'Stage All Changes': '暂存所有更改',
  'Discard All Changes': '放弃所有更改',
  'Push (force)': '推送（强制）',
  'Force push {0}? Remote commits missing locally will be lost.': '强制推送 {0}？远程有而本地没有的提交将丢失。',
  'Stash All Changes…': '储藏所有更改…',
  'Stash message (optional)': '储藏消息（可选）',
  'Apply / Pop a Stash…': '应用 / 弹出储藏…',
  'Apply Stash': '应用储藏',
  'Pop Stash': '弹出储藏',
  'Drop Stash': '删除储藏',
  'Drop {0}? This cannot be undone.': '删除 {0}？此操作无法撤销。',
  'Switch to Branch': '切换到分支',
  'Change Upstream…': '更改上游…',
  'Upstream branch': '上游分支',
  'Merge Branch into Current Branch': '将分支合并到当前分支',
  'Merge {0} into the current branch?': '将 {0} 合并到当前分支？',
  'Rebase Current Branch onto Branch': '将当前分支变基到此分支',
  'Apply {0}?': '应用 {0}？',
  'Pop {0}? The stash will be applied and dropped.': '弹出 {0}？储藏会被应用并删除。',
  'Reset Current Branch to Tip': '将当前分支重置到此处',
  'Reset the current branch to {0}? Working tree changes are kept.': '将当前分支重置到 {0}？工作区更改会保留。',
  'Rename Branch…': '重命名分支…',
  'Branch name': '分支名称',
  'Delete Branch': '删除分支',
  'Delete branch {0}? This cannot be undone.': '删除分支 {0}？此操作无法撤销。',
  'Delete {0} branches? This cannot be undone.': '删除 {0} 个分支？此操作无法撤销。',
  'Delete {0} tags? This cannot be undone.': '删除 {0} 个标签？此操作无法撤销。',
  'Drop {0} stashes? This cannot be undone.': '删除 {0} 个储藏？此操作无法撤销。',
  '{0} could not be deleted, usually because it is not fully merged. Force delete? Its unmerged commits will be lost.':
    '{0} 无法删除，通常是因为尚未完全合并。要强制删除吗？未合并的提交将丢失。',
  'Force Delete': '强制删除',
  '{0} errors': '{0} 个错误',
  'Show more': '展开',
  'Show less': '收起',
  'Copy error': '复制错误信息',
  Close: '关闭',
  'Delete Branches…': '删除分支…',
  'Delete Tags…': '删除标签…',
  'Drop Stashes…': '删除储藏…',
  'Upstream {0} was deleted on the remote': '上游 {0} 已在远端删除',
  'This operation cannot run on several refs.': '此操作不能批量执行。',
  'Delete Tag': '删除标签',
  'Delete tag {0}? This cannot be undone.': '删除标签 {0}？此操作无法撤销。',
  'Create Branch…': '创建分支…',
  'New branch name': '新分支名称',
  'Create Tag…': '创建标签…',
  'Revert Commit…': '还原提交…',
  'Revert commit {0}? A new commit will undo those changes.': '还原提交 {0}？将创建一个新提交来撤销这些改动。',
  'Reset Current Branch to Here…': '将当前分支重置到此处…',
  'Rebase Current Branch onto Here…': '将当前分支变基到此处…',
  'Rebase the current branch onto {0}?': '将当前分支变基到 {0}？',
  'Checkout Commit…': '签出提交…',
  'Check out {0}? HEAD will be detached.': '签出 {0}？HEAD 将处于分离状态。',
  'Create Patch…': '创建补丁…',
  'Invalid commit.': '无效的提交。',
  'Tag name': '标签名称',
  'Branch has no upstream.': '分支没有上游。',
  'Invalid ref name.': '无效的引用名称。',
  'Invalid stash.': '无效的储藏。',
  'Stage {0}': '暂存 {0}',
  'Unstage {0}': '取消暂存 {0}',
  'Discard Changes': '撤回改动',
  'Discard {0}': '撤回 {0} 的改动',
  'Delete File': '删除文件',
  'Delete {0}': '删除 {0}',
  'Discard changes in {0}? This cannot be undone.': '撤回 {0} 的改动？此操作无法撤销。',
  'Delete {0}? This cannot be undone.': '删除 {0}？此操作无法撤销。',
  'Discard all changes? This cannot be undone.': '放弃所有更改？此操作无法撤销。',
  'Delete all untracked files? This cannot be undone.': '删除所有未跟踪文件？此操作无法撤销。',
  'Discard changes and delete untracked files? This cannot be undone.': '撤回改动并删除未跟踪文件？此操作无法撤销。',
  Cancel: '取消',
  Confirm: '确认',
  OK: '确定',
  Copy: '复制',
  'Copy SHA': '复制 SHA',
  'Copy Message': '复制消息',
  'Could not copy.': '无法复制。',
  'Open Changes': '打开更改',
  'Open File': '打开文件',
  'Stage Changes': '暂存更改',
  'Unstage Changes': '取消暂存更改',
  'Stash Changes…': '储藏更改…',
  'Add to .gitignore': '添加到 .gitignore',
  'Reveal in Finder': '在访达中显示',
  'Reveal in File Explorer': '在文件资源管理器中显示',
  'Open Containing Folder': '打开所在文件夹',
  'Could not reveal the file.': '无法显示该文件。',
  'Copy Changes (Patch)': '复制更改（补丁）',
  'Copy Relative Path': '复制相对路径',
  Unavailable: '不可用',
  'Pull Changes': '拉取更改',
  'Push Changes': '推送更改',
  'Publish Branch': '发布分支',
  'Merge in progress': '合并进行中',
  'Rebase in progress': '变基进行中',
  'Cherry-pick in progress': '拣选提交进行中',
  'Revert in progress': '还原提交进行中',
  'Apply patch in progress': '应用补丁进行中',
  'Continue': '继续',
  'Abort': '中止',
  'Abort merge?': '中止合并？',
  'Abort rebase?': '中止变基？',
  'Abort cherry-pick?': '中止拣选提交？',
  'Abort revert?': '中止还原提交？',
  'Abort apply?': '中止应用补丁？',
  '{0} conflicts': '{0} 个冲突',
  'Message (⌘↵ to commit on "{0}")': '消息（⌘↵ 在“{0}”上提交）',
  'Commit message for {0}': '{0} 的提交消息',
  'Generate commit message for {0}': '为 {0} 生成提交消息',
  'Stop generating': '停止生成',
  '{0} files': '{0} 个文件',
  '{0} additions': '{0} 行新增',
  '{0} deletions': '{0} 行删除',
  'A commit message is already being generated.': '提交消息正在生成中。',
  'No workspace is focused.': '没有聚焦的工作区。',
  'The focused workspace is not listed.': '未找到当前聚焦的工作区。',
  'SSH and WSL workspaces are not supported.': '不支持 SSH 和 WSL 工作区。',
  'Nothing to commit.': '没有可提交的内容。',
  'Commit message is empty.': '提交消息为空。',
  'Nothing to stage.': '没有可暂存的内容。',
  'Nothing to discard.': '没有可放弃的内容。',
  'Cannot change a nested repository from the parent repo.': '不能从父仓库改动嵌套仓库。',
  'File is outside the repository.': '文件不在该仓库内。',
  'File is outside the workspace.': '文件不在该工作区内。',
  'Unknown repository.': '未知仓库。',
  'Resolve conflicts before committing.': '请先解决冲突再提交。',
  'Resolve conflicts before syncing.': '请先解决冲突再同步。',
  'Finish the current git operation before syncing.': '请先完成当前的 Git 操作再同步。',
  'Cannot sync a detached HEAD.': '无法在分离的 HEAD 上同步。',
  'Could not open the diff.': '无法打开差异。',
  'GitHub CLI (gh) is not installed.': '未安装 GitHub CLI（gh）。',
  'Run gh auth login to sign in to GitHub.': '请运行 gh auth login 登录 GitHub。',
  'No GitHub repositories in this workspace.': '此工作区中没有 GitHub 仓库。',
  'No branch is checked out.': '当前没有签出分支。',
  'No workflow runs on {0}': '{0} 上没有 workflow 运行',
  'Loading runs…': '正在加载运行…',
  'Loading jobs…': '正在加载 job…',
  'No jobs': '没有 job',
  '{0} failed': '{0} 个失败',
  '{0} running': '{0} 个运行中',
  'Re-run Failed Jobs': '重新运行失败的 job',
  'Re-run All Jobs': '重新运行全部 job',
  'Cancel Run': '取消运行',
  'Cancel {0}? Jobs still running will stop.': '取消 {0}？仍在运行的 job 会被停止。',
  'Open on GitHub': '在 GitHub 打开',
  'Copy Link': '复制链接',
  'View Actions': '查看 Actions',
  'Show the checked-out branch': '显示当前签出的分支',
  'Link copied: {0}': '已复制链接：{0}',
  'Unknown workflow run.': '未知的 workflow 运行。',
  'Invalid workflow run.': '无效的 workflow 运行。',
  'This run cannot do that now.': '该运行当前无法执行此操作。'
}
const DICT = /^zh\b/i.test(LOCALE) ? ZH : {}
const relativeTime = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

function t(key, ...args) {
  const text = DICT[key] || key
  return args.length ? text.replace(/\{(\d+)\}/g, (_, index) => args[index] ?? '') : text
}

const GROUPS = [
  ['conflict', 'Merge Changes'],
  ['staged', 'Staged Changes'],
  ['changes', 'Changes'],
  ['untracked', 'Changes']
]
const TABS = [
  ['local', 'Local', 'git-branch'],
  ['remote', 'Remote', 'cloud'],
  ['stash', 'Stash', 'archive'],
  ['tag', 'Tag', 'tag']
]

const state = {
  snapshot: null,
  uiChrome: null,
  details: {},
  commits: {},
  files: {},
  repoErrors: {},
  refTokens: {},
  commitRefs: {},
  ui: { changes: true, branches: true, actions: false, actionsBranch: {}, open: {}, viewMode: 'list', tab: 'local', branchesH: 280, actionsH: 240, sortBy: 'path', hidden: {} },
  actions: null,
  actionsError: '',
  jobs: {},
  runPending: {},
  messages: {},
  generating: {},
  selected: '',
  picked: new Set(),
  busy: false,
  error: ''
}

const app = document.getElementById('app')

// Elements with handlers. Handlers close over their own subtree, so patch() keeps or swaps such an element whole.
const wired = new WeakSet()
const addListener = Element.prototype.addEventListener
Element.prototype.addEventListener = function (...args) {
  wired.add(this)
  return addListener.apply(this, args)
}

/**
 * Turns `parent`'s children into `next` touching only what changed, so unchanged rows keep their hover, focus,
 * scroll, animations and paint (a full rebuild flickers). Equal subtrees stay; plain containers update in place.
 */
function patch(parent, next) {
  const old = [...parent.childNodes]
  let i = 0
  for (const node of next) {
    // ponytail: equality look-ahead is capped at 64 siblings; a larger insert in a long list is rebuilt instead of kept
    let match = -1
    for (let j = i; j < old.length && j < i + 64; j++) {
      if (old[j].isEqualNode(node)) {
        match = j
        break
      }
    }
    if (match >= 0) {
      while (i < match) old[i++].remove()
      i++
      continue
    }
    const cur = old[i]
    if (cur?.nodeType === 3 && node.nodeType === 3) {
      cur.nodeValue = node.nodeValue
      i++
      continue
    }
    if (cur?.nodeType === 1 && node.nodeType === 1 && cur.tagName === node.tagName && !wired.has(cur) && !wired.has(node)) {
      for (const { name } of [...cur.attributes]) if (!node.hasAttribute(name)) cur.removeAttribute(name)
      for (const { name, value } of node.attributes) if (cur.getAttribute(name) !== value) cur.setAttribute(name, value)
      patch(cur, [...node.childNodes])
      i++
      continue
    }
    parent.insertBefore(node, cur || null)
  }
  while (i < old.length) old[i++].remove()
}
const toastsEl = document.getElementById('toasts')
const confirmEl = document.getElementById('confirm')
let confirmAnswer = null

const SLOW_POLL_MS = 15000
const MAX_POLL_MS = 30000
let refreshSeq = 0
let refreshPromise = null
let refreshQueued = false
let pollTimer = 0
let pollDelay = POLL_MS

orca.plugin.on('scm.changed', () => void refresh(true))
orca.on('workspace.changed', () => void refresh(true))
let wokeAt = 0
// shortcut: Orca has no app-focus event for plugins and a frame only sees its own focus, so the
// pointer entering the panel stands in for "came back to Orca"; switching back with the keyboard
// is still caught by the next poll.
function wake() {
  if (Date.now() - wokeAt < 2000) return
  wokeAt = Date.now()
  pollDelay = POLL_MS
  void refresh(false)
  schedulePoll()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) wake()
  else schedulePoll()
})
window.addEventListener('focus', wake)
document.documentElement.addEventListener('mouseenter', wake)
window.addEventListener('blur', schedulePoll)
void refresh(true)
schedulePoll()

function pollInterval() {
  const base = document.hasFocus() ? POLL_MS : SLOW_POLL_MS
  return Math.max(base, pollDelay)
}

function schedulePoll() {
  clearTimeout(pollTimer)
  pollTimer = setTimeout(async () => {
    if (!document.hidden && !state.busy && confirmEl.hidden) {
      const started = Date.now()
      await refresh(false)
      pollDelay = Date.now() - started > POLL_MS ? Math.min(MAX_POLL_MS, Math.max(POLL_MS, pollDelay * 1.5)) : POLL_MS
    }
    schedulePoll()
  }, pollInterval())
}

function refresh(force) {
  if (state.busy) {
    if (force) refreshQueued = true
    return refreshPromise || Promise.resolve()
  }
  if (refreshPromise) {
    if (force) refreshQueued = true
    return refreshPromise
  }
  const token = ++refreshSeq
  refreshPromise = doRefresh(force, token).finally(() => {
    refreshPromise = null
    if (refreshQueued && !state.busy) {
      refreshQueued = false
      void refresh(true)
    }
  })
  return refreshPromise
}

let uiChromeAt = 0
const staleFiles = new Set()

async function doRefresh(force, token) {
  setBusy(true, force)
  let chromeChanged = false
  try {
    if (!state.uiChrome || force || Date.now() - uiChromeAt > 2000) {
      const uiChrome = await orca.plugin.request('scm.ui')
      if (token !== refreshSeq) return
      chromeChanged = JSON.stringify(uiChrome) !== JSON.stringify(state.uiChrome)
      state.uiChrome = uiChrome
      uiChromeAt = Date.now()
    }
    const snapshot = await orca.plugin.request('scm.snapshot')
    if (token !== refreshSeq) return
    const workspaceChanged = state.snapshot?.workspaceId !== snapshot.workspaceId
    state.snapshot = snapshot
    if (workspaceChanged) {
      await loadUi(snapshot.workspaceId)
      if (token !== refreshSeq) return
      state.details = {}
      state.commits = {}
      state.files = {}
      staleFiles.clear()
      state.repoErrors = {}
      state.refTokens = {}
      state.commitRefs = {}
      cardCache = {}
      state.actions = null
      state.actionsError = ''
      state.jobs = {}
      state.runPending = {}
      startActions(true)
    }
    if (!state.ui.viewMode) state.ui.viewMode = state.uiChrome.viewMode
    trackRepoTokens(snapshot)
    if (snapshot.unsupported) {
      state.details = {}
      render(force)
      return
    }
    const shown = shownRepos(snapshot)
    const openRepos = shown.filter((repo) => isOpen('c', repo.path) || isOpen('b', repo.path))
    await Promise.all(
      openRepos.map(async (repo) => {
        if (repo.error) {
          state.repoErrors[repo.path] = repo.error
          return
        }
        const cached = state.details[repo.path]
        // A new icon theme reloads the details in place (their file icons) instead of clearing them first.
        if (!force && !chromeChanged && cached && cached.token === repo.token && cached.refsToken === repo.refsToken) return
        try {
          await loadRepo(repo.path, token)
          if (token === refreshSeq) state.repoErrors[repo.path] = ''
        } catch (error) {
          if (token === refreshSeq) state.repoErrors[repo.path] = error.message || String(error)
        }
      })
    )
    if (token !== refreshSeq) return
    const known = new Set(snapshot.repos.map((repo) => repo.path))
    await Promise.all(
      Object.keys(state.ui.open)
        .filter((key) => state.ui.open[key] && key.startsWith('r:') && known.has(splitKey(key.slice(2))[0]))
        .map((key) =>
          loadCommits(key.slice(2), false, token).catch(() => {
            if (token === refreshSeq) state.ui.open[key] = false
          })
        )
    )
    if (token !== refreshSeq) return
    await Promise.all(
      Object.keys(state.ui.open)
        .filter((key) => state.ui.open[key] && key.startsWith('k:') && known.has(splitKey(key.slice(2))[0]))
        .map((key) => {
          if (state.files[key.slice(2)] && !staleFiles.has(key.slice(2))) return Promise.resolve()
          return loadCommitFiles(key.slice(2), token).catch(() => {
            if (token === refreshSeq) state.ui.open[key] = false
          })
        })
    )
    if (token !== refreshSeq) return
    state.error = ''
  } catch (error) {
    if (token === refreshSeq) state.error = error.message || String(error)
  } finally {
    if (token === refreshSeq) {
      setBusy(false)
      render(force)
    }
  }
}

function trackRepoTokens(snapshot) {
  const known = new Set()
  for (const repo of snapshot.repos) {
    known.add(repo.path)
    const previous = state.refTokens[repo.path]
    // Keep showing the old commits and files until the reload replaces them, so open lists never blank out (flicker).
    if (previous !== undefined && previous !== repo.refsToken) {
      for (const key of Object.keys(state.commitRefs)) if (key.startsWith(repo.path + '|')) delete state.commitRefs[key]
      for (const key of Object.keys(state.files)) if (key.startsWith(repo.path + '|')) staleFiles.add(key)
      for (const key of Object.keys(cardCache)) if (key.startsWith(repo.path + '|')) delete cardCache[key]
    }
    state.refTokens[repo.path] = repo.refsToken
  }
  for (const path of Object.keys(state.refTokens)) {
    if (known.has(path)) continue
    delete state.refTokens[path]
    delete state.details[path]
    delete state.repoErrors[path]
  }
}

async function loadUi(workspaceId) {
  state.ui = {
    changes: true,
    branches: true,
    actions: false,
    actionsBranch: {},
    open: {},
    viewMode: state.uiChrome?.viewMode || 'list',
    tab: 'local',
    branchesH: 280,
    actionsH: 240,
    sortBy: 'path',
    hidden: {}
  }
  if (!workspaceId) return
  const stored = await orca.storage.get(uiKey(workspaceId))
  if (stored && typeof stored === 'object') {
    state.ui = {
      changes: stored.changes !== false,
      branches: stored.branches !== false,
      actions: stored.actions === true,
      actionsBranch: stored.actionsBranch && typeof stored.actionsBranch === 'object' ? stored.actionsBranch : {},
      open: migrateOpen(stored.open && typeof stored.open === 'object' ? stored.open : {}),
      viewMode: stored.viewMode === 'tree' ? 'tree' : stored.viewMode === 'list' ? 'list' : state.ui.viewMode,
      tab: TABS.some((item) => item[0] === stored.tab) ? stored.tab : 'local',
      branchesH: typeof stored.branchesH === 'number' ? stored.branchesH : 280,
      actionsH: typeof stored.actionsH === 'number' ? stored.actionsH : 240,
      sortBy: stored.sortBy === 'name' || stored.sortBy === 'status' ? stored.sortBy : 'path',
      hidden: stored.hidden && typeof stored.hidden === 'object' ? stored.hidden : {}
    }
  }
  const first = state.snapshot?.repos[0]
  if (first) {
    if (!Object.hasOwn(state.ui.open, 'c:' + first.path)) state.ui.open['c:' + first.path] = true
    if (!Object.hasOwn(state.ui.open, 'b:' + first.path)) state.ui.open['b:' + first.path] = true
  }
}

async function saveUi() {
  const id = state.snapshot?.workspaceId
  if (!id) return
  await orca.storage.set(uiKey(id), state.ui)
}

function uiKey(workspaceId) {
  return 'scm-ui:' + workspaceId
}

function isOpen(kind, path) {
  return state.ui.open[kind + ':' + path] === true
}

async function toggle(kind, path) {
  const key = kind + ':' + path
  state.ui.open[key] = kind === 'g' || kind === 'a' ? state.ui.open[key] === false : !state.ui.open[key]
  state.toggled = key
  if (kind === 'r' || kind === 'k' || kind === 'j') state.selected = key
  if (kind === 'j') {
    // Jobs come from GitHub (~1 s cold): draw the row open now, fill the jobs in when they arrive.
    render(true)
    void saveUi()
    if (!state.ui.open[key]) return
    try {
      await paneLoading('actions', () => loadJobs(path))
    } catch (error) {
      state.error = error.message || String(error)
    }
    render(true)
    return
  }
  await saveUi()
  if (kind !== 'g' && kind !== 'a' && state.ui.open[key]) {
    try {
      if (kind === 'r') await paneLoading('branches', () => loadCommits(path))
      else if (kind === 'k') {
        if (!state.files[path] || staleFiles.has(path)) await paneLoading('branches', () => loadCommitFiles(path))
      } else await loadRepo(path)
      state.error = ''
    } catch (error) {
      state.error = error.message || String(error)
    }
  }
  render(true)
}

async function loadRepo(path, token = refreshSeq) {
  const detail = await orca.plugin.request('scm.repo', { path })
  if (token === refreshSeq) {
    state.details[path] = detail
    state.repoErrors[path] = ''
  }
  return detail
}

function refreshAll() {
  document.body.classList.add('refreshing')
  return refresh(true).finally(() => document.body.classList.remove('refreshing'))
}

let repoLoads = 0
const paneLoads = { branches: 0, actions: 0 }

async function paneLoading(pane, work) {
  document.body.classList.toggle(pane + '-loading', ++paneLoads[pane] > 0)
  try {
    return await work()
  } finally {
    document.body.classList.toggle(pane + '-loading', --paneLoads[pane] > 0)
  }
}

async function refreshRepo(path) {
  const token = refreshSeq
  document.body.classList.toggle('loading', ++repoLoads > 0)
  try {
    const detail = await loadRepo(path, token)
    const repo = state.snapshot?.repos.find((item) => item.path === path)
    const current = detail.branches.find((branch) => branch.current)
    if (repo && token === refreshSeq) {
      Object.assign(repo, { token: detail.token, refsToken: detail.refsToken, dirty: detail.files.length + (detail.filesMore || 0) })
      if (current) Object.assign(repo, { branch: current.name, upstream: current.upstream, ahead: current.ahead, behind: current.behind })
    }
  } catch (error) {
    state.repoErrors[path] = error.message || String(error)
  } finally {
    document.body.classList.toggle('loading', --repoLoads > 0)
  }
  render(true)
}

async function loadCommits(key, more, token = refreshSeq) {
  const [path, rest] = splitKey(key)
  const cut = rest.indexOf('|')
  const ref = cut >= 0 ? rest.slice(cut + 1) : rest
  const kind = rest.slice(0, cut)
  const input = kind === 'incoming' || kind === 'outgoing' ? { path, ref, range: kind } : { path, ref }
  const loaded = state.commits[key]
  if (more) {
    const page = await orca.plugin.request('scm.commits', { ...input, skip: loaded.commits.length })
    if (token !== refreshSeq) return
    state.commits[key] = { commits: [...loaded.commits, ...page.commits], more: page.more }
    return
  }
  const refsToken = state.snapshot?.repos.find((repo) => repo.path === path)?.refsToken
  if (loaded && refsToken && state.commitRefs[key] === refsToken) return
  const first = await orca.plugin.request('scm.commits', input)
  if (token !== refreshSeq) return
  if (refsToken) state.commitRefs[key] = refsToken
  if (loaded && loaded.commits[0]?.hash === first.commits[0]?.hash) return
  state.commits[key] = first
}

async function loadCommitFiles(key, token = refreshSeq) {
  const path = splitKey(key)[0]
  const hash = key.slice(key.lastIndexOf('|') + 1)
  const files = await orca.plugin.request('scm.commitFiles', { path, hash })
  if (token !== refreshSeq) return
  state.files[key] = files
  staleFiles.delete(key)
}

const ACTIONS_POLL_MS = 30000
let actionsTimer = 0
let actionsSeq = 0
let actionsAbort = null

function startActions(fresh = false) {
  void loadActions(fresh)
  scheduleActions()
}

function scheduleActions() {
  clearTimeout(actionsTimer)
  if (!state.ui.actions) return
  actionsTimer = setTimeout(async () => {
    if (!document.hidden) await loadActions(false)
    scheduleActions()
  }, ACTIONS_POLL_MS)
}

async function loadActions(fresh) {
  actionsAbort?.abort()
  actionsAbort = null
  const seq = ++actionsSeq
  if (!state.ui.actions || !state.snapshot?.workspaceId || state.snapshot.unsupported) return
  actionsAbort = new AbortController()
  try {
    const signal = actionsAbort.signal
    const actions = await paneLoading('actions', () =>
      orca.plugin.request('scm.actions', { views: state.ui.actionsBranch, fresh }, { timeoutMs: 90000, signal })
    )
    if (seq !== actionsSeq) return
    state.actions = actions
    state.actionsError = ''
    const listed = new Set(actions.repos.flatMap((repo) => repo.runs.map((run) => repo.path + '|' + run.id)))
    await paneLoading('actions', () =>
      Promise.all(
        Object.keys(state.ui.open)
          .filter((key) => state.ui.open[key] && key.startsWith('j:') && listed.has(key.slice(2)))
          .map((key) => loadJobs(key.slice(2)).catch(() => {}))
      )
    )
  } catch (error) {
    if (seq === actionsSeq) state.actionsError = error.message || String(error)
  }
  if (seq === actionsSeq) render(false)
}

async function loadJobs(key) {
  const cut = key.lastIndexOf('|')
  const { jobs } = await orca.plugin.request('scm.actionJobs', { path: key.slice(0, cut), runId: Number(key.slice(cut + 1)) }, { timeoutMs: 60000 })
  state.jobs[key] = jobs
}

function actionOp(item, run, op) {
  const key = item.path + '|' + run.id
  state.runPending[key] = true
  render(true)
  return paneLoading('actions', async () => {
    try {
      const fresh = await orca.plugin.request('scm.actionOp', { path: item.path, runId: run.id, op }, { timeoutMs: 60000 })
      if (state.actions) state.actions = { ...state.actions, repos: state.actions.repos.map((repo) => (repo.path === fresh.path ? fresh : repo)) }
      state.error = ''
    } catch (error) {
      state.error = error.message || String(error)
    }
    render(true)
    // GitHub takes a moment to queue the run again; look once more before dropping the spinner.
    await new Promise((resolve) => setTimeout(resolve, 5000))
    await loadActions(true)
    delete state.runPending[key]
    render(true)
  })
}

async function viewActions(repo, item) {
  const view = item.kind === 'local' && item.current ? '' : item.name
  state.ui.actionsBranch = { ...state.ui.actionsBranch }
  if (view) state.ui.actionsBranch[repo.path] = view
  else delete state.ui.actionsBranch[repo.path]
  state.ui.actions = true
  state.ui.open['a:' + repo.path] = true
  await saveUi()
  render(true)
  startActions()
}

async function openUrl(url) {
  if (!orca.shell?.openExternal) {
    await copyText(url)
    showToast(t('Link copied: {0}', url))
    return
  }
  try {
    await orca.shell.openExternal(url)
  } catch (error) {
    state.error = error.message || String(error)
    render(true)
  }
}

function refKey(repo, item) {
  return repo.path + '|' + item.kind + '|' + item.name
}

function migrateOpen(open) {
  const next = { ...open }
  for (const key of Object.keys(open)) {
    if (!key.startsWith('r:')) continue
    const raw = key.slice(2)
    const cut = raw.indexOf('|')
    if (cut < 0 || raw.slice(cut + 1).includes('|')) continue
    next['r:' + raw.slice(0, cut) + '|local|' + raw.slice(cut + 1)] = open[key]
  }
  return next
}

function splitKey(key) {
  const repos = state.snapshot?.repos || []
  let path = ''
  for (const repo of repos) {
    if ((key === repo.path || key.startsWith(repo.path + '|')) && repo.path.length > path.length) path = repo.path
  }
  if (path) return [path, key === path ? '' : key.slice(path.length + 1)]
  const cut = key.indexOf('|')
  return cut < 0 ? [key, ''] : [key.slice(0, cut), key.slice(cut + 1)]
}

async function run(path, name, input, timeoutMs) {
  const token = ++refreshSeq
  state.error = ''
  setBusy(true, true)
  render(true)
  let ok = false
  try {
    const detail = await orca.plugin.request(name, input, timeoutMs ? { timeoutMs } : undefined)
    if (token !== refreshSeq) return
    state.details[path] = detail
    state.repoErrors[path] = ''
    const snapshot = await orca.plugin.request('scm.snapshot')
    if (token !== refreshSeq) return
    state.snapshot = snapshot
    trackRepoTokens(snapshot)
    state.error = ''
    ok = true
  } catch (error) {
    if (token === refreshSeq) {
      state.error = error.message || String(error)
      try {
        const snapshot = await orca.plugin.request('scm.snapshot')
        if (token === refreshSeq) {
          state.snapshot = snapshot
          trackRepoTokens(snapshot)
          await loadRepo(path, token)
        }
      } catch {
        // Keep the mutation error; the next poll will refresh.
      }
      if (token === refreshSeq) state.error = error.message || String(error)
    }
  } finally {
    if (token === refreshSeq) {
      setBusy(false)
      render(true)
      if (refreshQueued || ok) {
        const force = refreshQueued
        refreshQueued = false
        void refresh(force)
      }
    }
  }
}

function typing() {
  const el = document.activeElement
  return el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')
}

let renderedData = ''

const TOAST_MS = 5000
const TOAST_MAX = 5
let toastShown = ''

// Newest toast is appended at the bottom; past TOAST_MAX the oldest (top) one leaves.
function showToast(message) {
  const el = document.createElement('div')
  el.className = 'toast'
  el.setAttribute('role', 'alert')
  let timer = 0
  let left = TOAST_MS
  let started = 0
  const pause = () => {
    if (!timer) return
    clearTimeout(timer)
    timer = 0
    left -= Date.now() - started
    el.classList.add('paused')
  }
  const resume = () => {
    if (timer || !el.isConnected || el.matches('.expanded, .leaving, :hover, :focus-within')) return
    el.classList.remove('paused')
    started = Date.now()
    timer = setTimeout(close, Math.max(0, left))
  }
  const close = () => {
    clearTimeout(timer)
    timer = 0
    if (el.classList.contains('leaving')) return
    hideTip()
    el.classList.add('leaving')
    setTimeout(() => el.remove(), 160)
  }
  el.closeToast = close
  const text = document.createElement('div')
  text.className = 'toast-text'
  text.textContent = message
  const foot = document.createElement('div')
  foot.className = 'toast-foot'
  const lines = message.split('\n').filter(Boolean).length
  if (lines > 1) {
    const count = document.createElement('span')
    count.textContent = t('{0} errors', lines)
    foot.append(count)
  }
  const more = document.createElement('button')
  more.type = 'button'
  more.className = 'toast-more'
  more.textContent = t('Show more')
  more.setAttribute('aria-expanded', 'false')
  more.addEventListener('click', () => {
    const open = el.classList.toggle('expanded')
    more.textContent = t(open ? 'Show less' : 'Show more')
    more.setAttribute('aria-expanded', String(open))
    if (open) pause()
    else resume()
  })
  foot.append(more)
  const body = document.createElement('div')
  body.className = 'toast-body'
  body.append(text, foot)
  const actions = document.createElement('div')
  actions.className = 'toast-actions'
  actions.append(iconBtn(chrome('copy'), t('Copy error'), () => copyText(message)), iconBtn(chrome('x'), t('Close'), close))
  const bar = document.createElement('div')
  bar.className = 'toast-bar'
  el.append(iconSpan('toast-icon', chrome('circle-x')), body, actions, bar)
  el.addEventListener('mouseenter', pause)
  el.addEventListener('focusin', pause)
  el.addEventListener('mouseleave', () => queueMicrotask(resume))
  el.addEventListener('focusout', () => setTimeout(resume))
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close()
  })
  toastsEl.append(el)
  const live = [...toastsEl.children].filter((item) => !item.classList.contains('leaving'))
  while (live.length > TOAST_MAX) live.shift().closeToast()
  more.hidden = text.scrollHeight <= text.clientHeight + 1
  foot.hidden = more.hidden && lines < 2
  resume()
}

function render(force) {
  if (!force && typing()) return
  const data = JSON.stringify([
    Math.floor(Date.now() / 60000),
    state.snapshot,
    state.details,
    state.commits,
    state.files,
    state.error,
    state.repoErrors,
    state.actions,
    state.actionsError,
    state.jobs,
    state.runPending
  ])
  if (!force && data === renderedData) return
  renderedData = data
  if (force) queueMicrotask(() => (state.toggled = null))
  if (state.error && state.error !== toastShown) showToast(t(state.error))
  toastShown = state.error
  // Replaced spinners and progress lines resume on one shared clock instead of restarting at 0° / the left edge.
  const now = performance.now()
  document.documentElement.style.setProperty('--spin-phase', -(now % 800) + 'ms')
  document.documentElement.style.setProperty('--progress-phase', -(now % 1400) + 'ms')
  document.documentElement.style.setProperty('--branches-h', Math.max(120, state.ui.branchesH) + 'px')
  document.documentElement.style.setProperty('--actions-h', Math.max(120, state.ui.actionsH) + 'px')
  patch(app, buildApp(state.snapshot))
  if (tipAnchor && !tipAnchor.isConnected) hideTip()
}

function buildApp(snapshot) {
  if (!snapshot) return [empty(t('Loading…'))]
  if (snapshot.unsupported) return [empty(t(snapshot.unsupported))]
  if (snapshot.repos.length === 0) return [empty(t(snapshot.scanNote || 'No Git repositories in this workspace.'))]
  return [
    snapshot.scanNote && empty(t(snapshot.scanNote)),
    pane('changes', t('Changes'), snapshot, renderChanges),
    state.ui.changes && state.ui.branches && sash('branches'),
    pane('branches', t('Repositories'), snapshot, renderBranches),
    state.ui.actions && (state.ui.changes || state.ui.branches) && sash('actions'),
    pane('actions', 'GitHub Actions', snapshot, renderActions)
  ].filter(Boolean)
}

function pane(key, title, snapshot, body) {
  const wrap = document.createElement('section')
  wrap.className = 'pane ' + key + (state.ui[key] ? ' open' : ' collapsed')
  if (key === 'branches' && state.ui.branches && !state.ui.changes) wrap.classList.add('fill')
  if (key === 'actions' && state.ui.actions && !state.ui.changes && !state.ui.branches) wrap.classList.add('fill')
  const head = document.createElement('div')
  head.className = 'pane-head'
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(state.ui[key]))
  toggleBtn.append(twist(state.ui[key], 'p:' + key), text(title))
  if (key === 'changes') toggleBtn.append(badge(sectionCount(snapshot)))
  else if (key === 'actions') toggleBtn.append(...actionsBadges())
  else {
    const tab = document.createElement('span')
    tab.className = 'muted pane-tab'
    tab.textContent = '· ' + t((TABS.find((item) => item[0] === state.ui.tab) || TABS[0])[1])
    toggleBtn.append(tab)
  }
  toggleBtn.addEventListener('click', () => {
    const before = [...app.querySelectorAll('.pane')].map((el) => el.getBoundingClientRect().height)
    state.ui[key] = !state.ui[key]
    state.toggled = 'p:' + key
    render(true)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      app.querySelectorAll('.pane').forEach((el, index) => {
        const after = el.getBoundingClientRect().height
        if (before[index] === undefined || Math.abs(before[index] - after) < 1) return
        el.animate(
          [
            { flex: 'none', height: before[index] + 'px' },
            { flex: 'none', height: after + 'px' }
          ],
          { duration: 200, easing: 'ease-out' }
        )
      })
    }
    saveUi()
    if (key === 'actions') startActions()
  })
  head.append(toggleBtn)
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  if (key === 'changes') {
    const expanded = changesExpanded(snapshot)
    actions.append(
      iconBtn(chrome(expanded ? 'chevrons-down-up' : 'chevrons-up-down'), t(expanded ? 'Collapse All' : 'Expand All'), () =>
        setChangesExpanded(snapshot, !expanded)
      ),
      iconBtn(chrome(state.ui.viewMode === 'tree' ? 'list' : 'list-tree'), t(state.ui.viewMode === 'tree' ? 'List view' : 'Tree view'), async () => {
        state.ui.viewMode = state.ui.viewMode === 'tree' ? 'list' : 'tree'
        await saveUi()
        render(true)
      }),
      spinBtn(t('Refresh'), refreshAll, true)
    )
    const viewBtn = iconBtn(chrome('ellipsis'), t('View & Sort'), () => openMenu(viewBtn, viewSortMenu(snapshot)))
    viewBtn.setAttribute('aria-haspopup', 'menu')
    actions.append(viewBtn)
  } else if (key === 'actions') {
    if (state.ui.actions) {
      const expanded = actionsExpanded(snapshot)
      actions.append(
        iconBtn(chrome(expanded ? 'chevrons-down-up' : 'chevrons-up-down'), t(expanded ? 'Collapse All' : 'Expand All'), () =>
          setActionsExpanded(snapshot, !expanded)
        ),
        spinBtn(t('Refresh'), () => loadActions(true))
      )
    }
  } else {
    if (state.ui.branches) {
      for (const [id, label, icon] of TABS) {
        const tab = iconBtn(chrome(icon), t(label), async () => {
          state.ui.tab = id
          await saveUi()
          render(true)
        })
        tab.classList.add('tab')
        tab.classList.toggle('active', state.ui.tab === id)
        tab.setAttribute('aria-pressed', String(state.ui.tab === id))
        actions.append(tab)
      }
    }
    actions.append(spinBtn(t('Refresh repositories'), () => paneLoading('branches', refreshAll), true))
  }
  head.append(actions)
  if (key !== 'changes') {
    const progress = document.createElement('div')
    progress.className = 'pane-progress'
    progress.setAttribute('aria-hidden', 'true')
    wrap.append(progress)
  }
  wrap.append(head)
  if (state.ui[key]) {
    const bodyEl = document.createElement('div')
    bodyEl.className = 'pane-body'
    enter(bodyEl, 'p:' + key)
    bodyEl.append(body(snapshot))
    wrap.append(bodyEl)
  }
  return wrap
}

function sash(key) {
  const el = document.createElement('div')
  el.className = 'sash'
  el.setAttribute('role', 'separator')
  el.setAttribute('aria-orientation', 'horizontal')
  el.setAttribute('aria-label', t(key === 'actions' ? 'Resize GitHub Actions' : 'Resize branches'))
  el.addEventListener('mousedown', (event) => {
    event.preventDefault()
    const startY = event.clientY
    const startH = state.ui[key + 'H']
    el.classList.add('drag')
    const fixed = [...app.querySelectorAll('.pane.open:not(.fill):not(.changes)')]
      .filter((pane) => !pane.classList.contains(key))
      .reduce((sum, pane) => sum + pane.offsetHeight, 0)
    const move = (next) => {
      const max = Math.max(120, app.clientHeight - 80 - fixed)
      state.ui[key + 'H'] = Math.min(max, Math.max(120, startH - (next.clientY - startY)))
      document.documentElement.style.setProperty('--' + key + '-h', state.ui[key + 'H'] + 'px')
    }
    const up = async () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      el.classList.remove('drag')
      await saveUi()
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  })
  return el
}

function sectionCount(snapshot) {
  return shownRepos(snapshot).reduce((sum, repo) => sum + repo.dirty, 0)
}

function shownRepos(snapshot) {
  const hidden = state.ui.hidden || {}
  const mode = state.ui.sortBy || 'path'
  return snapshot.repos
    .filter((repo) => !hidden[repo.path])
    .sort((a, b) => {
      if (mode === 'status') return Number(b.dirty > 0) - Number(a.dirty > 0) || b.dirty - a.dirty || a.name.localeCompare(b.name)
      if (mode === 'name') return a.name.localeCompare(b.name) || a.rel.localeCompare(b.rel)
      return a.rel.localeCompare(b.rel) || a.name.localeCompare(b.name)
    })
}

function viewSortMenu(snapshot) {
  const sort = state.ui.sortBy || 'path'
  const pick = (mode) => async () => {
    state.ui.sortBy = mode
    await saveUi()
    render(true)
  }
  return [
    {
      label: t('Repositories'),
      submenu: () =>
        snapshot.repos.map((repo) => ({
          label: repo.name,
          checked: !state.ui.hidden?.[repo.path],
          action: async () => {
            state.ui.hidden = { ...(state.ui.hidden || {}) }
            if (state.ui.hidden[repo.path]) delete state.ui.hidden[repo.path]
            else state.ui.hidden[repo.path] = true
            await saveUi()
            render(true)
          }
        }))
    },
    '-',
    { label: t('Sort by Name'), checked: sort === 'name', action: pick('name') },
    { label: t('Sort by Path'), checked: sort === 'path', action: pick('path') },
    { label: t('Sort by Status'), checked: sort === 'status', action: pick('status') }
  ]
}

function renderChanges(snapshot) {
  const box = document.createElement('div')
  box.className = 'pane-tree'
  for (const repo of shownRepos(snapshot)) box.append(changeRepo(repo))
  return box
}

function changeRepo(repo) {
  const wrap = document.createElement('div')
  wrap.className = 'repo'
  const open = isOpen('c', repo.path)
  wrap.append(repoHead(repo, open, 'c'))
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'repo-body'
  enter(body, 'c:' + repo.path)
  const error = repo.error || state.repoErrors[repo.path]
  if (error) {
    body.append(empty(t(error)))
    wrap.append(body)
    return wrap
  }
  const detail = state.details[repo.path]
  const banner = detail?.operation ? operationBanner(repo, detail) : null
  if (banner) body.append(banner)
  body.append(commitBox(repo))
  if (!detail) body.append(empty(t('Loading files…')))
  else if (detail.files.length === 0) {
    if (repo.dirty) body.append(empty(t('No changes')))
  } else {
    for (const block of groupBlocks(detail.files)) {
      const key = 'g:' + repo.path + '|' + block.title
      const open = state.ui.open[key] !== false
      const group = document.createElement('div')
      group.className = 'group'
      group.append(groupHead(repo, block, open))
      if (open) group.append(enter(fileList(repo, block.files, 0, true), key))
      body.append(group)
    }
    if (detail.filesMore) body.append(empty(t('{0} more files', detail.filesMore)))
  }
  wrap.append(body)
  return wrap
}

function groupBlocks(files) {
  const merged = []
  for (const [group, title] of GROUPS) {
    const matched = files.filter((file) => file.group === group)
    if (!matched.length) continue
    const last = merged[merged.length - 1]
    if (last && last.title === title) last.files.push(...matched)
    else merged.push({ title, files: matched, group })
  }
  return merged
}

function changesExpanded(snapshot) {
  const repos = shownRepos(snapshot)
  return repos.length > 0 && repos.every((repo) => isOpen('c', repo.path))
}

async function setChangesExpanded(snapshot, open) {
  for (const repo of shownRepos(snapshot)) state.ui.open['c:' + repo.path] = open
  render(true)
  saveUi()
  const missing = open ? shownRepos(snapshot).filter((repo) => !state.details[repo.path]) : []
  if (!missing.length) return
  try {
    await Promise.all(missing.map((repo) => loadRepo(repo.path)))
  } catch (error) {
    state.error = error.message || String(error)
  }
  render(true)
}

function actionRepos(snapshot) {
  if (!state.actions) return []
  const byPath = new Map(state.actions.repos.map((item) => [item.path, item]))
  return shownRepos(snapshot)
    .filter((repo) => byPath.has(repo.path))
    .map((repo) => ({ repo, item: byPath.get(repo.path) }))
}

function actionsExpanded(snapshot) {
  const repos = actionRepos(snapshot)
  return (
    repos.length > 0 &&
    repos.every(
      ({ repo, item }) =>
        state.ui.open['a:' + repo.path] !== false && item.runs.every((run) => isOpen('j', repo.path + '|' + run.id))
    )
  )
}

async function setActionsExpanded(snapshot, open) {
  const targets = actionRepos(snapshot)
  if (!targets.length) return
  const keys = []
  for (const { repo, item } of targets) {
    state.ui.open['a:' + repo.path] = open
    for (const run of item.runs) {
      const key = repo.path + '|' + run.id
      state.ui.open['j:' + key] = open
      if (open) keys.push(key)
    }
  }
  render(true)
  saveUi()
  const missing = keys.filter((key) => !state.jobs[key])
  if (!missing.length) return
  try {
    await paneLoading('actions', () => Promise.all(missing.map((key) => loadJobs(key))))
  } catch (error) {
    state.error = error.message || String(error)
  }
  render(true)
}

function repoHead(repo, open, kind) {
  const head = document.createElement('div')
  head.className = 'repo-head' + (kind === 'b' ? ' branch-repo' : '')
  head.addEventListener('contextmenu', (event) => openContextMenu(event, head, repoMenu(repo)))
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  const name = document.createElement('span')
  name.className = 'repo-name'
  name.textContent = repo.name
  toggleBtn.append(twist(open, kind + ':' + repo.path), iconSpan('repo-icon', chrome('folder-git-2')), name)
  if (kind === 'c') bindRepoRemoteTip(name, repo)
  const repoError = repo.error || state.repoErrors[repo.path]
  if (repoError) {
    const flag = document.createElement('span')
    flag.className = 'repo-error-tag'
    flag.textContent = t('Unavailable')
    flag.title = repoError
    toggleBtn.append(flag)
  }
  if (kind === 'c') {
    const kindLabel = document.createElement('span')
    kindLabel.className = 'scm-kind'
    kindLabel.textContent = 'Git'
    toggleBtn.append(kindLabel)
  }
  if (kind === 'b' && !open && repo.branch) {
    const current = document.createElement('span')
    current.className = 'dir'
    current.textContent = '· ' + repo.branch + (repo.dirty ? '*' : '')
    toggleBtn.append(current)
  }
  toggleBtn.addEventListener('click', () => toggle(kind, repo.path))
  head.append(toggleBtn)
  if (kind === 'c') {
    const cluster = document.createElement('div')
    cluster.className = 'repo-sync'
    const branch = document.createElement('button')
    branch.type = 'button'
    branch.className = 'repo-branch'
    branch.innerHTML = chrome('git-branch')
    const branchName = document.createElement('span')
    branchName.textContent = repo.branch + (repo.dirty ? '*' : '')
    branch.append(branchName)
    branch.setAttribute('aria-haspopup', 'listbox')
    branch.setAttribute('aria-label', t('Checkout to…'))
    bindTip(branch, t('Checkout to…'))
    branch.addEventListener('click', (event) => {
      event.stopPropagation()
      if (!picker.hidden && pickerRepo?.path === repo.path) closePicker()
      else void openBranchPicker(repo, branch)
    })
    cluster.append(branch)
    if (repo.ahead || repo.behind) cluster.append(syncBlocked(repo) ? syncCounts(repo) : syncCountBtn(repo))
    head.append(cluster)
  }
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  const primary = primaryKey(repo)
  if (kind === 'c') {
    const syncBtn = iconBtn(chrome('refresh-cw'), t('Sync {0}', repo.name), () => run(repo.path, 'scm.sync', { path: repo.path }, 120000))
    syncBtn.classList.add('spin')
    if (primary === 'sync') syncBtn.classList.add('primary')
    const stashBtn = iconBtn(chrome('download'), t('Stash All Changes…'), () => askStash(repo, stashBtn))
    stashBtn.disabled = !repo.dirty || Boolean(repo.error || state.repoErrors[repo.path] || commitBlocked(repo))
    actions.append(syncBtn, stashBtn, spinBtn(t('Refresh {0}', repo.name), () => refreshRepo(repo.path), true), moreBtn(repo))
  } else {
    const behind = repo.behind > 0
    if (repo.branch && repo.branch !== 'HEAD' && repo.branch !== '?') {
      actions.append(
        iconBtn(chrome('forward'), t('Checkout {0}', repo.branch), () =>
          run(repo.path, 'scm.checkout', { path: repo.path, branch: repo.branch, kind: 'local' })
        )
      )
    }
    const pullBtn = iconBtn(
      chrome(behind ? 'arrow-down-to-line' : 'cloud-download'),
      t(behind ? 'Pull {0}' : 'Fetch {0}', repo.name),
      () => run(repo.path, behind ? 'scm.pull' : 'scm.fetch', { path: repo.path }, 120000)
    )
    const pushBtn = iconBtn(chrome('arrow-up'), t('Push {0}', repo.name), () =>
      run(repo.path, 'scm.push', { path: repo.path, branch: repo.branch }, 120000)
    )
    pullBtn.classList.add('net')
    pushBtn.classList.add('net')
    if (primary === 'pull') pullBtn.classList.add('primary')
    else if (primary === 'push' || primary === 'publish') pushBtn.classList.add('primary')
    actions.append(pullBtn, pushBtn)
  }
  head.append(actions)
  return head
}

function primaryKey(repo) {
  if (repo.error || state.repoErrors[repo.path]) return ''
  const detail = state.details[repo.path]
  if (commitBlocked(repo)) return ''
  if (repo.dirty) return 'commit'
  if (repo.behind && repo.ahead) return 'sync'
  if (repo.behind) return 'pull'
  if (repo.ahead) return 'push'
  if (!repo.upstream && repo.branch && repo.branch !== 'HEAD' && repo.branch !== '?') {
    const current = detail?.branches?.find((branch) => branch.current)
    if (current?.pushRemote || (detail?.remotes?.length ?? 0) > 0) return 'publish'
  }
  return ''
}

function commitBox(repo) {
  const box = document.createElement('div')
  box.className = 'commit-box'
  const message = document.createElement('textarea')
  message.value = state.messages[repo.path] || ''
  // isEqualNode ignores .value: mirror the draft so patch() swaps the box when it is cleared or generated.
  message.dataset.value = message.value
  message.placeholder = t('Message (⌘↵ to commit on "{0}")', repo.branch)
  message.setAttribute('aria-label', t('Commit message for {0}', repo.name))
  message.addEventListener('input', () => {
    state.messages[repo.path] = message.dataset.value = message.value
  })
  message.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      if (!commitBlocked(repo)) void commit(repo)
    }
  })
  box.append(message)
  if (state.uiChrome?.ai) {
    const ai = document.createElement('button')
    ai.type = 'button'
    const generating = state.generating[repo.path]
    ai.className = 'msg-ai' + (generating ? ' stop' : '')
    ai.innerHTML = chrome(generating ? 'square' : 'sparkles')
    bindTip(ai, generating ? t('Stop generating') : t('Generate commit message for {0}', repo.name))
    ai.addEventListener('click', () =>
      generating ? orca.plugin.request('scm.generateStop', { path: repo.path }) : generate(repo)
    )
    box.append(ai)
  }
  const action = document.createElement('button')
  action.type = 'button'
  action.className = 'commit-btn net'
  const primary = primaryKey(repo)
  const key = 'commit-btn:' + repo.path
  if (primary === 'sync') {
    action.insertAdjacentHTML('beforeend', chrome('git-compare-arrows'))
    action.append(t('Sync Changes') + (repo.behind ? ' ' + repo.behind + '↓' : '') + (repo.ahead ? ' ' + repo.ahead + '↑' : ''))
    pendingClick(action, key, () => run(repo.path, 'scm.sync', { path: repo.path }, 120000))
  } else if (primary === 'pull') {
    action.insertAdjacentHTML('beforeend', chrome('download'))
    action.append(t('Pull Changes') + (repo.behind ? ' ' + repo.behind + '↓' : ''))
    pendingClick(action, key, () => run(repo.path, 'scm.pull', { path: repo.path }, 120000))
  } else if (primary === 'push' || primary === 'publish') {
    action.insertAdjacentHTML('beforeend', chrome('arrow-up'))
    action.append(t(primary === 'publish' ? 'Publish Branch' : 'Push Changes'))
    pendingClick(action, key, () => run(repo.path, 'scm.push', { path: repo.path, branch: repo.branch }, 120000))
  } else {
    action.insertAdjacentHTML('beforeend', chrome('check'))
    action.append(t('Commit'))
    action.disabled = !repo.dirty || commitBlocked(repo)
    pendingClick(action, key, () => commit(repo))
  }
  box.append(action)
  return box
}

const OPERATION_INFO = {
  merge: { label: 'Merge in progress', continueOp: 'continueMerge', abortOp: 'abortMerge', abortLabel: 'Abort merge?' },
  rebase: { label: 'Rebase in progress', continueOp: 'continueRebase', abortOp: 'abortRebase', abortLabel: 'Abort rebase?' },
  'cherry-pick': {
    label: 'Cherry-pick in progress',
    continueOp: 'continueCherryPick',
    abortOp: 'abortCherryPick',
    abortLabel: 'Abort cherry-pick?'
  },
  revert: { label: 'Revert in progress', continueOp: 'continueRevert', abortOp: 'abortRevert', abortLabel: 'Abort revert?' },
  am: { label: 'Apply patch in progress', continueOp: 'continueAm', abortOp: 'abortAm', abortLabel: 'Abort apply?' }
}

function operationInfo(repo, item) {
  if (item.kind !== 'local' || !item.current) return null
  const detail = state.details[repo.path]
  return detail?.operation ? OPERATION_INFO[detail.operation] || null : null
}

function operationBanner(repo, detail) {
  const info = OPERATION_INFO[detail.operation]
  if (!info) return null
  const box = document.createElement('div')
  box.className = 'repo-banner'
  const label = document.createElement('span')
  label.className = 'grow'
  const conflicts = detail.files.filter((file) => file.group === 'conflict').length
  label.textContent = t(info.label) + (conflicts ? ' · ' + t('{0} conflicts', conflicts) : '')
  box.append(label, operationButtons(repo, info, 'head-actions op-actions'))
  return box
}

function operationButtons(repo, info, className = 'row-actions op-actions') {
  const actions = document.createElement('div')
  actions.className = className
  if (info.continueOp) {
    const cont = iconBtn(chrome('play'), t('Continue'), () => run(repo.path, 'scm.op', { path: repo.path, op: info.continueOp }, 120000))
    cont.classList.add('continue')
    actions.append(cont)
  }
  const abort = iconBtn(chrome('ban'), t('Abort'), async () => {
    if (!(await askConfirm(t(info.abortLabel), t('Confirm')))) return
    await run(repo.path, 'scm.op', { path: repo.path, op: info.abortOp }, 120000)
  })
  abort.classList.add('abort')
  actions.append(abort)
  return actions
}

function groupHead(repo, block, open) {
  const head = document.createElement('div')
  head.className = 'group-head'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'grow'
  button.setAttribute('aria-expanded', String(open))
  const title = document.createElement('span')
  title.textContent = t(block.title)
  button.append(twist(open, 'g:' + repo.path + '|' + block.title), title, badge(block.files.length))
  button.addEventListener('click', () => toggle('g', repo.path + '|' + block.title))
  head.append(button)
  if (block.title === 'Changes') {
    const actions = document.createElement('div')
    actions.className = 'head-actions'
    actions.append(
      iconBtn(chrome('undo-2'), t('Discard All Changes'), () => discardAll(repo, block.files)),
      iconBtn(chrome('plus'), t('Stage All Changes'), () => stageAll(repo, block.files))
    )
    head.append(actions)
  }
  return head
}

function fileList(repo, files, depth, actions, uniform) {
  const box = document.createElement('div')
  box.className = 'file-list'
  if (state.ui.viewMode === 'tree') renderTree(box, repo, buildTree(files), depth, actions, uniform)
  else for (const file of files) box.append(fileRow(repo, file, depth, actions, false, uniform))
  return box
}

function renderTree(box, repo, nodes, depth, actions, uniform) {
  for (const node of nodes) {
    if (node.kind === 'file') {
      box.append(fileRow(repo, node.file, depth, actions, true, uniform))
      continue
    }
    const key = 'f:' + repo.path + '|' + node.path
    const open = state.ui.open[key] !== false
    const row = document.createElement('div')
    row.className = 'folder'
    row.style.paddingLeft = uniform
      ? 'calc(var(--indent) + var(--step) * ' + depth + ')'
      : 'calc(var(--indent) + ' + (22 + depth * 12) + 'px)'
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'grow'
    btn.setAttribute('aria-expanded', String(open))
    const icon = iconSpan('folder-icon' + (state.uiChrome?.folder?.lucide ? ' lucide' : ''), (open ? state.uiChrome?.folderOpen : state.uiChrome?.folder)?.svg || chrome('folder'))
    btn.append(twist(open, key), icon, text(node.name))
    btn.addEventListener('click', async () => {
      state.ui.open[key] = !open
      state.toggled = key
      await saveUi()
      render(true)
    })
    row.append(btn)
    box.append(row)
    if (open) {
      const kids = document.createElement('div')
      kids.className = 'folder-body'
      enter(kids, key)
      kids.style.setProperty(
        '--guide-x',
        uniform ? 'calc(var(--indent) + var(--step) * ' + depth + ' + 8px)' : 'calc(var(--indent) + ' + (30 + depth * 12) + 'px)'
      )
      renderTree(kids, repo, node.children, depth + 1, actions, uniform)
      box.append(kids)
    }
  }
}

function fileRow(repo, file, depth, actions, tree, uniform) {
  const row = document.createElement('div')
  row.className = 'file'
  row.style.paddingLeft = uniform
    ? 'calc(var(--indent) + var(--step) * ' + depth + ' + 8px)'
    : 'calc(var(--indent) + ' + ((tree ? 42 : 30) + depth * 12) + 'px)'
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'grow'
  const parts = splitPath(file.path)
  const mapped = file.icon || (file.iconId ? state.details[repo.path]?.icons?.[file.iconId] : null)
  const icon = iconSpan('file-icon' + (mapped?.lucide ? ' lucide' : ''), mapped?.svg || state.uiChrome?.file?.svg || chrome('file'))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = parts.name
  open.append(icon, name)
  if (!tree && parts.dir) {
    const dir = document.createElement('span')
    dir.className = 'dir'
    dir.textContent = parts.dir
    open.append(dir)
  }
  open.title = file.path
  open.addEventListener('click', () => openFile(repo, file.path, actions ? file.group : undefined, file.hash))
  const status = document.createElement('span')
  status.className = 'status ' + file.label
  status.textContent = file.label
  row.append(open, status)
  if (actions) {
    const rowActions = document.createElement('div')
    rowActions.className = 'row-actions'
    const untracked = file.group === 'untracked'
    rowActions.append(
      iconBtn(chrome('undo-2'), t(untracked ? 'Delete {0}' : 'Discard {0}', file.path), () => discardFile(repo, file))
    )
    if (file.group === 'staged') {
      rowActions.append(iconBtn(chrome('minus'), t('Unstage {0}', file.path), () => run(repo.path, 'scm.unstage', { path: repo.path, file: file.path })))
    } else {
      rowActions.append(iconBtn(chrome('plus'), t('Stage {0}', file.path), () => run(repo.path, 'scm.stage', { path: repo.path, file: file.path })))
    }
    row.append(rowActions)
    selectable(row, 'c:' + repo.path + '|' + file.group + '|' + file.path)
    row.addEventListener('contextmenu', (event) => openContextMenu(event, row, fileMenu(repo, file)))
  }
  return row
}

function renderBranches(snapshot) {
  const box = document.createElement('div')
  box.className = 'pane-tree'
  for (const repo of shownRepos(snapshot)) box.append(branchRepo(repo))
  return box
}

function branchRepo(repo) {
  const wrap = document.createElement('div')
  wrap.className = 'repo'
  const open = isOpen('b', repo.path)
  wrap.append(repoHead(repo, open, 'b'))
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'repo-body'
  enter(body, 'b:' + repo.path)
  const error = repo.error || state.repoErrors[repo.path]
  const detail = state.details[repo.path]
  if (error) body.append(empty(t(error)))
  else if (!detail) body.append(empty(t('Loading branches…')))
  else {
    const refs = refsFor(detail, state.ui.tab)
    if (!refs.length) body.append(empty(emptyTab()))
    for (const item of refs) body.append(refBlock(repo, detail, item))
  }
  wrap.append(body)
  return wrap
}

const RUN_ICONS = { passed: 'circle-check', failed: 'circle-x', running: 'loader-circle', cancelled: 'circle-slash', idle: 'circle' }

function actionsBadges() {
  const repos = state.actions?.repos || []
  const failed = repos.filter((repo) => repo.runs[0]?.state === 'failed').length
  const running = repos.reduce((sum, repo) => sum + repo.runs.filter((run) => run.state === 'running').length, 0)
  const out = []
  for (const [count, kind, label] of [[failed, 'failed', '{0} failed'], [running, 'running', '{0} running']]) {
    if (!count) continue
    const el = badge(count)
    el.classList.add(kind)
    el.title = t(label, count)
    out.push(el)
  }
  return out
}

function renderActions(snapshot) {
  const box = document.createElement('div')
  box.className = 'pane-tree'
  const actions = state.actions
  if (state.actionsError) box.append(empty(t(state.actionsError)))
  if (!actions) {
    if (!state.actionsError) box.append(empty(t('Loading runs…')))
    return box
  }
  const blocked = { missing: 'GitHub CLI (gh) is not installed.', unauthenticated: 'Run gh auth login to sign in to GitHub.' }[actions.gh]
  if (blocked) {
    box.append(empty(t(blocked)))
    return box
  }
  const byPath = new Map(actions.repos.map((item) => [item.path, item]))
  const shown = shownRepos(snapshot).filter((repo) => byPath.has(repo.path))
  if (!shown.length) box.append(empty(t('No GitHub repositories in this workspace.')))
  for (const repo of shown) box.append(actionsRepo(repo, byPath.get(repo.path)))
  return box
}

function actionsRepo(repo, item) {
  const wrap = document.createElement('div')
  wrap.className = 'repo'
  const key = 'a:' + repo.path
  const open = state.ui.open[key] !== false
  const head = document.createElement('div')
  head.className = 'repo-head branch-repo'
  const githubActions = () => openUrl('https://github.com/' + item.slug + '/actions')
  head.addEventListener('contextmenu', (event) =>
    openContextMenu(event, head, [
      { label: t('Open on GitHub'), action: githubActions },
      { label: t('Refresh'), action: () => loadActions(true) }
    ])
  )
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  const name = document.createElement('span')
  name.className = 'repo-name'
  name.textContent = repo.name
  const where = document.createElement('span')
  where.className = 'dir'
  where.textContent = item.slug + ' · ' + (item.branch || '?')
  toggleBtn.append(twist(open, key), iconSpan('repo-icon', chrome('folder-git-2')), name, where)
  toggleBtn.addEventListener('click', () => toggle('a', repo.path))
  head.append(toggleBtn)
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  const viewing = state.ui.actionsBranch[repo.path]
  if (viewing) {
    actions.append(
      iconBtn(chrome('x'), t('Show the checked-out branch'), async () => {
        state.ui.actionsBranch = { ...state.ui.actionsBranch }
        delete state.ui.actionsBranch[repo.path]
        await saveUi()
        await loadActions(false)
      })
    )
  }
  actions.append(iconBtn(chrome('external-link'), t('Open on GitHub'), githubActions))
  head.append(actions)
  wrap.append(head)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'repo-body'
  enter(body, key)
  if (item.error) body.append(empty(t(item.error)))
  else if (!item.branch) body.append(empty(t('No branch is checked out.')))
  else if (!item.runs.length) body.append(empty(t('No workflow runs on {0}', item.branch)))
  for (const run of item.runs) body.append(runBlock(item, run))
  wrap.append(body)
  return wrap
}

function runBlock(item, run) {
  const wrap = document.createElement('div')
  wrap.className = 'commit-block'
  const key = item.path + '|' + run.id
  const open = isOpen('j', key)
  const pending = state.runPending[key]
  const row = document.createElement('div')
  row.className = 'commit run ' + (pending ? 'running' : run.state)
  row.style.paddingLeft = 'calc(var(--indent) + var(--step))'
  selectable(row, 'j:' + key)
  row.addEventListener('contextmenu', (event) => openContextMenu(event, row, runMenu(item, run)))
  // Fetch jobs while the pointer rests on the row, so a click usually opens with them already here.
  let prefetch = 0
  row.addEventListener('mouseenter', () => {
    prefetch = setTimeout(() => {
      if (!state.jobs[key]) loadJobs(key).catch(() => {})
    }, 150)
  })
  row.addEventListener('mouseleave', () => clearTimeout(prefetch))
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  toggleBtn.append(twist(open, 'j:' + key), runIcon(pending ? 'running' : run.state))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = run.workflow
  const title = document.createElement('span')
  title.className = 'dir'
  title.textContent = run.title
  toggleBtn.append(name, title)
  const when = document.createElement('span')
  when.className = 'when'
  when.textContent = run.event + (run.createdAt ? ' · ' + ago(run.createdAt) : '')
  toggleBtn.append(when)
  toggleBtn.title = run.workflow + ': ' + run.title
  toggleBtn.addEventListener('click', () => toggle('j', key))
  row.append(toggleBtn)
  const actions = document.createElement('div')
  actions.className = 'row-actions'
  if (!pending && (run.state === 'failed' || run.state === 'cancelled')) {
    actions.append(iconBtn(chrome('rotate-cw'), t('Re-run Failed Jobs'), () => actionOp(item, run, 'rerunFailed')))
  }
  actions.append(iconBtn(chrome('external-link'), t('Open on GitHub'), () => openUrl(run.url)))
  const more = iconBtn(chrome('ellipsis'), t('More Actions…'), () => {
    state.selected = 'j:' + key
    for (const el of app.querySelectorAll('.selected')) el.classList.remove('selected')
    row.classList.add('selected')
    openMenu(more, runMenu(item, run))
  })
  more.setAttribute('aria-haspopup', 'menu')
  actions.append(more)
  row.append(actions)
  wrap.append(row)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'commit-body'
  enter(body, 'j:' + key)
  const jobs = state.jobs[key]
  if (!jobs) body.append(empty(t('Loading jobs…')))
  else if (!jobs.length) body.append(empty(t('No jobs')))
  else for (const job of jobs) body.append(jobRow(job))
  wrap.append(body)
  return wrap
}

function jobRow(job) {
  const row = document.createElement('div')
  row.className = 'commit job ' + job.state
  row.style.paddingLeft = 'calc(var(--indent) + var(--step) * 2 + 20px)'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'grow'
  button.append(runIcon(job.state))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = job.name
  button.append(name)
  if (job.seconds !== null) {
    const took = document.createElement('span')
    took.className = 'when'
    took.textContent = duration(job.seconds)
    button.append(took)
  }
  button.title = t('Open on GitHub')
  button.addEventListener('click', () => openUrl(job.url))
  row.append(button)
  return row
}

function runMenu(item, run) {
  const pending = state.runPending[item.path + '|' + run.id]
  const running = run.state === 'running'
  return [
    {
      label: t('Re-run Failed Jobs'),
      disabled: pending || (run.state !== 'failed' && run.state !== 'cancelled'),
      action: () => actionOp(item, run, 'rerunFailed')
    },
    { label: t('Re-run All Jobs'), disabled: pending || running, action: () => actionOp(item, run, 'rerun') },
    {
      label: t('Cancel Run'),
      disabled: pending || !running,
      action: async () => {
        if (await askConfirm(t('Cancel {0}? Jobs still running will stop.', run.workflow + ' · ' + run.title), t('Confirm'))) {
          await actionOp(item, run, 'cancel')
        }
      }
    },
    '-',
    { label: t('Open on GitHub'), action: () => openUrl(run.url) },
    { label: t('Copy Link'), action: () => copyText(run.url) }
  ]
}

function runIcon(runState) {
  return iconSpan('run-icon ' + runState, chrome(RUN_ICONS[runState] || 'circle'))
}

function duration(seconds) {
  if (seconds < 60) return seconds + 's'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return minutes + 'm ' + (seconds % 60) + 's'
  return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
}

function refsFor(detail, tab) {
  if (tab === 'remote') return detail.remotes.map((item) => ({ ...item, kind: 'remote', current: false, ahead: 0, behind: 0, upstream: null }))
  if (tab === 'tag') return detail.tags.map((item) => ({ ...item, kind: 'tag', current: false, ahead: 0, behind: 0, upstream: null }))
  if (tab === 'stash') {
    return detail.stashes.map((item) => ({
      name: item.name,
      subject: item.subject,
      committedAt: item.committedAt,
      kind: 'stash',
      current: false,
      ahead: 0,
      behind: 0,
      upstream: null
    }))
  }
  return detail.branches.map((item) => ({ ...item, kind: 'local' }))
}

function emptyTab() {
  if (state.ui.tab === 'remote') return t('No remote branches')
  if (state.ui.tab === 'tag') return t('No tags')
  if (state.ui.tab === 'stash') return t('No stashes')
  return t('No branches yet')
}

function refBlock(repo, detail, item) {
  const wrap = document.createElement('div')
  wrap.className = 'ref-block'
  wrap.append(refRow(repo, item))
  const key = refKey(repo, item)
  if (!isOpen('r', key)) return wrap
  const body = document.createElement('div')
  body.className = 'ref-body'
  enter(body, 'r:' + key)
  const tracked = item.kind === 'local' && item.upstream && !item.gone
  if (tracked && item.behind) body.append(rangeBlock(repo, item, 'incoming'))
  if (tracked && item.ahead) body.append(rangeBlock(repo, item, 'outgoing'))
  if (tracked && (item.behind || item.ahead)) {
    const sep = document.createElement('div')
    sep.className = 'range-sep'
    body.append(sep)
  }
  const page = state.commits[key]
  if (!page) body.append(loadingLine(t('Loading commits…')))
  else if (!page.commits.length) body.append(empty(t('No commits')))
  else for (const commit of page.commits) body.append(commitBlock(repo, item, commit))
  if (page?.more) body.append(loadMoreBtn(key))
  wrap.append(body)
  return wrap
}

function rangeBlock(repo, item, range) {
  const group = { kind: range, name: item.name }
  const key = refKey(repo, group)
  const open = isOpen('r', key)
  const incoming = range === 'incoming'
  const remote = item.upstream.split('/')[0]
  const wrap = document.createElement('div')
  wrap.className = 'range-block'
  const row = document.createElement('div')
  row.className = 'commit range ' + range
  row.style.paddingLeft = 'calc(var(--indent) + var(--step) * 2)'
  selectable(row, 'r:' + key)
  row.addEventListener('contextmenu', (event) => openContextMenu(event, row, rangeMenu(repo, item, key)))
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  toggleBtn.append(twist(open, 'r:' + key), iconSpan('commit-icon range-icon', chrome(incoming ? 'cloud-download' : 'cloud-upload')))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = t(incoming ? 'Incoming' : 'Outgoing')
  const dir = document.createElement('span')
  dir.className = 'dir'
  dir.textContent = incoming ? t('{0} commits to pull from {1}', item.behind, remote) : t('{0} commits to push to {1}', item.ahead, remote)
  toggleBtn.append(name, dir)
  toggleBtn.addEventListener('click', () => toggle('r', key))
  row.append(toggleBtn, rangeActions(repo, item, range))
  wrap.append(row)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'range-body'
  enter(body, 'r:' + key)
  const page = state.commits[key]
  if (!page) body.append(loadingLine(t('Loading commits…')))
  else for (const commit of page.commits) body.append(commitBlock(repo, group, commit, 3))
  if (page?.more) body.append(loadMoreBtn(key))
  wrap.append(body)
  return wrap
}

function rangeActions(repo, item, range) {
  const path = repo.path
  const actions = document.createElement('div')
  actions.className = 'row-actions'
  const add = (icon, label, handler) => {
    const button = iconBtn(chrome(icon), label, handler)
    button.classList.add('net')
    actions.append(button)
  }
  if (range === 'incoming') {
    add('cloud-download', t('Fetch {0}', item.name), () => run(path, 'scm.fetch', { path }, 120000))
    if (item.current) add('arrow-down-to-line', t('Pull {0}', item.name), () => run(path, 'scm.pull', { path }, 120000))
    else if (fastForwardable(item)) add('arrow-down-to-line', t('Pull {0}', item.name), gitOp(repo, 'pullBranch', { ref: item.name }))
  } else {
    add('arrow-up', t('Push {0}', item.name), () => run(path, 'scm.push', { path, branch: item.name }, 120000))
    if (item.current) {
      add('chevrons-up', t('Push (force)'), gitOp(repo, 'forcePush', {}, t('Force push {0}? Remote commits missing locally will be lost.', item.name)))
    }
  }
  return actions
}

function rangeMenu(repo, item, key) {
  const open = isOpen('r', key)
  return [
    { label: t('Change Upstream…'), action: askOp(repo, 'setUpstream', t('Upstream branch'), item.upstream, { ref: item.name }) },
    '-',
    { label: t('Collapse'), disabled: !open, action: () => toggle('r', key) },
    { label: t('Expand'), disabled: open, action: () => toggle('r', key) },
    '-',
    { label: t('Refresh'), action: () => refresh(true) }
  ]
}

function loadMoreBtn(key) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'load-more'
  button.textContent = t('Load more')
  button.addEventListener('click', async () => {
    button.disabled = true
    try {
      await paneLoading('branches', () => loadCommits(key, true))
      state.error = ''
    } catch (error) {
      state.error = error.message || String(error)
    }
    render(true)
  })
  return button
}

function refRow(repo, item) {
  const key = refKey(repo, item)
  const open = isOpen('r', key)
  const row = document.createElement('div')
  const info = operationInfo(repo, item)
  row.className =
    'ref' +
    (item.current ? ' current' : '') +
    (item.upstream && !item.gone ? ' tracked' : '') +
    (item.gone ? ' gone' : '') +
    (info ? ' operating' : '') +
    syncState(item)
  row.style.paddingLeft = 'calc(var(--indent) + var(--step))'
  selectable(row, 'r:' + key)
  if (state.picked.has(key)) row.classList.add('selected')
  row.addEventListener('contextmenu', (event) => {
    const picked = pickedRefs(repo)
    openContextMenu(event, row, picked.length > 1 && state.picked.has(key) ? batchMenu(repo, picked) : refMenu(repo, item))
  })
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  const iconName = item.kind === 'tag' ? 'tag' : item.kind === 'stash' ? 'archive' : item.kind === 'remote' ? 'cloud' : 'git-branch'
  toggleBtn.append(twist(open, 'r:' + key), iconSpan('branch-icon', chrome(iconName)))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = item.kind === 'stash' ? item.subject || item.name : item.name + (item.current && repo.dirty ? '*' : '')
  toggleBtn.append(name)
  if (info) {
    const detail = state.details[repo.path]
    const conflicts = detail?.files.filter((file) => file.group === 'conflict').length || 0
    const status = document.createElement('span')
    status.className = 'op-status'
    status.textContent = '!'
    if (conflicts) {
      const count = document.createElement('span')
      count.className = 'op-count'
      count.textContent = ' ' + conflicts
      status.append(count)
    }
    bindTip(status, t(info.label) + (conflicts ? ' · ' + t('{0} conflicts', conflicts) : ''))
    toggleBtn.append(status)
  }
  if (!info && (item.ahead || item.behind)) toggleBtn.append(syncCounts(item))
  const goneTip = item.gone ? t('Upstream {0} was deleted on the remote', item.upstream) : ''
  if (item.gone) toggleBtn.append(goneMark(goneTip))
  const meta = info ? '' : item.upstream ? (item.gone ? '' : '⇄ ') + item.upstream : item.kind === 'stash' ? item.name : ''
  if (meta) {
    const dir = document.createElement('span')
    dir.className = 'dir'
    dir.textContent = meta
    toggleBtn.append(dir)
  }
  if (!info && item.committedAt) {
    const when = document.createElement('span')
    when.className = 'when'
    when.textContent = '• ' + ago(item.committedAt)
    toggleBtn.append(when)
  }
  if (item.gone) toggleBtn.append(goneMark(goneTip, true))
  toggleBtn.addEventListener('mousedown', (event) => {
    if (event.shiftKey) event.preventDefault()
  })
  toggleBtn.addEventListener('click', (event) => {
    if (event.shiftKey || event.metaKey || event.ctrlKey) return pickRef(repo, key, event.shiftKey)
    state.picked.clear()
    void toggle('r', key)
  })
  row.append(toggleBtn)
  if (info) row.append(operationButtons(repo, info))
  else {
    const actions = document.createElement('div')
    actions.className = 'row-actions'
    if (item.kind !== 'stash') {
      const canCheckout = !(item.kind === 'local' && item.current)
      if (canCheckout) {
        actions.append(
          iconBtn(chrome('forward'), t('Checkout {0}', item.name), () =>
            run(repo.path, 'scm.checkout', { path: repo.path, branch: item.name, kind: item.kind })
          )
        )
      }
      if (!item.gone) {
        const action = refSyncAction(repo, item)
        const syncBtn = iconBtn(chrome(action.icon), t(action.label, item.name), action.run)
        syncBtn.classList.add('net')
        actions.append(syncBtn)
      }
    }
    row.append(actions)
  }
  if (item.kind === 'local' && item.current) {
    const mark = iconSpan('current-mark', chrome('circle-target'))
    mark.removeAttribute('aria-hidden')
    mark.setAttribute('role', 'img')
    mark.setAttribute('aria-label', t('Current branch'))
    bindTip(mark, t('Current branch'))
    row.append(mark)
  }
  return row
}

function goneMark(label, end) {
  const mark = iconSpan('gone-mark' + (end ? ' end' : ''), chrome('triangle-alert'))
  mark.removeAttribute('aria-hidden')
  bindTip(mark, label)
  return mark
}

function pickedRefs(repo) {
  const detail = state.details[repo.path]
  return detail ? refsFor(detail, state.ui.tab).filter((item) => state.picked.has(refKey(repo, item))) : []
}

function pickRef(repo, key, range) {
  const detail = state.details[repo.path]
  if (!detail) return
  const keys = refsFor(detail, state.ui.tab).map((item) => refKey(repo, item))
  const anchor = state.selected.startsWith('r:') ? state.selected.slice(2) : ''
  const from = keys.indexOf(anchor)
  state.picked = new Set([...state.picked].filter((picked) => keys.includes(picked)))
  if (range && from >= 0) {
    const to = keys.indexOf(key)
    state.picked = new Set(keys.slice(Math.min(from, to), Math.max(from, to) + 1))
  } else {
    if (!state.picked.size && from >= 0) state.picked.add(anchor)
    if (state.picked.has(key)) state.picked.delete(key)
    else state.picked.add(key)
    state.selected = 'r:' + key
  }
  render(true)
}

document.addEventListener('pointerdown', (event) => {
  if (!state.selected || menuContains(event.target) || confirmEl.contains(event.target)) return
  if (state.selected.startsWith('c:')) {
    if (event.target.closest?.('.file.selected')) return
    state.selected = ''
    for (const el of app.querySelectorAll('.file.selected')) el.classList.remove('selected')
  } else if (state.selected.startsWith('j:')) {
    if (event.target.closest?.('.commit.run.selected')) return
    state.selected = ''
    for (const el of app.querySelectorAll('.commit.run.selected')) el.classList.remove('selected')
  }
})

function selectable(row, key) {
  if (state.selected === key) row.classList.add('selected')
  row.addEventListener('contextmenu', () => {
    if (state.picked.size > 1 && state.picked.has(key.slice(2))) return
    state.picked.clear()
    state.selected = key
    for (const el of app.querySelectorAll('.selected')) el.classList.remove('selected')
    row.classList.add('selected')
  })
}

function refSyncAction(repo, item) {
  const path = repo.path
  const current = item.kind === 'local' && item.current
  if (current && item.behind && item.ahead) return { icon: 'refresh-cw', label: 'Sync {0}', run: () => run(path, 'scm.sync', { path }, 120000) }
  if (current && item.behind) return { icon: 'arrow-down-to-line', label: 'Pull {0}', run: () => run(path, 'scm.pull', { path }, 120000) }
  if (current && item.ahead) return { icon: 'arrow-up', label: 'Push {0}', run: () => run(path, 'scm.push', { path, branch: item.name }, 120000) }
  if (fastForwardable(item) && item.behind) return { icon: 'arrow-down-to-line', label: 'Pull {0}', run: gitOp(repo, 'pullBranch', { ref: item.name }) }
  return { icon: 'cloud-download', label: 'Fetch {0}', run: fetchRef(repo, item) }
}

// A branch that is not checked out can only be updated by fetching its upstream straight into it (fast-forward only).
function fastForwardable(item) {
  return item.kind === 'local' && !item.current && Boolean(item.upstream) && !item.gone && !item.ahead
}

function fetchRef(repo, item) {
  return fastForwardable(item) ? gitOp(repo, 'pullBranch', { ref: item.name }) : () => run(repo.path, 'scm.fetch', { path: repo.path }, 120000)
}

function canPull(item) {
  return item.kind === 'local' && Boolean(item.upstream) && !item.gone && (item.current || !item.ahead)
}

function commitBlock(repo, item, commit, depth = 2) {
  const wrap = document.createElement('div')
  const key = refKey(repo, item) + '|' + commit.hash
  const open = isOpen('k', key)
  const row = document.createElement('div')
  row.className = 'commit'
  row.style.paddingLeft = `calc(var(--indent) + var(--step) * ${depth})`
  selectable(row, 'k:' + key)
  bindCard(row, repo, commit)
  row.addEventListener('contextmenu', (event) => openContextMenu(event, row, commitMenu(repo, commit)))
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  toggleBtn.append(twist(open, 'k:' + key), iconSpan('commit-icon', chrome('git-commit-horizontal')))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = commit.subject || commit.hash.slice(0, 7)
  toggleBtn.append(name)
  const hash = document.createElement('span')
  hash.className = 'dir'
  hash.textContent = commit.hash.startsWith('stash@') ? commit.hash : commit.hash.slice(0, 7)
  toggleBtn.append(hash)
  if (commit.committedAt) {
    const when = document.createElement('span')
    when.className = 'when'
    when.textContent = '· ' + ago(commit.committedAt)
    toggleBtn.append(when)
  }
  toggleBtn.addEventListener('click', () => toggle('k', key))
  row.append(toggleBtn)
  wrap.className = 'commit-block'
  wrap.append(row)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'commit-body'
  enter(body, 'k:' + key)
  const files = state.files[key]
  if (!files) body.append(loadingLine(t('Loading files…')))
  else if (!files.length) body.append(empty(t('No files')))
  else body.append(fileList(repo, files.map((file) => ({ ...file, hash: commit.hash })), depth + 1, false, true))
  wrap.append(body)
  return wrap
}

function actionGroups(repo, files) {
  const groups = [...new Set(files.map((file) => file.group))]
  if (state.details[repo.path]?.filesMore && (groups.includes('changes') || groups.includes('untracked') || groups.length === 0)) {
    return ['changes', 'untracked']
  }
  return groups
}

async function stageAll(repo, files) {
  await run(repo.path, 'scm.stageAll', { path: repo.path, groups: actionGroups(repo, files) })
}

async function discardFile(repo, file) {
  const untracked = file.group === 'untracked'
  const ok = await askConfirm(
    t(untracked ? 'Delete {0}? This cannot be undone.' : 'Discard changes in {0}? This cannot be undone.', file.path),
    t(untracked ? 'Delete File' : 'Discard Changes')
  )
  if (!ok) return
  await run(repo.path, 'scm.discard', { path: repo.path, file: file.path, group: file.group })
}

async function discardAll(repo, files) {
  const untracked = files.some((file) => file.group === 'untracked')
  const changed = files.some((file) => file.group !== 'untracked')
  const message = untracked && changed
    ? 'Discard changes and delete untracked files? This cannot be undone.'
    : untracked
      ? 'Delete all untracked files? This cannot be undone.'
      : 'Discard all changes? This cannot be undone.'
  if (!(await askConfirm(t(message), t(untracked && !changed ? 'Delete File' : 'Discard Changes')))) return
  await run(repo.path, 'scm.discardAll', { path: repo.path, groups: actionGroups(repo, files) })
}

function commitBlocked(repo) {
  const detail = state.details[repo.path]
  return !!(detail?.operation || detail?.files?.some((file) => file.group === 'conflict'))
}

async function commit(repo) {
  if (commitBlocked(repo)) return
  await run(repo.path, 'scm.commit', { path: repo.path, message: state.messages[repo.path] || '' })
  if (!state.error) state.messages[repo.path] = ''
}

async function generate(repo) {
  state.generating[repo.path] = true
  render(true)
  try {
    const result = await orca.plugin.request('scm.generate', { path: repo.path }, { timeoutMs: 120000 })
    state.messages[repo.path] = result.message
    state.error = ''
  } catch (error) {
    const message = error.message || String(error)
    state.error = message.includes('Commit message generation stopped.') ? '' : message
  } finally {
    delete state.generating[repo.path]
    render(true)
  }
}

async function openFile(repo, file, group, hash) {
  try {
    await orca.plugin.request('scm.open', { path: repo.path, file, ...(group && { group }), ...(hash && { hash }) })
  } catch (error) {
    state.error = error.message || String(error)
    render(true)
  }
}

const tip = document.getElementById('tip')

function bindRepoRemoteTip(el, repo) {
  let seq = 0
  const show = async () => {
    const token = ++seq
    let url = state.details[repo.path]?.remoteUrl
    if (url === undefined) {
      try {
        await loadRepo(repo.path)
      } catch {
        return
      }
      url = state.details[repo.path]?.remoteUrl
    }
    if (token !== seq || !el.isConnected) return
    showTip(el, url || t('No remote'))
  }
  const hide = () => {
    seq++
    hideTip()
  }
  el.addEventListener('mouseenter', () => {
    const token = ++seq
    setTimeout(() => token === seq && el.isConnected && void show(), 2000)
  })
  el.addEventListener('focus', () => void show())
  el.addEventListener('mouseleave', hide)
  el.addEventListener('blur', hide)
}

function bindTip(button, label) {
  button.setAttribute('aria-label', label)
  const show = () => showTip(button, label)
  button.addEventListener('mouseenter', show)
  button.addEventListener('focus', show)
  button.addEventListener('mouseleave', hideTip)
  button.addEventListener('blur', hideTip)
}

let tipAnchor = null

function showTip(anchor, label) {
  if (!menu.hidden || !picker.hidden || !confirmEl.hidden) return
  tipAnchor = anchor
  tip.hidden = false
  tip.textContent = label
  place(tip, anchor.getBoundingClientRect())
}

function place(el, box) {
  const width = el.offsetWidth
  const height = el.offsetHeight
  const left = Math.max(4, Math.min(box.right - width, window.innerWidth - width - 4))
  let top = box.bottom + 4
  if (top + height > window.innerHeight - 4) top = Math.max(4, box.top - height - 4)
  el.style.left = left + 'px'
  el.style.top = top + 'px'
}

function hideTip() {
  tipAnchor = null
  tip.hidden = true
}

const CARD_DELAY_MS = 600
const card = document.getElementById('card')
let cardCache = {}
let cardTimer = 0
let cardFor = ''

function bindCard(row, repo, commit) {
  row.addEventListener('mouseenter', () => {
    clearTimeout(cardTimer)
    cardTimer = setTimeout(() => showCard(row, repo, commit), card.hidden ? CARD_DELAY_MS : 0)
  })
  row.addEventListener('mouseleave', leaveCard)
}

function leaveCard() {
  clearTimeout(cardTimer)
  cardTimer = setTimeout(hideCard, 200)
}

function hideCard() {
  clearTimeout(cardTimer)
  cardFor = ''
  card.hidden = true
}

document.addEventListener('contextmenu', hideCard, true)
card.addEventListener('mouseenter', () => clearTimeout(cardTimer))
card.addEventListener('mouseleave', leaveCard)

async function showCard(row, repo, commit) {
  if (!menu.hidden || !row.isConnected) return
  const key = repo.path + '|' + commit.hash
  cardFor = key
  try {
    if (!cardCache[key]) cardCache[key] = await orca.plugin.request('scm.commitInfo', { path: repo.path, hash: commit.hash })
  } catch {
    return
  }
  if (cardFor !== key || !row.matches(':hover')) return
  hideTip()
  fillCard(cardCache[key], commit.hash.startsWith('stash@') ? commit.hash : '')
  card.hidden = false
  const box = row.getBoundingClientRect()
  const left = Math.max(4, Math.min(pointerX - 16, window.innerWidth - card.offsetWidth - 4))
  let top = box.bottom + 2
  if (top + card.offsetHeight > window.innerHeight - 4) top = Math.max(4, box.top - card.offsetHeight - 2)
  card.style.left = left + 'px'
  card.style.top = top + 'px'
}

let pointerX = 0
document.addEventListener('mousemove', (event) => (pointerX = event.clientX), { passive: true })

function fillCard(info, stash) {
  const line = (className, ...parts) => {
    const el = document.createElement('div')
    el.className = className
    el.append(...parts)
    return el
  }
  const span = (className, text) => {
    const el = document.createElement('span')
    el.className = className
    el.textContent = text
    return el
  }
  const date = info.committedAt ? new Date(info.committedAt) : null
  const when = date ? ago(info.committedAt) + ' (' + date.toLocaleString(LOCALE, { dateStyle: 'long', timeStyle: 'short' }) + ')' : ''
  const author = span('card-author', info.author)
  author.title = info.email
  const files = info.added + info.modified + info.deleted
  card.replaceChildren(
    line('card-head', author, span('muted', when)),
    line(
      'card-stats',
      span('card-hash', stash || info.hash.slice(0, 7)),
      span('ahead', '+' + info.added),
      span('muted', '~' + info.modified),
      span('behind', '-' + info.deleted),
      span('muted', t('{0} files', files)),
      span('ahead', t('{0} additions', info.insertions)),
      span('behind', t('{0} deletions', info.deletions))
    ),
    line('card-message', info.message)
  )
  if (info.refs.length) card.append(line('card-refs', ...info.refs.map((ref) => span('card-ref', ref))))
}

document.addEventListener('scroll', (event) => {
  hideTip()
  hideCard()
  if (!menuContains(event.target)) closeMenu(false)
  if (!picker.hidden && !picker.contains(event.target)) closePicker()
}, true)

const menu = document.getElementById('menu')
const picker = document.getElementById('picker')
let pickerRepo = null
let pickerAnchor = null
let pickerQuery = ''
let menuAnchor = null
let menuBox = null
let menuAnswer = null
let flyouts = []
let hoverTimer = 0
let submenuSeq = 0

function menuContains(node) {
  return menu.contains(node) || flyouts.some((fly) => fly.el.contains(node))
}

function menuDepth(host) {
  if (host === menu) return 0
  return flyouts.findIndex((fly) => fly.el === host) + 1
}

function closeFlyouts(keep) {
  submenuSeq++
  clearTimeout(hoverTimer)
  hoverTimer = 0
  while (flyouts.length > keep) {
    const fly = flyouts.pop()
    fly.from.classList.remove('open')
    fly.from.setAttribute('aria-expanded', 'false')
    fly.el.remove()
  }
}

function moreBtn(repo) {
  const button = iconBtn(chrome('ellipsis'), t('More Actions…'), () => openMenu(button, repoMenu(repo)))
  button.setAttribute('aria-haspopup', 'menu')
  return button
}

function openContextMenu(event, anchor, items) {
  event.preventDefault()
  event.stopPropagation()
  const atPointer = event.clientX || event.clientY
  openMenu(anchor, items, atPointer ? new DOMRect(event.clientX, event.clientY, 0, 0) : anchor.getBoundingClientRect())
}

function gitOp(repo, op, extra, warning) {
  return async () => {
    if (warning && !(await askConfirm(warning, t('Confirm')))) return
    await run(repo.path, 'scm.op', { path: repo.path, op, ...extra }, 120000)
  }
}

function askStash(repo, anchor) {
  menuAnchor = anchor
  menuBox = anchor.getBoundingClientRect()
  return askOp(repo, 'stash', t('Stash message (optional)'), '', {}, true)()
}

function askOp(repo, op, label, value, extra, optional) {
  return async () => {
    const name = await askText(label, value, optional)
    if (name !== null) await gitOp(repo, op, { ...extra, name })()
  }
}

function repoMenu(repo) {
  const detail = state.details[repo.path]
  const unstaged = (detail?.files || []).filter((file) => file.group === 'changes' || file.group === 'untracked')
  const canStage = unstaged.length > 0 || Boolean(detail?.filesMore)
  const remote = (request, extra) => () => run(repo.path, request, { path: repo.path, ...extra }, 120000)
  return [
    { label: t('Fetch'), action: remote('scm.fetch') },
    { label: t('Pull'), action: remote('scm.pull') },
    { label: t('Push'), action: remote('scm.push', { branch: repo.branch }) },
    { label: t('Push (force)'), action: gitOp(repo, 'forcePush', {}, t('Force push {0}? Remote commits missing locally will be lost.', repo.branch)) },
    { label: t('Sync'), action: remote('scm.sync') },
    { label: t('Checkout to…'), submenu: () => checkoutMenu(repo) },
    '-',
    { label: t('Commit'), disabled: !repo.dirty, action: () => commit(repo) },
    { label: t('Stage All Changes'), disabled: !canStage, action: () => stageAll(repo, unstaged) },
    { label: t('Discard All Changes'), disabled: !canStage, action: () => discardAll(repo, unstaged) },
    '-',
    { label: t('Stash All Changes…'), disabled: !repo.dirty, action: askOp(repo, 'stash', t('Stash message (optional)'), '', {}, true) },
    { label: t('Apply / Pop a Stash…'), submenu: () => stashMenu(repo) },
    '-',
    { label: t('Refresh'), action: () => refresh(true) },
    '-',
    { label: t('Copy'), action: () => copyText(repo.name) }
  ]
}

const REVEAL_LABEL = /Mac/.test(navigator.userAgent) ? 'Reveal in Finder' : /Windows/.test(navigator.userAgent) ? 'Reveal in File Explorer' : 'Open Containing Folder'

function fileMenu(repo, file) {
  const input = { path: repo.path, file: file.path }
  const fail = (error) => {
    state.error = error.message || String(error)
    render(true)
  }
  const rel = repo.rel === '.' ? file.path : repo.rel.replaceAll('\\', '/') + '/' + file.path
  return [
    { label: t('Open Changes'), action: () => openFile(repo, file.path, file.group) },
    { label: t('Open File'), disabled: file.label === 'D', action: () => openFile(repo, file.path) },
    '-',
    { label: t(file.group === 'untracked' ? 'Delete File' : 'Discard Changes'), action: () => discardFile(repo, file) },
    file.group === 'staged'
      ? { label: t('Unstage Changes'), action: () => run(repo.path, 'scm.unstage', input) }
      : { label: t('Stage Changes'), action: () => run(repo.path, 'scm.stage', input) },
    { label: t('Stash Changes…'), action: askOp(repo, 'stashFile', t('Stash message (optional)'), '', { ref: file.path }, true) },
    { label: t('Add to .gitignore'), action: gitOp(repo, 'ignoreFile', { ref: file.path }) },
    '-',
    { label: t(REVEAL_LABEL), action: () => orca.plugin.request('scm.reveal', input).catch(fail) },
    '-',
    {
      label: t('Copy Changes (Patch)'),
      action: () => orca.plugin.request('scm.patch', { ...input, group: file.group }).then(({ patch }) => copyText(patch), fail)
    },
    { label: t('Copy Relative Path'), action: () => copyText(rel) }
  ]
}

async function stashMenu(repo) {
  if (!state.details[repo.path]) await loadRepo(repo.path)
  const stashes = state.details[repo.path].stashes
  if (!stashes.length) return [{ label: t('No stashes'), disabled: true }]
  return stashes.map((stash) => ({
    label: stash.subject || stash.name,
    icon: 'archive',
    submenu: async () => stashActions(repo, stash.name)
  }))
}

function stashActions(repo, ref) {
  return [
    { label: t('Apply Stash'), action: gitOp(repo, 'stashApply', { ref }, t('Apply {0}?', ref)) },
    { label: t('Pop Stash'), action: gitOp(repo, 'stashPop', { ref }, t('Pop {0}? The stash will be applied and dropped.', ref)) },
    { label: t('Drop Stash'), action: gitOp(repo, 'stashDrop', { ref }, t('Drop {0}? This cannot be undone.', ref)) }
  ]
}

function refMenu(repo, item) {
  if (item.kind === 'stash') return stashActions(repo, item.name)
  const ref = item.name
  const local = item.kind === 'local'
  const other = !(local && item.current)
  const checkout = () => run(repo.path, 'scm.checkout', { path: repo.path, branch: ref, kind: item.kind })
  const items = [
    other && { label: t('Switch to Branch'), action: checkout },
    local && { label: t('Pull'), disabled: !item.current && !canPull(item), action: gitOp(repo, 'pullBranch', { ref }) },
    { label: t('Fetch'), action: fetchRef(repo, item) },
    local && { label: t('Change Upstream…'), action: askOp(repo, 'setUpstream', t('Upstream branch'), item.upstream || 'origin/' + ref, { ref }) },
    '-',
    other && { label: t('Merge Branch into Current Branch'), action: gitOp(repo, 'merge', { ref }, t('Merge {0} into the current branch?', ref)) },
    other && { label: t('Rebase Current Branch onto Branch'), action: gitOp(repo, 'rebase', { ref }, t('Rebase the current branch onto {0}?', ref)) },
    other && { label: t('Reset Current Branch to Tip'), action: gitOp(repo, 'reset', { ref }, t('Reset the current branch to {0}? Working tree changes are kept.', ref)) },
    '-',
    local && { label: t('Rename Branch…'), action: askOp(repo, 'renameBranch', t('Branch name'), ref, { ref }) },
    local && other && { label: t('Delete Branch'), action: () => deleteBranches(repo, [ref]) },
    item.kind === 'tag' && { label: t('Delete Tag'), action: gitOp(repo, 'deleteTag', { ref }, t('Delete tag {0}? This cannot be undone.', ref)) },
    '-',
    { label: t('Create Branch…'), action: askOp(repo, 'createBranch', t('New branch name'), '', { ref }) },
    item.kind !== 'tag' && { label: t('Create Tag…'), action: askOp(repo, 'createTag', t('Tag name'), '', { ref }) },
    item.kind !== 'tag' && '-',
    item.kind !== 'tag' && { label: t('View Actions'), action: () => viewActions(repo, item) },
    '-',
    { label: t('Copy'), action: () => copyText(ref) }
  ].filter(Boolean)
  return items.filter((entry, index) => entry !== '-' || (index > 0 && index < items.length - 1 && items[index + 1] !== '-'))
}

function batchMenu(repo, items) {
  const names = (list) => list.map((item) => item.name)
  const refs = names(items)
  const kind = items[0].kind
  const batch = (op, list, warning) => async () => {
    await gitOp(repo, op, { refs: names(list) }, warning)()
    state.picked.clear()
    render(true)
  }
  const pullable = items.filter(canPull)
  const deletable = items.filter((item) => !item.current)
  const fetch = { label: t('Fetch'), action: () => run(repo.path, 'scm.fetch', { path: repo.path }, 120000) }
  const copy = { label: t('Copy'), action: () => copyText(refs.join('\n')) }
  if (kind === 'stash') return [{ label: t('Drop Stashes…'), action: batch('stashDrop', items, t('Drop {0} stashes? This cannot be undone.', items.length)) }]
  if (kind === 'tag') return [{ label: t('Delete Tags…'), action: batch('deleteTag', items, t('Delete {0} tags? This cannot be undone.', items.length)) }, '-', copy]
  if (kind === 'remote') return [fetch, '-', copy]
  return [
    { label: t('Pull'), disabled: !pullable.length, action: batch('pullBranch', pullable) },
    fetch,
    '-',
    {
      label: t('Delete Branches…'),
      disabled: !deletable.length,
      action: async () => {
        await deleteBranches(repo, names(deletable))
        state.picked.clear()
        render(true)
      }
    },
    '-',
    copy
  ]
}

async function deleteBranches(repo, refs) {
  const message = refs.length === 1 ? t('Delete branch {0}? This cannot be undone.', refs[0]) : t('Delete {0} branches? This cannot be undone.', refs.length)
  if (!(await askConfirm(message, t('Confirm')))) return
  await run(repo.path, 'scm.op', { path: repo.path, op: 'deleteBranch', refs }, 120000)
  const left = refs.filter((ref) => state.details[repo.path]?.branches.some((branch) => branch.name === ref))
  if (!left.length) return
  const force = t('{0} could not be deleted, usually because it is not fully merged. Force delete? Its unmerged commits will be lost.', left.join(', '))
  if (!(await askConfirm(force, t('Force Delete')))) return
  await run(repo.path, 'scm.op', { path: repo.path, op: 'forceDeleteBranch', refs: left }, 120000)
}

function commitMenu(repo, commit) {
  if (commit.hash.startsWith('stash@')) return stashActions(repo, commit.hash)
  const ref = commit.hash
  const short = ref.slice(0, 7)
  return [
    { label: t('Revert Commit…'), action: gitOp(repo, 'revert', { ref }, t('Revert commit {0}? A new commit will undo those changes.', short)) },
    { label: t('Reset Current Branch to Here…'), action: gitOp(repo, 'reset', { ref }, t('Reset the current branch to {0}? Working tree changes are kept.', short)) },
    { label: t('Rebase Current Branch onto Here…'), action: gitOp(repo, 'rebase', { ref }, t('Rebase the current branch onto {0}?', short)) },
    {
      label: t('Checkout Commit…'),
      action: async () => {
        if (!(await askConfirm(t('Check out {0}? HEAD will be detached.', short), t('Confirm')))) return
        await run(repo.path, 'scm.checkout', { path: repo.path, branch: ref, kind: 'tag' })
      }
    },
    '-',
    { label: t('Create Branch…'), action: askOp(repo, 'createBranch', t('New branch name'), '', { ref }) },
    orca.files && { label: t('Create Patch…'), action: () => savePatch(repo, ref) },
    { label: t('Create Tag…'), action: askOp(repo, 'createTag', t('Tag name'), '', { ref }) },
    '-',
    { label: t('Refresh'), action: () => refresh(true) },
    '-',
    { label: t('Copy'), action: () => copyText(commit.subject || commit.hash) },
    { label: t('Copy SHA'), action: () => copyText(commit.hash) },
    { label: t('Copy Message'), action: () => copyCommitMessage(repo, commit.hash) }
  ].filter(Boolean)
}

async function copyText(value) {
  try {
    await orca.plugin.request('scm.copy', { text: String(value ?? '') })
  } catch {
    state.error = t('Could not copy.')
    render(true)
  }
}

async function copyCommitMessage(repo, hash) {
  const key = repo.path + '|' + hash
  try {
    if (!cardCache[key]) cardCache[key] = await orca.plugin.request('scm.commitInfo', { path: repo.path, hash })
    await copyText(cardCache[key].message)
  } catch (error) {
    state.error = error.message || String(error)
    render(true)
  }
}

async function savePatch(repo, hash) {
  try {
    const { patch } = await orca.plugin.request('scm.patch', { path: repo.path, hash })
    await orca.files.saveAs({ suggestedName: hash.slice(0, 7) + '.patch', mimeType: 'text/x-diff', data: patch })
  } catch (error) {
    state.error = error.message || String(error)
    render(true)
  }
}

function askConfirm(message, okLabel) {
  return new Promise((resolve) => {
    closeMenu(false)
    closePicker()
    confirmAnswer?.(false)
    const box = document.createElement('div')
    box.className = 'confirm-box'
    box.setAttribute('role', 'alertdialog')
    box.setAttribute('aria-modal', 'true')
    const icon = document.createElement('span')
    icon.className = 'confirm-icon'
    icon.innerHTML = chrome('triangle-alert')
    icon.setAttribute('aria-hidden', 'true')
    const text = document.createElement('p')
    text.className = 'confirm-text'
    text.id = 'confirm-text'
    text.textContent = message
    box.setAttribute('aria-labelledby', 'confirm-text')
    const actions = document.createElement('div')
    actions.className = 'confirm-actions'
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'confirm-cancel'
    cancel.textContent = t('Cancel')
    const ok = document.createElement('button')
    ok.type = 'button'
    ok.className = 'confirm-ok'
    ok.textContent = okLabel || t('Confirm')
    cancel.addEventListener('click', () => closeConfirm(false))
    ok.addEventListener('click', () => closeConfirm(true))
    actions.append(cancel, ok)
    box.append(icon, text, actions)
    confirmEl.replaceChildren(box)
    confirmEl.hidden = false
    confirmAnswer = resolve
    cancel.focus()
  })
}

function closeConfirm(ok) {
  if (confirmEl.hidden) return
  confirmEl.hidden = true
  confirmEl.replaceChildren()
  const resolve = confirmAnswer
  confirmAnswer = null
  resolve?.(!!ok)
}

function askText(label, value, optional) {
  return new Promise((resolve) => {
    const caption = document.createElement('div')
    caption.className = 'menu-caption'
    caption.textContent = label
    const input = document.createElement('input')
    input.className = 'menu-input'
    input.value = value
    input.setAttribute('aria-label', label)
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || (!optional && !input.value.trim())) return
      event.preventDefault()
      menuAnswer = null
      closeMenu(true)
      resolve(input.value.trim())
    })
    showMenu(menu, [caption, input])
    menuAnswer = resolve
    input.focus()
    input.select()
  })
}

async function checkoutMenu(repo) {
  if (!state.details[repo.path]) await loadRepo(repo.path)
  const detail = state.details[repo.path]
  const item = (name, kind) => ({
    label: name,
    icon: kind === 'remote' ? 'cloud' : 'git-branch',
    action: () => run(repo.path, 'scm.checkout', { path: repo.path, branch: name, kind })
  })
  const locals = detail.branches.filter((branch) => !branch.current).map((branch) => item(branch.name, 'local'))
  const remotes = detail.remotes.map((ref) => item(ref.name, 'remote'))
  const items = [...locals, ...(locals.length && remotes.length ? ['-'] : []), ...remotes]
  return items.length ? items : [{ label: t('No branches yet'), disabled: true }]
}

function pickerRows(detail) {
  const query = pickerQuery.trim().toLowerCase()
  const rows = [
    ...detail.branches.map((branch) => ({ name: branch.name, kind: 'local', current: branch.current, committedAt: branch.committedAt })),
    ...detail.remotes.map((ref) => ({ name: ref.name, kind: 'remote', current: false, committedAt: ref.committedAt }))
  ]
  return query ? rows.filter((row) => row.name.toLowerCase().includes(query)) : rows
}

function fillPicker() {
  const detail = state.details[pickerRepo.path]
  const list = picker.querySelector('.picker-list')
  const rows = pickerRows(detail)
  list.replaceChildren()
  if (!rows.length) {
    const emptyRow = document.createElement('p')
    emptyRow.className = 'picker-empty'
    emptyRow.textContent = t(detail.branches.length || detail.remotes.length ? 'No matching branches' : 'No branches yet')
    list.append(emptyRow)
    return
  }
  for (const row of rows) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'picker-item' + (row.current ? ' active' : '')
    button.setAttribute('role', 'option')
    button.setAttribute('aria-selected', String(!!row.current))
    if (row.current) button.insertAdjacentHTML('beforeend', chrome('check'))
    else {
      const pad = document.createElement('span')
      pad.className = 'picker-check'
      button.append(pad)
    }
    button.insertAdjacentHTML('beforeend', chrome(row.kind === 'remote' ? 'cloud' : 'git-branch'))
    const name = document.createElement('span')
    name.className = 'picker-name'
    name.textContent = row.name
    button.append(name)
    const meta = document.createElement('span')
    meta.className = 'picker-meta'
    meta.textContent = (row.committedAt ? ago(row.committedAt) + ' · ' : '') + t(row.kind === 'remote' ? 'Remote' : 'Local')
    button.append(meta)
    button.addEventListener('click', () => {
      const repo = pickerRepo
      closePicker()
      if (!row.current) void run(repo.path, 'scm.checkout', { path: repo.path, branch: row.name, kind: row.kind })
    })
    list.append(button)
  }
}

function placePicker() {
  const box = pickerAnchor.getBoundingClientRect()
  const width = picker.offsetWidth
  const height = picker.offsetHeight
  const left = Math.max(4, Math.min(box.right - width, window.innerWidth - width - 4))
  let top = box.bottom + 4
  if (top + height > window.innerHeight - 4) top = Math.max(4, box.top - height - 4)
  picker.style.left = left + 'px'
  picker.style.top = top + 'px'
}

async function openBranchPicker(repo, anchor) {
  closeMenu(false)
  pickerRepo = repo
  pickerAnchor = anchor
  pickerQuery = ''
  try {
    if (!state.details[repo.path]) await loadRepo(repo.path)
  } catch (error) {
    state.error = error.message || String(error)
    return render(true)
  }
  if (pickerRepo !== repo) return
  const input = document.createElement('input')
  input.className = 'picker-input'
  input.placeholder = t('Select a branch to checkout')
  input.setAttribute('aria-label', t('Select a branch to checkout'))
  input.addEventListener('input', () => {
    pickerQuery = input.value
    fillPicker()
    placePicker()
  })
  const list = document.createElement('div')
  list.className = 'picker-list'
  list.setAttribute('role', 'listbox')
  picker.replaceChildren(input, list)
  picker.hidden = false
  anchor.setAttribute('aria-expanded', 'true')
  fillPicker()
  placePicker()
  input.focus()
}

function closePicker() {
  if (picker.hidden) return
  picker.hidden = true
  picker.replaceChildren()
  pickerAnchor?.setAttribute('aria-expanded', 'false')
  pickerRepo = null
  pickerAnchor = null
  pickerQuery = ''
}

function openMenu(anchor, items, box = anchor.getBoundingClientRect()) {
  menuAnchor = anchor
  menuBox = box
  showItems(items)
}

function showItems(items) {
  fillMenu(menu, items)
  menu.querySelector('button:not([disabled])')?.focus()
}

function fillMenu(host, items) {
  showMenu(host, items.map((item) => menuEntry(host, item)))
}

function showMenu(host, nodes) {
  hideTip()
  if (host === menu) {
    submenuSeq++
    closeFlyouts(0)
    menuAnswer?.(null)
    menuAnswer = null
  }
  host.replaceChildren(...nodes)
  host.hidden = false
  if (host === menu) place(menu, menuBox)
}

function placeFlyout(el, button) {
  const parent = button.closest('.menu').getBoundingClientRect()
  const item = button.getBoundingClientRect()
  const width = el.offsetWidth
  const height = el.offsetHeight
  let left = parent.right - 2
  if (left + width > window.innerWidth - 4) left = parent.left - width + 2
  left = Math.max(4, Math.min(left, window.innerWidth - width - 4))
  let top = item.top - 4
  if (top + height > window.innerHeight - 4) top = Math.max(4, window.innerHeight - height - 4)
  el.style.left = left + 'px'
  el.style.top = top + 'px'
}

async function openSubmenu(button, item, host, focusChild) {
  const keep = menuDepth(host)
  if (flyouts[keep]?.from === button) {
    if (focusChild) flyouts[keep].el.querySelector('button:not([disabled])')?.focus()
    return
  }
  const seq = ++submenuSeq
  let children
  try {
    children = await item.submenu()
  } catch (error) {
    if (seq !== submenuSeq) return
    state.error = error.message || String(error)
    closeMenu(false)
    return render(true)
  }
  if (seq !== submenuSeq || menu.hidden || !button.isConnected) return
  if (!focusChild && !button.matches(':hover') && document.activeElement !== button) return
  closeFlyouts(keep)
  const el = document.createElement('div')
  el.className = 'menu'
  el.setAttribute('role', 'menu')
  el.addEventListener('mouseenter', () => {
    clearTimeout(hoverTimer)
    hoverTimer = 0
  })
  bindMenu(el)
  document.body.append(el)
  fillMenu(el, children)
  placeFlyout(el, button)
  button.classList.add('open')
  button.setAttribute('aria-expanded', 'true')
  flyouts.push({ el, from: button })
  if (focusChild) el.querySelector('button:not([disabled])')?.focus()
}

function menuEntry(host, item) {
  if (item === '-') {
    const sep = document.createElement('div')
    sep.className = 'menu-sep'
    sep.setAttribute('role', 'separator')
    return sep
  }
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'menu-item'
  button.setAttribute('role', 'menuitem')
  button.disabled = !!item.disabled
  if (item.checked !== undefined) {
    if (item.checked) button.insertAdjacentHTML('beforeend', chrome('check'))
    else {
      const pad = document.createElement('span')
      pad.className = 'menu-check'
      button.append(pad)
    }
  }
  if (item.icon) button.insertAdjacentHTML('beforeend', chrome(item.icon))
  button.append(text(item.label))
  if (item.submenu) {
    button.setAttribute('aria-haspopup', 'menu')
    button.setAttribute('aria-expanded', 'false')
    button.insertAdjacentHTML('beforeend', chrome('chevron-right'))
    button.addEventListener('mouseenter', () => {
      clearTimeout(hoverTimer)
      if (flyouts[menuDepth(host)]?.from === button) return
      hoverTimer = setTimeout(() => void openSubmenu(button, item, host, false), 80)
    })
  } else {
    button.addEventListener('mouseenter', () => {
      clearTimeout(hoverTimer)
      hoverTimer = setTimeout(() => closeFlyouts(menuDepth(host)), 80)
    })
  }
  button.addEventListener('click', async (event) => {
    event.stopPropagation()
    if (item.submenu) return openSubmenu(button, item, host, true)
    closeMenu(false)
    await item.action()
  })
  return button
}

function closeMenu(restoreFocus) {
  submenuSeq++
  closeFlyouts(0)
  if (menu.hidden) return
  menu.hidden = true
  menu.replaceChildren()
  menuAnswer?.(null)
  menuAnswer = null
  if (restoreFocus && menuAnchor?.isConnected) menuAnchor.focus()
}

function bindMenu(el) {
  el.addEventListener('keydown', (event) => {
    const buttons = [...el.querySelectorAll('button:not([disabled])')]
    const index = buttons.indexOf(document.activeElement)
    if (event.key === 'ArrowDown') buttons[(index + 1) % buttons.length]?.focus()
    else if (event.key === 'ArrowUp') buttons[(index - 1 + buttons.length) % buttons.length]?.focus()
    else if (event.key === 'ArrowRight') {
      const sub = buttons[index]
      if (sub?.getAttribute('aria-haspopup') === 'menu') sub.click()
      else return
    } else if (event.key === 'ArrowLeft') {
      const at = flyouts.findIndex((fly) => fly.el === el)
      if (at < 0) return
      const from = flyouts[at].from
      closeFlyouts(at)
      from.focus()
    } else if (event.key === 'Escape') closeMenu(true)
    else return
    event.preventDefault()
  })
}

document.addEventListener('mousedown', (event) => {
  if (!menuContains(event.target)) closeMenu(false)
  if (!picker.hidden && !picker.contains(event.target) && !pickerAnchor?.contains(event.target)) closePicker()
})
window.addEventListener('blur', () => {
  closeMenu(false)
  closePicker()
})
bindMenu(menu)
confirmEl.addEventListener('mousedown', (event) => {
  if (event.target === confirmEl) closeConfirm(false)
})
confirmEl.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeConfirm(false)
  else if (event.key === 'Enter' && document.activeElement?.classList.contains('confirm-ok')) closeConfirm(true)
  else return
  event.preventDefault()
})
picker.addEventListener('keydown', (event) => {
  const buttons = [...picker.querySelectorAll('.picker-item')]
  const index = buttons.indexOf(document.activeElement)
  if (event.key === 'Escape') closePicker()
  else if (event.key === 'ArrowDown') (buttons[index + 1] || buttons[0])?.focus()
  else if (event.key === 'ArrowUp') (buttons[index - 1] || buttons[buttons.length - 1] || picker.querySelector('.picker-input'))?.focus()
  else if (event.key === 'Enter' && document.activeElement?.classList.contains('picker-input')) {
    ;(buttons.find((button) => button.getAttribute('aria-selected') !== 'true') || buttons[0])?.click()
  }
  else return
  event.preventDefault()
})

function spinBtn(aria, handler, spinsWithAll) {
  const button = iconBtn(chrome('rotate-cw'), aria, handler)
  button.classList.add('spin')
  button.classList.toggle('refresh', Boolean(spinsWithAll))
  return button
}

function setBusy(busy, spin) {
  state.busy = busy
  if (spin || !busy) document.body.classList.toggle('busy', busy)
}

function iconBtn(svg, aria, handler) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'icon'
  button.innerHTML = svg
  bindTip(button, aria)
  pendingClick(button, aria, handler)
  return button
}

const pendingKeys = new Set()

// Keyed by label, not element: render() rebuilds buttons while the action runs.
function pendingClick(button, key, handler) {
  button.dataset.pending = key
  if (pendingKeys.has(key)) setPending(button, true)
  button.addEventListener('click', async (event) => {
    event.stopPropagation()
    if (pendingKeys.has(key)) return
    pendingKeys.add(key)
    setPending(button, true)
    try {
      await handler()
    } finally {
      pendingKeys.delete(key)
      for (const el of document.querySelectorAll('button.pending')) if (el.dataset.pending === key) setPending(el, false)
    }
  })
}

function setPending(button, on) {
  button.classList.toggle('pending', on)
  button.setAttribute('aria-busy', String(on))
}

function twist(open, key) {
  const span = iconSpan('twist', chrome(open ? 'chevron-down' : 'chevron-right'))
  if (key && state.toggled === key) span.classList.add(open ? 'turn-open' : 'turn-close')
  return span
}

function enter(el, key) {
  if (state.toggled === key) el.classList.add('enter')
  return el
}

function iconSpan(className, svg) {
  const span = document.createElement('span')
  span.className = className
  span.innerHTML = svg
  span.setAttribute('aria-hidden', 'true')
  return span
}

function chrome(name) {
  return state.uiChrome?.chrome?.[name] || ''
}

function text(value) {
  const span = document.createElement('span')
  span.className = 'grow'
  span.textContent = value
  return span
}

function badge(value) {
  const span = document.createElement('span')
  span.className = 'badge'
  span.textContent = String(value)
  return span
}

function loadingLine(label) {
  const line = document.createElement('div')
  line.className = 'loading-line'
  line.setAttribute('role', 'progressbar')
  line.setAttribute('aria-label', label)
  return line
}

function empty(value) {
  const p = document.createElement('p')
  p.className = 'empty'
  p.textContent = value
  return p
}

function splitPath(path) {
  const trimmed = path.replace(/\/$/, '')
  const slash = trimmed.lastIndexOf('/')
  if (slash < 0) return { name: path, dir: '' }
  return { name: trimmed.slice(slash + 1) + (path.endsWith('/') ? '/' : ''), dir: trimmed.slice(0, slash) }
}

function syncCounts(item) {
  const box = document.createElement('span')
  box.className = 'sync-count'
  if (item.behind) {
    const down = document.createElement('span')
    down.className = 'behind'
    down.textContent = item.behind + '↓'
    box.append(down)
  }
  if (item.ahead) {
    const up = document.createElement('span')
    up.className = 'ahead'
    up.textContent = item.ahead + '↑'
    box.append(up)
  }
  return box
}

function syncBlocked(repo) {
  const detail = state.details[repo.path]
  return Boolean(repo.error || state.repoErrors[repo.path] || detail?.operation || detail?.files?.some((file) => file.group === 'conflict'))
}

function syncCountBtn(repo) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'sync-count'
  if (repo.behind) {
    const down = document.createElement('span')
    down.className = 'behind'
    down.textContent = repo.behind + '↓'
    button.append(down)
  }
  if (repo.ahead) {
    const up = document.createElement('span')
    up.className = 'ahead'
    up.textContent = repo.ahead + '↑'
    button.append(up)
  }
  const both = repo.behind && repo.ahead
  const tip = both ? t('Sync {0}', repo.name) : repo.behind ? t('Pull {0}', repo.name) : t('Push {0}', repo.name)
  bindTip(button, tip)
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    if (both) void run(repo.path, 'scm.sync', { path: repo.path }, 120000)
    else if (repo.behind) void run(repo.path, 'scm.pull', { path: repo.path }, 120000)
    else void run(repo.path, 'scm.push', { path: repo.path, branch: repo.branch }, 120000)
  })
  return button
}

function syncState(item) {
  return item.behind ? ' behind' : item.ahead ? ' ahead' : ''
}

function buildTree(files) {
  const root = { kind: 'folder', name: '', path: '', children: [] }
  for (const file of files) {
    const parts = file.path.replace(/\/$/, '').split('/').filter(Boolean)
    let folder = root
    for (let i = 0; i < parts.length - 1; i++) {
      const name = parts[i]
      const path = parts.slice(0, i + 1).join('/')
      let next = folder.children.find((child) => child.kind === 'folder' && child.name === name)
      if (!next) {
        next = { kind: 'folder', name, path, children: [] }
        folder.children.push(next)
      }
      folder = next
    }
    folder.children.push({ kind: 'file', file })
  }
  sortTree(root.children)
  return root.children
}

function sortTree(nodes) {
  nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    const left = a.kind === 'folder' ? a.name : a.file.path
    const right = b.kind === 'folder' ? b.name : b.file.path
    return left.localeCompare(right)
  })
  for (const node of nodes) if (node.kind === 'folder') sortTree(node.children)
}

function ago(ms) {
  const sec = Math.min(0, Math.round((ms - Date.now()) / 1000))
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
  for (const [unit, size] of units) if (-sec >= size) return relativeTime.format(Math.trunc(sec / size), unit)
  return relativeTime.format(0, 'second')
}
