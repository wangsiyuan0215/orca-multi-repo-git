// render() and the panes: Changes, repo headers, commit box, file lists and trees.
const renderJson = new WeakMap()
function objectJson(value) {
  if (!value || typeof value !== 'object') return JSON.stringify(value)
  let json = renderJson.get(value)
  if (json === undefined) {
    json = JSON.stringify(value)
    renderJson.set(value, json)
  }
  return json
}
function mapJson(map) {
  let out = ''
  for (const key of Object.keys(map).sort()) out += key + '=' + objectJson(map[key]) + '\n'
  return out
}
function renderSignature() {
  return [
    Math.floor(Date.now() / 60000),
    JSON.stringify(state.snapshot),
    mapJson(state.details),
    mapJson(state.commits),
    mapJson(state.files),
    mapJson(state.jobs),
    JSON.stringify(state.repoErrors),
    state.error,
    objectJson(state.actions),
    state.actionsError,
    objectJson(state.issues),
    state.issuesError,
    JSON.stringify(state.runPending)
  ].join('\n')
}
function render(force) {
  if (!force && typing()) return
  const data = renderSignature()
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
  document.documentElement.style.setProperty('--issues-h', Math.max(120, state.ui.issuesH) + 'px')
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
    pane('actions', 'GitHub Actions', snapshot, renderActions),
    state.ui.issues && (state.ui.changes || state.ui.branches || state.ui.actions) && sash('issues'),
    pane('issues', 'GitHub Issues', snapshot, renderIssues)
  ].filter(Boolean)
}

function pane(key, title, snapshot, body) {
  const wrap = document.createElement('section')
  wrap.className = 'pane ' + key + (state.ui[key] ? ' open' : ' collapsed')
  if (key === 'branches' && state.ui.branches && !state.ui.changes) wrap.classList.add('fill')
  if (key === 'actions' && state.ui.actions && !state.ui.changes && !state.ui.branches && !state.ui.issues) wrap.classList.add('fill')
  if (key === 'issues' && state.ui.issues && !state.ui.changes && !state.ui.branches) wrap.classList.add('fill')
  const head = document.createElement('div')
  head.className = 'pane-head'
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(state.ui[key]))
  toggleBtn.append(twist(state.ui[key], 'p:' + key), text(title))
  if (key === 'changes') toggleBtn.append(badge(sectionCount(snapshot)))
  else if (key === 'actions') toggleBtn.append(...actionsBadges())
  else if (key !== 'issues') {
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
    if (key === 'issues') startIssues()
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
  } else if (key === 'issues') {
    if (state.ui.issues) actions.append(spinBtn(t('Refresh'), () => loadIssues(true)))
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
  el.setAttribute('aria-label', t(key === 'actions' ? 'Resize GitHub Actions' : key === 'issues' ? 'Resize GitHub Issues' : 'Resize branches'))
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
    { label: t('Sort by Status'), checked: sort === 'status', action: pick('status') },
    '-',
    { label: t('Auto Fetch (every 3 min)'), checked: state.autoFetch, action: toggleAutoFetch }
  ]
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
  const repoIcon = iconSpan('repo-icon', chrome('folder-git-2'))
  toggleBtn.append(twist(open, kind + ':' + repo.path), repoIcon, name)
  if (kind === 'c' && repo.dirty) {
    repoIcon.removeAttribute('aria-hidden')
    repoIcon.setAttribute('role', 'img')
    bindTip(repoIcon, t(repo.dirty === 1 ? '{0} changed file' : '{0} changed files', repo.dirty))
    const dirtyDot = document.createElement('span')
    dirtyDot.className = 'repo-dirty'
    dirtyDot.setAttribute('aria-hidden', 'true')
    repoIcon.append(dirtyDot)
  }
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
    branch.className = 'repo-branch net'
    branch.innerHTML = chrome('git-branch')
    markPending(branch, 'checkout:' + repo.path)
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
    head.append(cluster)
  }
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  const primary = primaryKey(repo)
  if (kind === 'c') {
    const stashBtn = iconBtn(chrome('download'), t('Stash All Changes…'), () => askStash(repo, stashBtn))
    stashBtn.disabled = !repo.dirty || Boolean(repo.error || state.repoErrors[repo.path] || commitBlocked(repo))
    actions.append(syncBtn(repo), stashBtn, spinBtn(t('Refresh {0}', repo.name), () => refreshRepo(repo.path), true), moreBtn(repo))
  } else if (state.ui.tab === 'remote') {
    // Remote refs only change by fetching; pushing and pulling act on the local branch, not on this list.
    const fetchBtn = iconBtn(chrome('cloud-download'), t('Fetch {0}', repo.name), () => run(repo.path, 'scm.fetch', { path: repo.path }, 120000))
    fetchBtn.classList.add('net')
    actions.append(fetchBtn)
  } else {
    const behind = repo.behind > 0
    const blocked = syncBlocked(repo)
    const pullBtn = iconBtn(
      chrome(behind ? 'arrow-down-to-line' : 'cloud-download'),
      t(behind ? 'Pull {0}' : 'Fetch {0}', repo.name),
      () => run(repo.path, behind ? 'scm.pull' : 'scm.fetch', { path: repo.path }, 120000)
    )
    pullBtn.classList.add('net')
    pullBtn.disabled = blocked
    if (primary === 'pull') pullBtn.classList.add('primary')
    actions.append(pullBtn)
    if (repo.ahead > 0 || unpublished(repo)) {
      const pushBtn = iconBtn(chrome('arrow-up'), t('Push {0}', repo.name), () =>
        run(repo.path, 'scm.push', { path: repo.path, branch: repo.branch }, 120000)
      )
      pushBtn.classList.add('net')
      pushBtn.disabled = blocked
      if (primary === 'push' || primary === 'publish') pushBtn.classList.add('primary')
      actions.append(pushBtn)
    }
  }
  head.append(actions)
  return head
}

function primaryKey(repo) {
  if (repo.error || state.repoErrors[repo.path]) return ''
  if (commitBlocked(repo)) return ''
  if (repo.behind && repo.ahead) return 'sync'
  if (repo.behind) return 'pull'
  if (repo.ahead) return 'push'
  if (repo.dirty) return 'commit'
  return unpublished(repo) ? 'publish' : ''
}

function unpublished(repo) {
  if (repo.upstream || !repo.branch || repo.branch === 'HEAD' || repo.branch === '?') return false
  const detail = state.details[repo.path]
  const current = detail?.branches?.find((branch) => branch.current)
  return Boolean(current?.pushRemote || (detail?.remotes?.length ?? 0) > 0)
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

// group: the Changes group title (enables row actions and keeps its folder state apart), false for commit/stash files.
function fileList(repo, files, depth, group, uniform) {
  const box = document.createElement('div')
  box.className = 'file-list'
  if (state.ui.viewMode === 'tree') renderTree(box, repo, buildTree(files), depth, group, uniform)
  else for (const file of files) box.append(fileRow(repo, file, depth, !!group, false, uniform))
  return box
}

function folderKey(repo, group, path) {
  return 'f:' + repo.path + '|' + (group ? group + '|' : '') + path
}

function renderTree(box, repo, nodes, depth, group, uniform) {
  for (const node of nodes) {
    if (node.kind === 'file') {
      box.append(fileRow(repo, node.file, depth, !!group, true, uniform))
      continue
    }
    const key = folderKey(repo, group, node.path)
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
    if (group) {
      const files = treeFiles(node.children)
      if (files.some((file) => file.label !== 'D')) dragPath(row, repo, node.path + '/')
      const unstaged = files.filter((file) => file.group !== 'staged')
      const rowActions = document.createElement('div')
      rowActions.className = 'row-actions'
      rowActions.append(
        iconBtn(
          chrome('undo-2'),
          t(files.every((file) => discardDeletes(repo.path, file)) ? 'Delete {0}' : 'Discard {0}', node.path),
          () => discardFolder(repo, node.path, files)
        )
      )
      if (group === 'Staged Changes') {
        rowActions.append(iconBtn(chrome('minus'), t('Unstage {0}', node.path), () => run(repo.path, 'scm.unstage', { path: repo.path, file: node.path })))
      } else if (unstaged.length) {
        rowActions.append(
          iconBtn(chrome('plus'), t('Stage {0}', node.path), () =>
            run(repo.path, 'scm.stageAll', { path: repo.path, files: unstaged.map((file) => file.path) })
          )
        )
      }
      row.append(rowActions)
    }
    box.append(row)
    if (open) {
      const kids = document.createElement('div')
      kids.className = 'folder-body'
      enter(kids, key)
      kids.style.setProperty(
        '--guide-x',
        uniform ? 'calc(var(--indent) + var(--step) * ' + depth + ' + 8px)' : 'calc(var(--indent) + ' + (30 + depth * 12) + 'px)'
      )
      renderTree(kids, repo, node.children, depth + 1, group, uniform)
      box.append(kids)
    }
  }
}

function dragPath(row, repo, path) {
  const rel = repo.rel === '.' ? path : repo.rel.replaceAll('\\', '/') + '/' + path
  dragText(row, rel)
}

// shortcut: Orca's chat only takes references from its own views, so these drags pass plain text; switch once the plugin API offers real drags
function dragText(row, value, previewParts) {
  row.draggable = true
  row.addEventListener('dragstart', (event) => {
    event.dataTransfer.setData('text/plain', value)
    event.dataTransfer.setData('text/html', '<span>' + value.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]) + '</span>')
    event.dataTransfer.effectAllowed = 'copy'
    // A content-sized copy of the icon and name: the row's own box also catches the tree guides and the row actions.
    const label = row.firstElementChild
    const preview = document.createElement('div')
    preview.className = 'drag-preview'
    const parts = previewParts ? previewParts(label) : [...label.childNodes]
    preview.append(...parts.map((node) => node.cloneNode(true)))
    document.body.append(preview)
    setTimeout(() => preview.remove())
    const box = label.getBoundingClientRect()
    const x = Math.min(Math.max(event.clientX - box.left + 6, 0), preview.offsetWidth)
    event.dataTransfer.setDragImage(preview, x, event.clientY - box.top)
    hideCard()
    hideTip()
  })
}

function treeFiles(nodes) {
  return nodes.flatMap((node) => (node.kind === 'file' ? [node.file] : treeFiles(node.children)))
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
    if (file.label !== 'D') dragPath(row, repo, file.path)
    const rowActions = document.createElement('div')
    rowActions.className = 'row-actions'
    const deleted = discardDeletes(repo.path, file)
    rowActions.append(
      iconBtn(chrome('undo-2'), t(deleted ? 'Delete {0}' : 'Discard {0}', file.path), () => discardFile(repo, file))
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
