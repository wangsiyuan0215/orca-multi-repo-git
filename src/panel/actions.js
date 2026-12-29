// GitHub Actions pane: repos, branches, runs, jobs and their menu.
const RUN_ICONS = { passed: 'circle-check', failed: 'circle-x', running: 'loader-circle', cancelled: 'circle-slash', idle: 'circle' }

function actionsBadges() {
  const repos = state.actions?.repos || []
  let failed = 0
  let running = 0
  const counted = new Set()
  for (const repo of repos) {
    for (const branch of repo.branches) {
      if (branch.runs[0]?.state === 'failed') failed++
      for (const run of branch.runs) {
        const key = repo.path + '|' + run.id
        if (run.state !== 'running' || counted.has(key)) continue
        counted.add(key)
        running++
      }
    }
  }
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
  where.textContent = item.slug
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
  if (!item.branches.length) {
    if (!item.error) body.append(empty(t('No branches yet')))
  } else {
    for (const branch of item.branches) body.append(branchBlock(repo, item, branch))
  }
  wrap.append(body)
  return wrap
}

function branchKey(repo, branch) {
  return repo.path + '|' + branch.name
}

function branchOpen(repo, branch) {
  const stored = state.ui.open['ab:' + branchKey(repo, branch)]
  if (stored !== undefined) return stored === true
  return branch.current && branch.runs.length > 0
}

function branchBlock(repo, item, branch) {
  const wrap = document.createElement('div')
  wrap.className = 'branch-block'
  const key = branchKey(repo, branch)
  const stateKey = 'ab:' + key
  const hasRuns = branch.runs.length > 0
  const open = branchOpen(repo, branch)
  const row = document.createElement('div')
  row.className = 'ref action-branch' + (branch.current ? ' current' : '')
  row.style.paddingLeft = 'calc(var(--indent) + var(--step))'
  const toggleBtn = document.createElement('button')
  toggleBtn.type = 'button'
  toggleBtn.className = 'grow'
  toggleBtn.setAttribute('aria-expanded', String(open))
  toggleBtn.title = hasRuns ? branch.name : t('No Actions configured on {0}', branch.name)
  toggleBtn.append(twist(open, stateKey))
  toggleBtn.append(iconSpan('branch-icon', chrome('git-branch')))
  const name = document.createElement('span')
  name.className = 'name'
  name.textContent = branch.name + (branch.current && repo.dirty ? '*' : '')
  toggleBtn.append(name)
  if (hasRuns) toggleBtn.append(runIcon(branch.runs[0].state))
  toggleBtn.addEventListener('click', async () => {
    state.ui.open[stateKey] = !open
    state.toggled = stateKey
    await saveUi()
    render(true)
  })
  row.append(toggleBtn)
  if (branch.current) {
    const mark = iconSpan('current-mark', chrome('circle-target'))
    mark.removeAttribute('aria-hidden')
    mark.setAttribute('role', 'img')
    mark.setAttribute('aria-label', t('Current branch'))
    bindTip(mark, t('Current branch'))
    row.append(mark)
  }
  wrap.append(row)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'branch-body'
  enter(body, stateKey)
  if (hasRuns) for (const run of branch.runs) body.append(runBlock(item, run))
  else body.append(empty(t('No Actions configured on {0}', branch.name)))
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
  row.style.paddingLeft = 'calc(var(--indent) + var(--step) * 2)'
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
  row.style.paddingLeft = 'calc(var(--indent) + var(--step) * 3 + 20px)'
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
        state.ui.open['a:' + repo.path] !== false &&
        item.branches.every((branch) => branchOpen(repo, branch)) &&
        item.branches.every((branch) => branch.runs.every((run) => isOpen('j', repo.path + '|' + run.id)))
    )
  )
}

async function setActionsExpanded(snapshot, open) {
  const targets = actionRepos(snapshot)
  if (!targets.length) return
  const keys = []
  for (const { repo, item } of targets) {
    state.ui.open['a:' + repo.path] = open
    for (const branch of item.branches) {
      state.ui.open['ab:' + branchKey(repo, branch)] = open
      for (const run of branch.runs) {
        const key = repo.path + '|' + run.id
        state.ui.open['j:' + key] = open
        if (open) keys.push(key)
      }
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
