// Repositories pane: ref tabs, branch rows, incoming/outgoing groups, commits and file actions.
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
    if (item.current && item.behind) {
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
      const action = !item.gone && refSyncAction(repo, item)
      if (action) {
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
  if (item.kind === 'local' || item.kind === 'remote') {
    dragText(row, item.name, (label) => [...label.children].filter((el) => el.matches('.branch-icon, .name')))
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
  const push = { icon: 'arrow-up', label: 'Push {0}', run: () => run(path, 'scm.push', { path, branch: item.name }, 120000) }
  if (current && item.ahead) return push
  if (fastForwardable(item) && item.behind) return { icon: 'arrow-down-to-line', label: 'Pull {0}', run: gitOp(repo, 'pullBranch', { ref: item.name }) }
  if (item.kind === 'local' && item.upstream && item.ahead && !item.behind) return push
  // Fetching is repo-wide: a tag or an untracked branch has nothing of its own to fetch.
  if (item.kind === 'tag' || (item.kind === 'local' && !item.upstream)) return null
  return { icon: 'cloud-download', label: 'Fetch {0}', run: fetchRef(repo, item) }
}

// A branch that is not checked out can only be updated by fetching its upstream straight into it (fast-forward only).
function fastForwardable(item) {
  return item.kind === 'local' && !item.current && Boolean(item.upstream) && !item.gone && !item.ahead
}

function fetchRef(repo, item) {
  if (fastForwardable(item)) return gitOp(repo, 'pullBranch', { ref: item.name })
  const ref = item.kind === 'remote' ? item.name : undefined
  return () => run(repo.path, 'scm.fetch', { path: repo.path, ref }, 120000)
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
  const sha = commit.hash.startsWith('stash@') ? commit.hash : commit.hash.slice(0, 7)
  hash.textContent = sha
  toggleBtn.append(hash)
  if (commit.committedAt) {
    const when = document.createElement('span')
    when.className = 'when'
    when.textContent = '· ' + ago(commit.committedAt)
    toggleBtn.append(when)
  }
  dragText(row, commit.subject ? `${commit.subject} (${sha})` : sha, (label) =>
    [...label.children].filter((el) => el.matches('.commit-icon, .name, .dir'))
  )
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

// Discarding a file removes it from disk when it is untracked, or staged in a repo that has no commits yet.
function discardDeletes(repo, file) {
  return file.group === 'untracked' || (file.group === 'staged' && Boolean(state.details[repo]?.unborn))
}

async function askDiscard(repo, scope, files, messages) {
  const deletes = files.some((file) => discardDeletes(repo, file))
  const changes = files.some((file) => !discardDeletes(repo, file))
  const message = deletes && changes ? messages[0] : deletes ? messages[1] : messages[2]
  return askConfirm(t(message, scope), t(deletes && !changes ? 'Delete File' : 'Discard Changes'))
}

async function discardFile(repo, file) {
  const ok = await askDiscard(repo.path, file.path, [file], DISCARD_NAMED)
  if (!ok) return
  await run(repo.path, 'scm.discard', { path: repo.path, file: file.path, group: file.group })
}

const DISCARD_NAMED = [
  'Discard changes and delete untracked files in {0}? This cannot be undone.',
  'Delete {0}? This cannot be undone.',
  'Discard changes in {0}? This cannot be undone.'
]
const DISCARD_ALL = ['Discard changes and delete untracked files? This cannot be undone.', 'Delete all untracked files? This cannot be undone.', 'Discard all changes? This cannot be undone.']

async function discardAll(repo, files) {
  if (!(await askDiscard(repo.path, undefined, files, DISCARD_ALL))) return
  await run(repo.path, 'scm.discardAll', { path: repo.path, groups: actionGroups(repo, files) })
}

async function discardFolder(repo, folder, files) {
  if (!(await askDiscard(repo.path, folder, files, DISCARD_NAMED))) return
  await run(repo.path, 'scm.discardAll', { path: repo.path, files: files.map((file) => ({ path: file.path, group: file.group })) })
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
