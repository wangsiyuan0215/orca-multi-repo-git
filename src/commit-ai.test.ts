import { assert, test } from 'orca/testing'
import { agentSpec, parseCommitMessage, splitArgs, stopCommitMessage } from './commit-ai'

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
