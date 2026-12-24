import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { assert, test } from 'orca/testing'
import { gitBin, realGit, spawnOptions } from './exec'

test('uses the real git binary on macOS only when it exists', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-exec-'))
  try {
    writeFileSync(join(dir, 'git'), '')
    assert.equal(realGit('linux'), 'git')
    assert.equal(realGit('darwin', () => dir), join(dir, 'git'))
    assert.equal(realGit('darwin', () => join(dir, 'missing')), 'git')
    assert.ok(realGit('darwin').endsWith('git'))
    assert.equal(gitBin(), gitBin())
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('stops git at the repo parent and keeps the user ceiling directories', () => {
  const previous = process.env.GIT_CEILING_DIRECTORIES
  const repo = join(tmpdir(), 'repo')
  try {
    delete process.env.GIT_CEILING_DIRECTORIES
    assert.equal(spawnOptions(1000, repo).env.GIT_CEILING_DIRECTORIES, dirname(resolve(repo)))
    process.env.GIT_CEILING_DIRECTORIES = '/elsewhere'
    assert.equal(spawnOptions(1000, repo).env.GIT_CEILING_DIRECTORIES, dirname(resolve(repo)) + delimiter + '/elsewhere')
  } finally {
    if (previous === undefined) delete process.env.GIT_CEILING_DIRECTORIES
    else process.env.GIT_CEILING_DIRECTORIES = previous
  }
})
