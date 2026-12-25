// Changes pane: one block per repo with its commit box, operation banner and file groups.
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
      if (open) group.append(enter(fileList(repo, block.files, 0, block.title), key))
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
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  const folders = state.ui.viewMode === 'tree' ? folderKeys(repo, block) : []
  if (folders.length) {
    const expanded = folders.every((key) => state.ui.open[key] !== false)
    actions.append(
      iconBtn(chrome(expanded ? 'chevrons-down-up' : 'chevrons-up-down'), t(expanded ? 'Collapse All' : 'Expand All'), async () => {
        for (const key of folders) state.ui.open[key] = !expanded
        await saveUi()
        render(true)
      })
    )
  }
  if (block.title === 'Changes') {
    actions.append(
      iconBtn(chrome('undo-2'), t('Discard All Changes'), () => discardAll(repo, block.files)),
      iconBtn(chrome('plus'), t('Stage All Changes'), () => stageAll(repo, block.files))
    )
  }
  if (actions.childNodes.length) head.append(actions)
  return head
}

function folderKeys(repo, block) {
  const keys = []
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.kind === 'file') continue
      keys.push(folderKey(repo, block.title, node.path))
      walk(node.children)
    }
  }
  walk(buildTree(block.files))
  return keys
}
