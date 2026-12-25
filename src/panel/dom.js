// Small DOM builders and formatting helpers shared by every pane.
function spinBtn(aria, handler, spinsWithAll) {
  const button = iconBtn(chrome('rotate-cw'), aria, handler)
  button.classList.add('spin')
  button.classList.toggle('refresh', Boolean(spinsWithAll))
  return button
}

function setBusy(busy, spin) {
  state.busy = busy
  if (spin || !busy) document.body.classList.toggle('busy', busy)
}

function iconBtn(svg, aria, handler, key = aria) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'icon'
  button.innerHTML = svg
  bindTip(button, aria)
  pendingClick(button, key, handler)
  return button
}

const pendingKeys = new Set()

// Keyed by label, not element: render() rebuilds buttons while the action runs.
function markPending(button, key) {
  button.dataset.pending = key
  if (pendingKeys.has(key)) setPending(button, true)
}

function pendingClick(button, key, handler) {
  markPending(button, key)
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!pendingKeys.has(key)) void withPending(key, handler)
  })
}

async function withPending(key, work) {
  pendingKeys.add(key)
  for (const el of document.querySelectorAll('[data-pending]')) if (el.dataset.pending === key) setPending(el, true)
  try {
    return await work()
  } finally {
    pendingKeys.delete(key)
    for (const el of document.querySelectorAll('button.pending')) if (el.dataset.pending === key) setPending(el, false)
  }
}

function setPending(button, on) {
  button.classList.toggle('pending', on)
  button.setAttribute('aria-busy', String(on))
}

function twist(open, key) {
  const span = iconSpan('twist', chrome(open ? 'chevron-down' : 'chevron-right'))
  if (key && state.toggled === key) span.classList.add(open ? 'turn-open' : 'turn-close')
  return span
}

function enter(el, key) {
  if (state.toggled === key) el.classList.add('enter')
  return el
}

function iconSpan(className, svg) {
  const span = document.createElement('span')
  span.className = className
  span.innerHTML = svg
  span.setAttribute('aria-hidden', 'true')
  return span
}

function chrome(name) {
  return state.uiChrome?.chrome?.[name] || ''
}

function text(value) {
  const span = document.createElement('span')
  span.className = 'grow'
  span.textContent = value
  return span
}

function badge(value) {
  const span = document.createElement('span')
  span.className = 'badge'
  span.textContent = String(value)
  return span
}

function loadingLine(label) {
  const line = document.createElement('div')
  line.className = 'loading-line'
  line.setAttribute('role', 'progressbar')
  line.setAttribute('aria-label', label)
  return line
}

function empty(value) {
  const p = document.createElement('p')
  p.className = 'empty'
  p.textContent = value
  return p
}

function splitPath(path) {
  const trimmed = path.replace(/\/$/, '')
  const slash = trimmed.lastIndexOf('/')
  if (slash < 0) return { name: path, dir: '' }
  return { name: trimmed.slice(slash + 1) + (path.endsWith('/') ? '/' : ''), dir: trimmed.slice(0, slash) }
}

function syncCounts(item) {
  const box = document.createElement('span')
  box.className = 'sync-count'
  if (item.behind) {
    const down = document.createElement('span')
    down.className = 'behind'
    down.textContent = item.behind + '↓'
    box.append(down)
  }
  if (item.ahead) {
    const up = document.createElement('span')
    up.className = 'ahead'
    up.textContent = item.ahead + '↑'
    box.append(up)
  }
  return box
}

function syncBlocked(repo) {
  const detail = state.details[repo.path]
  return Boolean(repo.error || state.repoErrors[repo.path] || detail?.operation || detail?.files?.some((file) => file.group === 'conflict'))
}

function syncCountBtn(repo) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'sync-count net'
  if (repo.behind) {
    const down = document.createElement('span')
    down.className = 'behind'
    down.textContent = repo.behind + '↓'
    button.append(down)
  }
  if (repo.ahead) {
    const up = document.createElement('span')
    up.className = 'ahead'
    up.textContent = repo.ahead + '↑'
    button.append(up)
  }
  const both = repo.behind && repo.ahead
  const tip = both ? t('Sync {0}', repo.name) : repo.behind ? t('Pull {0}', repo.name) : t('Push {0}', repo.name)
  bindTip(button, tip)
  // Same key as the header's Sync / Push / Pull buttons, so both spin together.
  pendingClick(button, tip, () => {
    if (both) return run(repo.path, 'scm.sync', { path: repo.path }, 120000)
    if (repo.behind) return run(repo.path, 'scm.pull', { path: repo.path }, 120000)
    return run(repo.path, 'scm.push', { path: repo.path, branch: repo.branch }, 120000)
  })
  return button
}

function syncState(item) {
  return item.behind ? ' behind' : item.ahead ? ' ahead' : ''
}

function buildTree(files) {
  const root = { kind: 'folder', name: '', path: '', children: [] }
  for (const file of files) {
    const parts = file.path.replace(/\/$/, '').split('/').filter(Boolean)
    let folder = root
    for (let i = 0; i < parts.length - 1; i++) {
      const name = parts[i]
      const path = parts.slice(0, i + 1).join('/')
      let next = folder.children.find((child) => child.kind === 'folder' && child.name === name)
      if (!next) {
        next = { kind: 'folder', name, path, children: [] }
        folder.children.push(next)
      }
      folder = next
    }
    folder.children.push({ kind: 'file', file })
  }
  sortTree(root.children)
  return root.children
}

function sortTree(nodes) {
  nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    const left = a.kind === 'folder' ? a.name : a.file.path
    const right = b.kind === 'folder' ? b.name : b.file.path
    return left.localeCompare(right)
  })
  for (const node of nodes) if (node.kind === 'folder') sortTree(node.children)
}

function ago(ms) {
  const sec = Math.min(0, Math.round((ms - Date.now()) / 1000))
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]
  for (const [unit, size] of units) if (-sec >= size) return relativeTime.format(Math.trunc(sec / size), unit)
  return relativeTime.format(0, 'second')
}
