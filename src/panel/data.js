// Polling, refresh and every worker request: snapshot, repo details, commits, GitHub Actions.
const POLL_MS = 4000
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
    if (!state.uiChrome || force || Date.now() - uiChromeAt > 5000) {
      const uiChrome = await orca.plugin.request('scm.ui')
      if (token !== refreshSeq) return
      chromeChanged = JSON.stringify(uiChrome) !== JSON.stringify(state.uiChrome)
      state.uiChrome = uiChrome
      uiChromeAt = Date.now()
    }
    const fresh = rescanNext
    rescanNext = false
    const snapshot = await orca.plugin.request('scm.snapshot', { fresh })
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
      state.issues = null
      state.issuesError = ''
      state.jobs = {}
      state.runPending = {}
      startActions(true)
      startIssues(true)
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
    issues: false,
    actionsBranch: {},
    issueState: {},
    issuePages: {},
    open: {},
    viewMode: state.uiChrome?.viewMode || 'list',
    tab: 'local',
    branchesH: 280,
    actionsH: 240,
    issuesH: 240,
    sortBy: 'path',
    hidden: {}
  }
  state.autoFetch = (await orca.storage.get(AUTO_FETCH_KEY)) !== false
  if (!workspaceId) return
  const stored = await orca.storage.get(uiKey(workspaceId))
  if (stored && typeof stored === 'object') {
    state.ui = {
      changes: stored.changes !== false,
      branches: stored.branches !== false,
      actions: stored.actions === true,
      issues: stored.issues === true,
      actionsBranch: stored.actionsBranch && typeof stored.actionsBranch === 'object' ? stored.actionsBranch : {},
      issueState: stored.issueState && typeof stored.issueState === 'object' ? stored.issueState : {},
      issuePages: stored.issuePages && typeof stored.issuePages === 'object' ? stored.issuePages : {},
      open: migrateOpen(stored.open && typeof stored.open === 'object' ? stored.open : {}),
      viewMode: stored.viewMode === 'tree' ? 'tree' : stored.viewMode === 'list' ? 'list' : state.ui.viewMode,
      tab: TABS.some((item) => item[0] === stored.tab) ? stored.tab : 'local',
      branchesH: typeof stored.branchesH === 'number' ? stored.branchesH : 280,
      actionsH: typeof stored.actionsH === 'number' ? stored.actionsH : 240,
      issuesH: typeof stored.issuesH === 'number' ? stored.issuesH : 240,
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

// Read by the worker's background fetch (autofetch.ts) before every round.
const AUTO_FETCH_KEY = 'autoFetch'

async function toggleAutoFetch() {
  state.autoFetch = !state.autoFetch
  await orca.storage.set(AUTO_FETCH_KEY, state.autoFetch)
  render(true)
}

function uiKey(workspaceId) {
  return 'scm-ui:' + workspaceId
}

function isOpen(kind, path) {
  return state.ui.open[kind + ':' + path] === true
}

async function toggle(kind, path) {
  const key = kind + ':' + path
  state.ui.open[key] = kind === 'g' || kind === 'a' || kind === 'i' ? state.ui.open[key] === false : !state.ui.open[key]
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
  if (kind !== 'g' && kind !== 'a' && kind !== 'i' && state.ui.open[key]) {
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

// Set by the Refresh buttons only: the next snapshot walks the workspace again instead of using the 30 s repo-list cache.
let rescanNext = false

function refreshAll() {
  rescanNext = true
  document.body.classList.add('refreshing')
  return refresh(true).finally(() => document.body.classList.remove('refreshing'))
}

let repoLoads = 0
const paneLoads = { branches: 0, actions: 0, issues: 0 }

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

async function loadActions(fresh, paths) {
  actionsAbort?.abort()
  actionsAbort = null
  const seq = ++actionsSeq
  if (!state.ui.actions || !state.snapshot?.workspaceId || state.snapshot.unsupported) return
  actionsAbort = new AbortController()
  try {
    const signal = actionsAbort.signal
    const input = { views: state.ui.actionsBranch, fresh, ...(paths ? { paths } : {}) }
    const actions = await paneLoading('actions', () => orca.plugin.request('scm.actions', input, { timeoutMs: 90000, signal }))
    if (seq !== actionsSeq) return
    if (paths && state.actions) {
      const updated = new Map(actions.repos.map((item) => [item.path, item]))
      state.actions = {
        ...state.actions,
        gh: actions.gh,
        repos: state.actions.repos.map((repo) => updated.get(repo.path) || repo)
      }
    } else state.actions = actions
    state.actionsError = ''
    const listed = new Set(
      actions.repos.flatMap((repo) => repo.branches.flatMap((branch) => branch.runs.map((run) => repo.path + '|' + run.id)))
    )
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
    await loadActions(true, [item.path])
    delete state.runPending[key]
    render(true)
  })
}

async function viewActions(repo, item) {
  const remote = item.kind === 'remote'
  state.ui.actionsBranch = { ...state.ui.actionsBranch }
  if (remote) state.ui.actionsBranch[repo.path] = item.name
  else delete state.ui.actionsBranch[repo.path]
  state.ui.actions = true
  state.ui.open['a:' + repo.path] = true
  const branch = item.kind === 'local' ? item.name : item.name.slice(item.name.indexOf('/') + 1)
  state.ui.open['ab:' + repo.path + '|' + branch] = true
  await saveUi()
  render(true)
  startActions()
}

const ISSUES_POLL_MS = 30000
let issuesTimer = 0
let issuesSeq = 0
let issuesAbort = null

function startIssues(fresh = false) {
  void loadIssues(fresh)
  scheduleIssues()
}

function scheduleIssues() {
  clearTimeout(issuesTimer)
  if (!state.ui.issues) return
  issuesTimer = setTimeout(async () => {
    if (!document.hidden) await loadIssues(false)
    scheduleIssues()
  }, ISSUES_POLL_MS)
}

function issuePagesFor(path) {
  const saved = state.ui.issuePages && state.ui.issuePages[path]
  const count = (value) => (Number.isInteger(value) && value >= 1 ? Math.min(value, 1000) : 1)
  return { open: count(saved?.open), closed: count(saved?.closed) }
}

function issuePagesInput() {
  const out = {}
  for (const path of Object.keys(state.ui.issuePages || {})) out[path] = issuePagesFor(path)
  return out
}

async function loadIssues(fresh, paths) {
  issuesAbort?.abort()
  issuesAbort = null
  const seq = ++issuesSeq
  if (!state.ui.issues || !state.snapshot?.workspaceId || state.snapshot.unsupported) return
  issuesAbort = new AbortController()
  try {
    const signal = issuesAbort.signal
    const input = { pages: issuePagesInput(), fresh, ...(paths ? { paths } : {}) }
    const issues = await paneLoading('issues', () => orca.plugin.request('scm.issues', input, { timeoutMs: 90000, signal }))
    if (seq !== issuesSeq) return
    if (paths && state.issues) {
      const updated = new Map(issues.repos.map((item) => [item.path, item]))
      state.issues = {
        ...state.issues,
        gh: issues.gh,
        repos: state.issues.repos.map((repo) => updated.get(repo.path) || repo)
      }
    } else state.issues = issues
    state.issuesError = ''
  } catch (error) {
    if (seq === issuesSeq) state.issuesError = error.message || String(error)
  }
  if (seq === issuesSeq) render(false)
}

async function openUrl(url) {
  if (!orca.shell?.openExternal) {
    await copyText(url)
    showToast(t('Link copied: {0}', url), true)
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

// The pane the user last clicked in; menus and confirms open outside the panes, so clicks there keep it.
let actionPane = ''

function run(path, name, input, timeoutMs) {
  const work = () => runRequest(path, name, input, timeoutMs)
  return actionPane === 'branches' ? paneLoading('branches', work) : work()
}

async function runRequest(path, name, input, timeoutMs) {
  const token = ++refreshSeq
  state.error = ''
  setBusy(true, true)
  render(true)
  let ok = false
  try {
    // Orca rejects request input that is not plain JSON, so `undefined` fields must be dropped.
    const detail = await orca.plugin.request(name, JSON.parse(JSON.stringify(input)), timeoutMs ? { timeoutMs } : undefined)
    if (token !== refreshSeq) return
    state.details[path] = detail
    state.repoErrors[path] = ''
    const snapshot = await orca.plugin.request('scm.snapshot')
    if (token !== refreshSeq) return
    state.snapshot = snapshot
    trackRepoTokens(snapshot)
    state.error = ''
    ok = true
    if (detail.synced) showToast(syncedText(path, detail.synced), true)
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

function syncedText(path, { pulled, pushed }) {
  const name = state.snapshot?.repos.find((repo) => repo.path === path)?.name || path
  if (pulled && pushed) return t('{0}: pulled {1}, pushed {2} commits.', name, pulled, pushed)
  if (pulled) return t('{0}: pulled {1} commits.', name, pulled)
  if (pushed) return t('{0}: pushed {1} commits.', name, pushed)
  return t('{0} is already up to date.', name)
}

function typing() {
  const el = document.activeElement
  return el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')
}

let renderedData = ''
