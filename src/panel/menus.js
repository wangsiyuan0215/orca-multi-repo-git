// The menus themselves: repo, file, branch, stash, commit and batch actions, built from the popups.js primitives.
function moreBtn(repo) {
  const button = iconBtn(chrome('ellipsis'), t('More Actions…'), () => openMenu(button, repoMenu(repo)), 'more:' + repo.path)
  button.classList.add('net')
  button.setAttribute('aria-haspopup', 'menu')
  return button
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
    { label: t('Push'), disabled: Boolean(repo.upstream && !repo.ahead), action: remote('scm.push', { branch: repo.branch }) },
    { label: t('Push (force)'), disabled: !repo.upstream, action: gitOp(repo, 'forcePush', {}, t('Force push {0}? Remote commits missing locally will be lost.', repo.branch)) },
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
    { label: t(discardDeletes(repo.path, file) ? 'Delete File' : 'Discard Changes'), action: () => discardFile(repo, file) },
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
    item.kind === 'remote' && {
      label: t('Delete Remote Branch…'),
      action: gitOp(repo, 'deleteRemoteBranch', { ref }, t('Delete {0} from the remote? Everyone using it loses the branch. This cannot be undone.', ref))
    },
    '-',
    { label: t('Create Branch…'), action: askOp(repo, 'createBranch', t('New branch name'), '', { ref }) },
    local && { label: t('Create Tag…'), action: askOp(repo, 'createTag', t('Tag name'), '', { ref }) },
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
  if (kind === 'remote') {
    const warning = t('Delete {0} branches from the remote? Everyone using them loses the branches. This cannot be undone.', items.length)
    return [fetch, '-', { label: t('Delete Remote Branches…'), action: batch('deleteRemoteBranch', items, warning) }, '-', copy]
  }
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
  const upstreams = new Map()
  for (const branch of state.details[repo.path]?.branches || []) {
    if (refs.includes(branch.name) && branch.upstream && !branch.gone) upstreams.set(branch.name, branch.upstream)
  }
  const answer = await askConfirm(message, t('Confirm'), [
    {
      label: refs.length === 1 && upstreams.size ? t('Also delete {0} on the remote', upstreams.get(refs[0])) : t('Also delete the remote branches'),
      disabled: !upstreams.size
    },
    { label: t('Force delete (unmerged commits are lost)') }
  ])
  if (!answer) return
  const [remote, force] = answer
  await run(repo.path, 'scm.op', { path: repo.path, op: force ? 'forceDeleteBranch' : 'deleteBranch', refs }, 120000)
  const remaining = () => refs.filter((ref) => state.details[repo.path]?.branches.some((branch) => branch.name === ref))
  const left = remaining()
  if (left.length && !force) {
    const again = t('{0} could not be deleted, usually because it is not fully merged. Force delete? Its unmerged commits will be lost.', left.join(', '))
    if (await askConfirm(again, t('Force Delete'))) await run(repo.path, 'scm.op', { path: repo.path, op: 'forceDeleteBranch', refs: left }, 120000)
  }
  if (!remote) return
  const kept = remaining()
  const gone = refs.filter((ref) => upstreams.has(ref) && !kept.includes(ref)).map((ref) => upstreams.get(ref))
  if (gone.length) await run(repo.path, 'scm.op', { path: repo.path, op: 'deleteRemoteBranch', refs: gone }, 120000)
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
