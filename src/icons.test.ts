import { assert, test } from 'orca/testing'
import { chromeIcons, resolveFileIcon, safeThemeSvg } from './icons'
import './test-support'

test('returns chrome icons and a file icon svg', () => {
  const chrome = chromeIcons()
  assert.equal(chrome['refresh-cw']?.includes('<svg'), true)
  assert.equal(chrome['folder-git-2']?.includes('<svg'), true)
  assert.equal(chrome['undo-2']?.includes('<svg'), true)
  assert.equal(chrome['triangle-alert']?.includes('<svg'), true)
  assert.equal(chrome.play?.includes('<svg'), true)
  assert.equal(chrome.ban?.includes('<svg'), true)
  assert.equal(chrome.file?.includes('<svg'), true)
  assert.equal(resolveFileIcon('README.md').svg.includes('<svg'), true)
})

test('uses a type icon when the theme has no mapping, else the file icon', () => {
  const js = resolveFileIcon('panel.js')
  const css = resolveFileIcon('panel.css')
  const html = resolveFileIcon('panel.html')
  const unknown = resolveFileIcon('.DS_Store')
  const generic = resolveFileIcon('file')
  assert.equal(js.svg.includes('<svg'), true)
  assert.equal(css.svg.includes('<svg'), true)
  assert.equal(html.svg.includes('<svg'), true)
  assert.notEqual(js.svg, generic.svg)
  assert.notEqual(css.svg, generic.svg)
  assert.notEqual(html.svg, generic.svg)
  assert.equal(unknown.svg, generic.svg)
})

test('rejects theme svg that can run script or load outside content', () => {
  assert.equal(safeThemeSvg('<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>')?.includes('<svg'), true)
  assert.equal(safeThemeSvg('<svg onload="alert(1)"></svg>'), null)
  assert.equal(safeThemeSvg('<svg><foreignObject></foreignObject></svg>'), null)
  assert.equal(safeThemeSvg('<svg><image href="https://evil.example/x.svg"/></svg>'), null)
  assert.equal(safeThemeSvg('<svg><a href="javascript:alert(1)"></a></svg>'), null)
})
