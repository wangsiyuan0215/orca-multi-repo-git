import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { mock } from 'node:test'
import { assert, test } from 'orca/testing'
import {
  agentSpec,
  commitPrompt,
  generateCommitMessage,
  parseCommitMessage,
  splitArgs,
  STOPPED,
  stopCommitMessage
} from './commit-ai'
import { commandLine, findBinary } from './exec'
import { nodeBin, resetSettings, useSettings } from './test-support'

function stagedRepo(): string {
  const repo = mkdtempSync(join(tmpdir(), 'mrg-ai-repo-'))
  writeFileSync(join(repo, 'notes.txt'), 'hello\n')
  spawnSync('git', ['init'], { cwd: repo })
  spawnSync('git', ['add', 'notes.txt'], { cwd: repo })
  return repo
}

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
  assert.deepEqual(agentSpec('claude')?.args.slice(-2), ['--model', 'sonnet'])
  assert.deepEqual(agentSpec('codex', 'o3')?.args.slice(-2), ['--model', 'o3'])
  assert.equal(agentSpec('unknown'), null)
  assert.equal(stopCommitMessage('/nowhere'), false)
})

test('splits quoted command arguments', () => {
  assert.deepEqual(splitArgs('cmd --path "a b" \'c d\' --escaped x\\ y', false), ['cmd', '--path', 'a b', 'c d', '--escaped', 'x y'])
  assert.deepEqual(splitArgs('C:\\tools\\ai.exe "C:\\a b\\x" --y', true), ['C:\\tools\\ai.exe', 'C:\\a b\\x', '--y'])
  assert.deepEqual(splitArgs('   '), [])
})

test('runs .cmd programs through cmd.exe with every argument quoted', () => {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  const previousComSpec = process.env.ComSpec
  try {
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    delete process.env.ComSpec
    assert.deepEqual(commandLine('C:\\a b\\orca.cmd', ['file', 'C:\\x & y\\f.txt']), {
      file: 'cmd.exe',
      args: ['/d', '/v:off', '/s', '/c', '""C:\\a b\\orca.cmd" "file" "C:\\x & y\\f.txt""'],
      windowsVerbatimArguments: true
    })
    assert.throws(() => commandLine('agent.CMD', ['100%']), /Cannot pass/)
    assert.deepEqual(commandLine('C:\\git\\git.exe', ['status']), { file: 'C:\\git\\git.exe', args: ['status'] })
  } finally {
    Object.defineProperty(process, 'platform', platform)
    if (previousComSpec !== undefined) process.env.ComSpec = previousComSpec
  }
})

test('clips a patch that is too large for the prompt', () => {
  const prompt = commitPrompt('main', 'M\ta.txt', 'x'.repeat(200_001), '')
  assert.match(prompt, /truncated, 1 characters omitted/)
  const empty = commitPrompt('', '', '', '')
  assert.match(empty, /Branch: \(detached\)/)
  assert.match(empty, /diff omitted/)
})

test('runs the commit-message agent outside the repository', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-test-'))
  const repo = stagedRepo()
  const record = join(dir, 'cwd.txt')
  // Path strings differ by OS (/private/var, 8.3 names); whether the repo file is in reach does not.
  nodeBin(
    dir,
    'cursor-agent',
    `const fs = require('fs'); fs.writeFileSync(${JSON.stringify(record)}, String(fs.existsSync('notes.txt'))); process.stdout.write('Add notes\\n')`
  )
  useSettings(dir, {})
  const previous = process.env.PATH
  process.env.PATH = `${dir}${previous ? delimiter + previous : ''}`
  try {
    const message = await generateCommitMessage(repo)
    assert.equal(message, 'Add notes')
    assert.equal(readFileSync(record, 'utf8'), 'false')
    assert.equal(stopCommitMessage(repo), false)
  } finally {
    resetSettings()
    process.env.PATH = previous
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('refuses when AI is off or no agent is installed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-off-'))
  const keys = ['HOME', 'USERPROFILE', 'APPDATA', 'PATH'] as const
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  try {
    useSettings(dir, { sourceControlAi: { enabled: false } })
    await assert.rejects(generateCommitMessage(dir), /disabled/)
    useSettings(dir, {})
    mkdirSync(join(dir, 'empty'))
    process.env.HOME = process.env.USERPROFILE = process.env.APPDATA = dir
    process.env.PATH = join(dir, 'empty') + delimiter
    // Machine-wide installs (e.g. /opt/homebrew/bin) can still be found; only assert when none are.
    if (!['cursor-agent', 'claude', 'codex'].some((name) => findBinary(name))) {
      await assert.rejects(generateCommitMessage(dir), /No Source Control AI agent/)
    }
  } finally {
    resetSettings()
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
    rmSync(dir, { recursive: true, force: true })
  }
})

test('runs a custom command and reports how it failed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-custom-'))
  const repo = stagedRepo()
  const agent = nodeBin(
    dir,
    'fake-ai',
    `if (process.argv[2] === 'fail') { process.stderr.write('agent broke\\n'); process.exit(3) }
process.stdout.write('Custom message\\n')`
  )
  const custom = (command: string) => useSettings(dir, { commitMessageAi: { agentId: 'custom', customAgentCommand: command } })
  try {
    custom(`"${agent}" ok`)
    assert.equal(await generateCommitMessage(repo), 'Custom message')
    custom(`"${agent}" fail`)
    await assert.rejects(generateCommitMessage(repo), /agent broke/)
    custom('')
    await assert.rejects(generateCommitMessage(repo), /command is empty/)
    custom(`"${nodeBin(dir, 'blank', `process.stdout.write('\\n')`)}"`)
    await assert.rejects(generateCommitMessage(repo), /empty commit message/)
    custom(`"${join(dir, 'missing-agent')}"`)
    await assert.rejects(generateCommitMessage(repo), /ENOENT/)
    custom('bad\u0000agent')
    await assert.rejects(generateCommitMessage(repo), /null bytes/)
    writeFileSync(join(repo, 'big.txt'), 'x\n'.repeat(75_000))
    spawnSync('git', ['add', 'big.txt'], { cwd: repo })
    custom(`"${nodeBin(dir, 'no-stdin', `process.stdout.write('Quick answer\\n')`)}"`)
    assert.equal(await generateCommitMessage(repo), 'Quick answer')
  } finally {
    resetSettings()
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('stops an agent that ignores SIGTERM', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-stop-'))
  const repo = stagedRepo()
  const ready = join(dir, 'ready')
  const stubborn = nodeBin(
    dir,
    'stubborn',
    `process.on('SIGTERM', () => {}); require('fs').writeFileSync(${JSON.stringify(ready)}, ''); setInterval(() => {}, 1000)`
  )
  useSettings(dir, { commitMessageAi: { agentId: 'custom', customAgentCommand: `"${stubborn}"` } })
  try {
    const pending = generateCommitMessage(repo)
    await assert.rejects(generateCommitMessage(repo), /already being generated/)
    const deadline = Date.now() + 20_000
    while (!existsSync(ready)) {
      assert.equal(Date.now() < deadline, true, 'the stub agent never started')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(stopCommitMessage(repo), true)
    await assert.rejects(pending, (error) => error instanceof Error && error.message === STOPPED)
  } finally {
    resetSettings()
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('stops an agent through taskkill on Windows', async () => {
  if (process.platform === 'win32') return
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-win-stop-'))
  const repo = stagedRepo()
  const ready = join(dir, 'ready')
  const pidFile = join(dir, 'pid')
  nodeBin(
    dir,
    'taskkill',
    `require('fs').writeFileSync(${JSON.stringify(pidFile)}, 'called');
const pid = Number(process.argv[process.argv.indexOf('/pid') + 1]);
try { process.kill(pid, 'SIGKILL') } catch {}`
  )
  const stubborn = nodeBin(dir, 'stubborn-win', `require('fs').writeFileSync(${JSON.stringify(ready)}, ''); setInterval(() => {}, 1000)`)
  useSettings(dir, { commitMessageAi: { agentId: 'custom', customAgentCommand: `"${stubborn}"` } })
  const previousPath = process.env.PATH
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  try {
    const pending = generateCommitMessage(repo)
    const deadline = Date.now() + 20_000
    while (!existsSync(ready)) {
      assert.equal(Date.now() < deadline, true, 'the stub agent never started')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    process.env.PATH = `${dir}${previousPath ? delimiter + previousPath : ''}`
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    try {
      assert.equal(stopCommitMessage(repo), true)
      await assert.rejects(pending, (error) => error instanceof Error && error.message === STOPPED)
      assert.equal(existsSync(pidFile), true)
    } finally {
      Object.defineProperty(process, 'platform', platform)
    }
  } finally {
    process.env.PATH = previousPath
    resetSettings()
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('stops an agent with SIGTERM on Windows', async () => {
  if (process.platform !== 'win32') return
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-posix-stop-'))
  const repo = stagedRepo()
  const ready = join(dir, 'ready')
  const stubborn = nodeBin(dir, 'stubborn-posix', `require('fs').writeFileSync(${JSON.stringify(ready)}, ''); setTimeout(() => process.exit(0), 1000)`)
  useSettings(dir, { commitMessageAi: { agentId: 'custom', customAgentCommand: `"${stubborn}"` } })
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  try {
    const pending = generateCommitMessage(repo)
    const deadline = Date.now() + 20_000
    while (!existsSync(ready)) {
      assert.equal(Date.now() < deadline, true, 'the stub agent never started')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' })
    try {
      assert.equal(stopCommitMessage(repo), true)
      await assert.rejects(pending, (error) => error instanceof Error && error.message === STOPPED)
    } finally {
      Object.defineProperty(process, 'platform', platform)
    }
    await new Promise((resolve) => setTimeout(resolve, 2100))
  } finally {
    resetSettings()
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('times out an agent that never answers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mrg-ai-timeout-'))
  const repo = stagedRepo()
  const silent = nodeBin(dir, 'silent', 'setInterval(() => {}, 1000)')
  useSettings(dir, { commitMessageAi: { agentId: 'custom', customAgentCommand: `"${silent}"` } })
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const pending = generateCommitMessage(repo)
    mock.timers.tick(110_000)
    await assert.rejects(pending, /timed out/)
  } finally {
    mock.timers.reset()
    resetSettings()
    rmSync(dir, { recursive: true, force: true })
    rmSync(repo, { recursive: true, force: true })
  }
})

test('searches POSIX agent directories when not on Windows', () => {
  if (process.platform !== 'win32') return
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
  try {
    Object.defineProperty(process, 'platform', { ...platform, value: 'linux' })
    assert.equal(findBinary('definitely-missing-agent-' + Date.now()), '')
  } finally {
    Object.defineProperty(process, 'platform', platform)
  }
})
