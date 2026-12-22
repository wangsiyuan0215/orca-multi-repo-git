import { assert, test } from 'orca/testing'
import { chromeIcons, resolveFileIcon } from './icons'

test('returns chrome icons and a file icon svg', () => {
  const chrome = chromeIcons()
  assert.equal(chrome['refresh-cw']?.includes('<svg'), true)
  assert.equal(chrome['folder-git-2']?.includes('<svg'), true)
  assert.equal(chrome['undo-2']?.includes('<svg'), true)
  assert.equal(resolveFileIcon('README.md').svg.includes('<svg'), true)
})
