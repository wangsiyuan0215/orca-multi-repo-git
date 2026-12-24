// render() and the panes: Changes, repo headers, commit box, file lists and trees.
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
  } else if (state.ui.tab === 'remote') {
    // Remote refs only change by fetching; pushing and pulling act on the local branch, not on this list.
    const fetchBtn = iconBtn(chrome('cloud-download'), t('Fetch {0}', repo.name), () => run(repo.path, 'scm.fetch', { path: repo.path }, 120000))
    fetchBtn.classList.add('net')
    actions.append(fetchBtn)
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
