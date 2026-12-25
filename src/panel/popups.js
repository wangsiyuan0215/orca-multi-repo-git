// Popup primitives: context menu engine (flyouts, keyboard, placement), confirm dialog, inline text prompt, branch picker.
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

function openContextMenu(event, anchor, items) {
  event.preventDefault()
  event.stopPropagation()
  const atPointer = event.clientX || event.clientY
  openMenu(anchor, items, atPointer ? new DOMRect(event.clientX, event.clientY, 0, 0) : anchor.getBoundingClientRect())
}

// With `checks` ({ label, disabled }), resolves to the checkbox states instead of `true`; `false` on cancel.
function askConfirm(message, okLabel, checks = []) {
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
    const boxes = checks.map((check) => {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.disabled = Boolean(check.disabled)
      return input
    })
    const labels = checks.map((check, index) => {
      const label = document.createElement('label')
      label.className = 'confirm-check'
      label.append(boxes[index], check.label)
      return label
    })
    cancel.addEventListener('click', () => closeConfirm(false))
    ok.addEventListener('click', () => closeConfirm(checks.length ? boxes.map((input) => input.checked) : true))
    actions.append(cancel, ok)
    box.append(icon, text, ...labels, actions)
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
  resolve?.(Array.isArray(ok) ? ok : !!ok)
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
      if (!row.current) void withPending('checkout:' + repo.path, () => run(repo.path, 'scm.checkout', { path: repo.path, branch: row.name, kind: row.kind }))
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
    // Repo menus (⋯ or right-click on the repo header) spin that repo's ⋯ while the action runs.
    const key = menuAnchor?.closest?.('.repo-head')?.querySelector('[data-pending^="more:"]')?.dataset.pending
    closeMenu(false)
    await (key ? withPending(key, item.action) : item.action())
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
  else if (event.key === 'Enter' && document.activeElement?.classList.contains('confirm-ok')) document.activeElement.click()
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
