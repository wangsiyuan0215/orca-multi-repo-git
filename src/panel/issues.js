// GitHub Issues pane: repos, open/closed tabs with totals, paginated issues and opening them in Orca's browser.
function renderIssues(snapshot) {
  const box = document.createElement('div')
  box.className = 'pane-tree'
  const issues = state.issues
  if (state.issuesError) box.append(empty(t(state.issuesError)))
  if (!issues) {
    if (!state.issuesError) box.append(empty(t('Loading issues…')))
    return box
  }
  const blocked = { missing: 'GitHub CLI (gh) is not installed.', unauthenticated: 'Run gh auth login to sign in to GitHub.' }[issues.gh]
  if (blocked) {
    box.append(empty(t(blocked)))
    return box
  }
  const byPath = new Map(issues.repos.map((item) => [item.path, item]))
  const shown = shownRepos(snapshot).filter((repo) => byPath.has(repo.path))
  if (!shown.length) box.append(empty(t('No GitHub repositories in this workspace.')))
  for (const repo of shown) box.append(issuesRepo(repo, byPath.get(repo.path)))
  return box
}

function issuesRepo(repo, item) {
  const wrap = document.createElement('div')
  wrap.className = 'repo'
  const key = 'i:' + repo.path
  const open = state.ui.open[key] !== false
  const head = document.createElement('div')
  head.className = 'repo-head branch-repo'
  const githubIssues = () => openUrl('https://github.com/' + item.slug + '/issues')
  head.addEventListener('contextmenu', (event) =>
    openContextMenu(event, head, [
      { label: t('Open on GitHub'), action: githubIssues },
      { label: t('Refresh'), action: () => loadIssues(true) }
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
  toggleBtn.addEventListener('click', () => toggle('i', repo.path))
  head.append(toggleBtn)
  const actions = document.createElement('div')
  actions.className = 'head-actions'
  actions.append(iconBtn(chrome('external-link'), t('Open on GitHub'), githubIssues))
  head.append(actions)
  wrap.append(head)
  if (!open) return wrap
  const body = document.createElement('div')
  body.className = 'repo-body'
  enter(body, key)
  if (item.error) body.append(empty(t(item.error)))
  else body.append(issuesStatus(repo, item))
  wrap.append(body)
  return wrap
}

function issueTab(repo) {
  return state.ui.issueState?.[repo.path] === 'closed' ? 'closed' : 'open'
}

function issuesStatus(repo, item) {
  const wrap = document.createElement('div')
  wrap.className = 'issue-status'
  const active = issueTab(repo)
  const tabs = document.createElement('div')
  tabs.className = 'issue-tabs'
  for (const status of ['open', 'closed']) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'issue-tab' + (active === status ? ' active' : '')
    button.setAttribute('aria-pressed', String(active === status))
    button.append(text(t(status === 'open' ? 'Open' : 'Closed')), badge(item[status]?.total ?? 0))
    button.addEventListener('click', async () => {
      state.ui.issueState = { ...(state.ui.issueState || {}), [repo.path]: status }
      await saveUi()
      render(true)
    })
    tabs.append(button)
  }
  wrap.append(tabs)
  const page = item[active] || { total: 0, issues: [], more: false }
  const list = document.createElement('div')
  list.className = 'issue-list'
  if (!page.issues.length) list.append(empty(t(active === 'open' ? 'No open issues' : 'No closed issues')))
  else for (const issue of page.issues) list.append(issueRow(repo, issue))
  if (page.more) list.append(issueMoreBtn(repo, active))
  wrap.append(list)
  return wrap
}

function issueRow(repo, issue) {
  const row = document.createElement('div')
  row.className = 'issue-row ' + issue.state
  row.style.paddingLeft = 'calc(var(--indent) + var(--step))'
  selectable(row, 'issue:' + repo.path + '|' + issue.number)
  row.addEventListener('contextmenu', (event) => openContextMenu(event, row, issueMenu(issue)))
  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'grow issue-open'
  open.title = '#' + issue.number + ' ' + issue.title
  const main = document.createElement('span')
  main.className = 'issue-main'
  const icon = iconSpan('issue-icon ' + issue.state, chrome(issue.state === 'open' ? 'circle-dot' : 'circle-check'))
  const number = document.createElement('span')
  number.className = 'issue-number'
  number.textContent = '#' + issue.number
  const title = document.createElement('span')
  title.className = 'name issue-title'
  title.textContent = issue.title
  const when = document.createElement('span')
  when.className = 'when'
  when.textContent = issue.updatedAt ? ago(issue.updatedAt) : ''
  main.append(icon, number, title, when)
  const meta = document.createElement('span')
  meta.className = 'issue-meta'
  const labels = issue.labels || []
  for (const label of labels.slice(0, 3)) {
    const chip = document.createElement('span')
    chip.className = 'issue-label'
    chip.textContent = label.name
    meta.append(chip)
  }
  if (labels.length > 3) {
    const rest = document.createElement('span')
    rest.className = 'issue-more-labels'
    rest.textContent = '+' + (labels.length - 3)
    rest.title = labels.slice(3).map((label) => label.name).join(', ')
    meta.append(rest)
  }
  if (issue.author) {
    const author = document.createElement('span')
    author.className = 'issue-author'
    author.textContent = '@' + issue.author
    meta.append(author)
  }
  const comments = document.createElement('span')
  comments.className = 'issue-comments'
  comments.append(iconSpan('comment-icon', chrome('message-square')))
  const commentText = document.createElement('span')
  commentText.textContent = t(issue.comments === 1 ? '1 comment' : '{0} comments', issue.comments)
  comments.append(commentText)
  meta.append(comments)
  open.append(main, meta)
  open.addEventListener('click', () => openIssue(repo, issue))
  row.append(open)
  return row
}

function issueMenu(issue) {
  return [
    { label: t('Open on GitHub'), action: () => openUrl(issue.url) },
    { label: t('Copy Link'), action: () => copyText(issue.url) }
  ]
}

async function openIssue(repo, issue) {
  try {
    const result = await orca.plugin.request('scm.issueOpen', { path: repo.path, number: issue.number })
    if (result.opened) return
    await openUrl(result.url || issue.url)
  } catch (error) {
    state.error = error.message || String(error)
    render(true)
  }
}

function issueMoreBtn(repo, status) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'load-more issue-more'
  button.textContent = t('Load more')
  button.addEventListener('click', async () => {
    button.disabled = true
    state.ui.issuePages = { ...(state.ui.issuePages || {}) }
    const pages = issuePagesFor(repo.path)
    state.ui.issuePages[repo.path] = { ...pages, [status]: Math.min(1000, pages[status] + 1) }
    await saveUi()
    await loadIssues(false, [repo.path])
    render(true)
  })
  return button
}
