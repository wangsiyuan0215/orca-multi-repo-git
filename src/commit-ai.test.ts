import { assert, test } from 'orca/testing'
import { agentSpec, parseCommitMessage, stopCommitMessage } from './commit-ai'

test('keeps only the commit message text', () => {
  assert.equal(parseCommitMessage('```\nAdd notes\n```'), 'Add notes')
  assert.equal(parseCommitMessage("Here's the commit message\nAdd notes"), 'Add notes')
  assert.equal(parseCommitMessage('Add notes\n\nWhy it changed'), 'Add notes\n\nWhy it changed')
})

test('builds the agent command from the Orca model and extra args', () => {
  assert.deepEqual(agentSpec('cursor')?.args.slice(-2), ['--model', 'auto'])
  assert.deepEqual(agentSpec('cursor', 'gpt-5', ' --foo  bar ')?.args.slice(-4), ['--model', 'gpt-5', '--foo', 'bar'])
  assert.equal(agentSpec('unknown'), null)
  assert.equal(stopCommitMessage('/nowhere'), false)
})
