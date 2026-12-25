// Toasts, tooltips and the commit hover card.
const TOAST_MS = 5000
const TOAST_MAX = 5
let toastShown = ''

// Newest toast is appended at the bottom; past TOAST_MAX the oldest (top) one leaves.
function showToast(message, info = false) {
  const el = document.createElement('div')
  el.className = 'toast' + (info ? ' info' : '')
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
  if (!info) actions.append(iconBtn(chrome('copy'), t('Copy error'), () => copyText(message)))
  actions.append(iconBtn(chrome('x'), t('Close'), close))
  const bar = document.createElement('div')
  bar.className = 'toast-bar'
  el.append(iconSpan('toast-icon', chrome(info ? 'circle-check' : 'circle-x')), body, actions, bar)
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

const tip = document.getElementById('tip')

function bindRepoRemoteTip(el, repo) {
  let seq = 0
  const show = async () => {
    const token = ++seq
    let url = state.details[repo.path]?.remoteUrl
    if (url === undefined) {
      try {
        await loadRepo(repo.path)
      } catch {
        return
      }
      url = state.details[repo.path]?.remoteUrl
    }
    if (token !== seq || !el.isConnected) return
    showTip(el, url || t('No remote'))
  }
  const hide = () => {
    seq++
    hideTip()
  }
  el.addEventListener('mouseenter', () => {
    const token = ++seq
    setTimeout(() => token === seq && el.isConnected && void show(), 2000)
  })
  el.addEventListener('focus', () => void show())
  el.addEventListener('mouseleave', hide)
  el.addEventListener('blur', hide)
}

function bindTip(button, label) {
  button.setAttribute('aria-label', label)
  const show = () => showTip(button, label)
  button.addEventListener('mouseenter', show)
  button.addEventListener('focus', show)
  button.addEventListener('mouseleave', hideTip)
  button.addEventListener('blur', hideTip)
}

let tipAnchor = null

function showTip(anchor, label) {
  if (!menu.hidden || !picker.hidden || !confirmEl.hidden) return
  tipAnchor = anchor
  tip.hidden = false
  tip.textContent = label
  place(tip, anchor.getBoundingClientRect())
}

function place(el, box) {
  const width = el.offsetWidth
  const height = el.offsetHeight
  const left = Math.max(4, Math.min(box.right - width, window.innerWidth - width - 4))
  let top = box.bottom + 4
  if (top + height > window.innerHeight - 4) top = Math.max(4, box.top - height - 4)
  el.style.left = left + 'px'
  el.style.top = top + 'px'
}

function hideTip() {
  tipAnchor = null
  tip.hidden = true
}

const CARD_DELAY_MS = 600
const card = document.getElementById('card')
let cardCache = {}
let cardTimer = 0
let cardFor = ''

function bindCard(row, repo, commit) {
  row.addEventListener('mouseenter', () => {
    clearTimeout(cardTimer)
    cardTimer = setTimeout(() => showCard(row, repo, commit), card.hidden ? CARD_DELAY_MS : 0)
  })
  row.addEventListener('mouseleave', leaveCard)
}

function leaveCard() {
  clearTimeout(cardTimer)
  cardTimer = setTimeout(hideCard, 200)
}

function hideCard() {
  clearTimeout(cardTimer)
  cardFor = ''
  card.hidden = true
}

document.addEventListener('contextmenu', hideCard, true)
card.addEventListener('mouseenter', () => clearTimeout(cardTimer))
card.addEventListener('mouseleave', leaveCard)

async function showCard(row, repo, commit) {
  if (!menu.hidden || !row.isConnected) return
  const key = repo.path + '|' + commit.hash
  cardFor = key
  try {
    if (!cardCache[key]) cardCache[key] = await orca.plugin.request('scm.commitInfo', { path: repo.path, hash: commit.hash })
  } catch {
    return
  }
  if (cardFor !== key || !row.matches(':hover')) return
  hideTip()
  fillCard(cardCache[key], commit.hash.startsWith('stash@') ? commit.hash : '')
  card.hidden = false
  const box = row.getBoundingClientRect()
  const left = Math.max(4, Math.min(pointerX - 16, window.innerWidth - card.offsetWidth - 4))
  let top = box.bottom + 2
  if (top + card.offsetHeight > window.innerHeight - 4) top = Math.max(4, box.top - card.offsetHeight - 2)
  card.style.left = left + 'px'
  card.style.top = top + 'px'
}

let pointerX = 0
document.addEventListener('mousemove', (event) => (pointerX = event.clientX), { passive: true })

function fillCard(info, stash) {
  const line = (className, ...parts) => {
    const el = document.createElement('div')
    el.className = className
    el.append(...parts)
    return el
  }
  const span = (className, text) => {
    const el = document.createElement('span')
    el.className = className
    el.textContent = text
    return el
  }
  const date = info.committedAt ? new Date(info.committedAt) : null
  const when = date ? ago(info.committedAt) + ' (' + date.toLocaleString(LOCALE, { dateStyle: 'long', timeStyle: 'short' }) + ')' : ''
  const author = span('card-author', info.author)
  author.title = info.email
  const files = info.added + info.modified + info.deleted
  card.replaceChildren(
    line('card-head', author, span('muted', when)),
    line(
      'card-stats',
      span('card-hash', stash || info.hash.slice(0, 7)),
      span('ahead', '+' + info.added),
      span('muted', '~' + info.modified),
      span('behind', '-' + info.deleted),
      span('muted', t('{0} files', files)),
      span('ahead', t('{0} additions', info.insertions)),
      span('behind', t('{0} deletions', info.deletions))
    ),
    line('card-message', info.message)
  )
  if (info.refs.length) card.append(line('card-refs', ...info.refs.map((ref) => span('card-ref', ref))))
}

document.addEventListener('scroll', (event) => {
  hideTip()
  hideCard()
  if (!menuContains(event.target)) closeMenu(false)
  if (!picker.hidden && !picker.contains(event.target)) closePicker()
}, true)
