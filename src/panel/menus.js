// Context menus, submenus, the branch picker and the confirm / text prompts.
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
