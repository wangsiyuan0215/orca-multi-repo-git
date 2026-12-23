import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { agentSpec, generateCommitMessage, parseCommitMessage, splitArgs, stopCommitMessage } from './commit-ai'

test('keeps only the commit message text', () => {
  assert.equal(parseCommitMessage('```\nAdd notes\n```'), 'Add notes')
  assert.equal(parseCommitMessage("Here's the commit message\nAdd notes"), 'Add notes')
  assert.equal(parseCommitMessage('Add notes\n\nWhy it changed'), 'Add notes\n\nWhy it changed')
})

test('builds the agent command from the Orca model and extra args', () => {
  assert.deepEqual(agentSpec('cursor')?.args.slice(-2), ['--model', 'auto'])
  assert.deepEqual(agentSpec('cursor', 'gpt-5', ' --foo  bar ')?.args.slice(-4), ['--model', 'gpt-5', '--foo', 'bar'])
  assert.deepEqual(agentSpec('cursor', '', '--flag "two words" \'single quoted\''), {
    binary: 'cursor-agent',
    args: ['--print', '--mode', 'ask', '--trust', '--output-format', 'text', '--model', 'auto', '--flag', 'two words', 'single quoted']
  })
  assert.equal(agentSpec('unknown'), null)
  assert.equal(stopCommitMessage('/nowhere'), false)
})

test('splits quoted command arguments', () => {
  assert.deepEqual(splitArgs('cmd --path "a b" \'c d\' --escaped x\\ y'), ['cmd', '--path', 'a b', 'c d', '--escaped', 'x y'])
  assert.deepEqual(splitArgs('   '), [])
})

test('runs the commit-message agent outside the repository', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-test-'))
  const repo = mkdtempSync(join(tmpdir(), 'mrg-ai-repo-'))
  const record = join(dir, 'cwd.txt')
  const bin = join(dir, 'cursor-agent')
  writeFileSync(join(repo, 'notes.txt'), 'hello\n')
  spawnSync('git', ['init'], { cwd: repo })
  spawnSync('git', ['add', 'notes.txt'], { cwd: repo })
  writeFileSync(bin, `#!/bin/sh\npwd > "${record}"\nprintf 'Add notes\\n'\n`)
  chmodSync(bin, 0o755)
  const previous = process.env.PATH
  process.env.PATH = `${dir}${previous ? `:${previous}` : ''}`
  try {
    const message = await generateCommitMessage(repo)
    assert.equal(message, 'Add notes')
    const cwd = readFileSync(record, 'utf8').trim()
    assert.equal(cwd === repo, false)
    assert.equal(stopCommitMessage(repo), false)
  } finally {
    process.env.PATH = previous
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})
