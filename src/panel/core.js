// Shared panel state, the #app root and patch(), which morphs the DOM so re-renders do not flicker.
const GROUPS = [
  ['conflict', 'Merge Changes'],
  ['staged', 'Staged Changes'],
  ['changes', 'Changes'],
  ['untracked', 'Changes']
]
const TABS = [
  ['local', 'Local', 'git-branch'],
  ['remote', 'Remote', 'cloud'],
  ['stash', 'Stash', 'archive'],
  ['tag', 'Tag', 'tag']
]

const state = {
  snapshot: null,
  uiChrome: null,
  details: {},
  commits: {},
  files: {},
  repoErrors: {},
  refTokens: {},
  commitRefs: {},
  ui: {
    changes: true,
    branches: true,
    actions: false,
    issues: false,
    actionsBranch: {},
    issueState: {},
    issuePages: {},
    open: {},
    viewMode: 'list',
    tab: 'local',
    branchesH: 280,
    actionsH: 240,
    issuesH: 240,
    sortBy: 'path',
    hidden: {}
  },
  actions: null,
  actionsError: '',
  issues: null,
  issuesError: '',
  jobs: {},
  runPending: {},
  messages: {},
  generating: {},
  selected: '',
  picked: new Set(),
  busy: false,
  error: ''
}

const app = document.getElementById('app')

// Elements with handlers. Handlers close over their own subtree, so patch() keeps or swaps such an element whole.
const wired = new WeakSet()
const addListener = Element.prototype.addEventListener
Element.prototype.addEventListener = function (...args) {
  wired.add(this)
  return addListener.apply(this, args)
}

/**
 * Turns `parent`'s children into `next` touching only what changed, so unchanged rows keep their hover, focus,
 * scroll, animations and paint (a full rebuild flickers). Equal subtrees stay; plain containers update in place.
 */
function patch(parent, next) {
  const old = [...parent.childNodes]
  let i = 0
  for (const node of next) {
    // ponytail: equality look-ahead is capped at 64 siblings; a larger insert in a long list is rebuilt instead of kept
    let match = -1
    for (let j = i; j < old.length && j < i + 64; j++) {
      if (old[j].isEqualNode(node)) {
        match = j
        break
      }
    }
    if (match >= 0) {
      while (i < match) old[i++].remove()
      i++
      continue
    }
    const cur = old[i]
    if (cur?.nodeType === 3 && node.nodeType === 3) {
      cur.nodeValue = node.nodeValue
      i++
      continue
    }
    if (cur?.nodeType === 1 && node.nodeType === 1 && cur.tagName === node.tagName && !wired.has(cur) && !wired.has(node)) {
      for (const { name } of [...cur.attributes]) if (!node.hasAttribute(name)) cur.removeAttribute(name)
      for (const { name, value } of node.attributes) if (cur.getAttribute(name) !== value) cur.setAttribute(name, value)
      patch(cur, [...node.childNodes])
      i++
      continue
    }
    parent.insertBefore(node, cur || null)
  }
  while (i < old.length) old[i++].remove()
}
