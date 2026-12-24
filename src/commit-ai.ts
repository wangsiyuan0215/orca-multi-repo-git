// Generate a commit message with the same Source Control AI settings Orca uses.
import { spawn, type ChildProcess } from 'node:child_process'
import { accessSync, constants, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { readCommitDraft, GitError } from './git'
import { readOrcaSettings } from './icons'

const GENERATE_TIMEOUT_MS = 110_000
const PATCH_BUDGET = 200_000

export async function generateCommitMessage(repo: string): Promise<string> {
  const settings = readOrcaSettings()
  const source = asRecord(settings.sourceControlAi)
  const legacy = asRecord(settings.commitMessageAi)
  if (source.enabled === false || (source.enabled !== true && legacy.enabled === false)) {
    throw new GitError('Commit message AI is disabled in Orca settings.')
  }
  const action = asRecord(asRecord(source.actions).commitMessage)
  const agentId =
    stringOf(action.agentId) || stringOf(source.agentId) || stringOf(legacy.agentId) || firstAvailableAgent()
  if (!agentId) throw new GitError('No Source Control AI agent is configured.')
  const draft = readCommitDraft(repo)
  const extra = [stringOf(action.commandInputTemplate), stringOf(asRecord(source.instructionsByOperation).commitMessage), stringOf(legacy.customPrompt)]
    .map((item) => item.replace(/^\{basePrompt\}/, '').trim())
    .filter(Boolean)
    .join('\n')
  const prompt = commitPrompt(draft.branch, draft.files, draft.patch, extra)
  const model =
    stringOf(asRecord(asRecord(asRecord(source.modelOverridesByOperation).commitMessage).selectedModelByAgent)[agentId]) ||
    stringOf(asRecord(source.selectedModelByAgent)[agentId]) ||
    stringOf(asRecord(legacy.selectedModelByAgent)[agentId])
  const custom = stringOf(legacy.customAgentCommand) || stringOf(source.customAgentCommand)
  const output = await runAgent(agentId, model, stringOf(action.agentArgs), prompt, repo, custom)
  const message = parseCommitMessage(output)
  if (!message) throw new GitError('The agent returned an empty commit message.')
  return message
}

export function parseCommitMessage(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim()
  const fenced = text.match(/^```(?:\w+)?\n([\s\S]*?)\n```$/)
  if (fenced) text = fenced[1]!.trim()
  const lines = text.split('\n')
  if (lines[0] && /^(here(?:'s| is)|commit message)\b/i.test(lines[0]) && lines[0].length < 48) lines.shift()
  return lines.join('\n').trim()
}

export function commitPrompt(branch: string, files: string, patch: string, extra: string): string {
  const clipped = clip(patch.trim() || '(diff omitted — too large to read; infer the change from the file list above)', PATCH_BUDGET)
  const body = [
    'You are generating a single git commit message.',
    'Return only the commit message text. Do not include a preamble, quotes, or code fences.',
    '',
    'Rules:',
    '- First line: imperative mood, <= 72 chars, no trailing period.',
    '- Optional body: blank line, then short wrapped bullet points or prose explaining WHY.',
    '- Capture the primary user-visible or developer-visible change.',
    '- Use only the staged changes below as context.',
    '- Do not include "Co-authored-by" or other git trailers.',
    '',
    `Branch: ${branch || '(detached)'}`,
    '',
    'Staged files:',
    clip(files.trim() || '(none)', 6000),
    '',
    'Staged patch:',
    '```diff',
    clipped,
    '```'
  ].join('\n')
  return extra ? `${body}\n\nAdditional user prompt:\n${clip(extra, 4000)}` : body
}

const running = new Map<string, ChildProcess>()
const stopped = new WeakSet<ChildProcess>()

export function stopCommitMessage(repo: string): boolean {
  const child = running.get(repo)
  if (!child) return false
  terminate(child)
  return true
}

function terminate(child: ChildProcess): void {
  if (child.exitCode !== null) return
  stopped.add(child)
  if (process.platform === 'win32') {
    // Agents run under cmd.exe on Windows; only a tree kill reaches the agent itself.
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).on('error', () => {})
  } else {
    child.kill('SIGTERM')
  }
  const timer = setTimeout(() => {
    if (child.exitCode === null) child.kill('SIGKILL')
  }, 2000)
  timer.unref?.()
}

async function runAgent(agentId: string, model: string, agentArgs: string, prompt: string, repo: string, custom: string): Promise<string> {
  if (agentId === 'custom') {
    const [binary, ...args] = splitArgs(custom)
    if (!binary) throw new GitError('Custom commit-message command is empty.')
    return spawnText(binary, args, repo, repo, prompt)
  }
  const spec = agentSpec(agentId, model, agentArgs)
  if (!spec) throw new GitError(`Commit message AI agent "${agentId}" is not supported by this plugin.`)
  // shortcut: cursor-agent treats cwd as the workspace and may spend tool calls on repo rules; the patch is already in the prompt
  const cwd = mkdtempSync(join(tmpdir(), 'mrg-ai-'))
  try {
    return await spawnText(spec.binary, spec.args, repo, cwd, prompt)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}

// Mirrors Orca's agent registry (buildArgs) for the agents that print plain text on stdin input.
export function agentSpec(agentId: string, model = '', agentArgs = ''): { binary: string; args: string[] } | null {
  const extra = splitArgs(agentArgs)
  if (agentId === 'cursor') {
    return { binary: 'cursor-agent', args: ['--print', '--mode', 'ask', '--trust', '--output-format', 'text', '--model', model || 'auto', ...extra] }
  }
  if (agentId === 'claude') {
    return { binary: 'claude', args: ['-p', '--no-session-persistence', '--output-format', 'text', '--model', model || 'sonnet', ...extra] }
  }
  if (agentId === 'codex') {
    return { binary: 'codex', args: ['exec', '--ephemeral', '--skip-git-repo-check', '-s', 'read-only', '--model', model || 'gpt-5.4', ...extra] }
  }
  return null
}

// Backslash escapes only off Windows, where it is the path separator.
export function splitArgs(input: string, windows = process.platform === 'win32'): string[] {
  const args: string[] = []
  let current = ''
  let quote = ''
  let escaped = false
  for (const char of input) {
    if (escaped) {
      current += char
      escaped = false
      continue
    }
    if (char === '\\' && quote !== "'" && !windows) {
      escaped = true
      continue
    }
    if (quote) {
      if (char === quote) quote = ''
      else current += char
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      continue
    }
    if (/\s/.test(char)) {
      if (current) {
        args.push(current)
        current = ''
      }
      continue
    }
    current += char
  }
  if (current) args.push(current)
  return args
}

function firstAvailableAgent(): string {
  for (const id of ['cursor', 'claude', 'codex']) {
    const spec = agentSpec(id)
    if (spec && findBinary(spec.binary)) return id
  }
  return ''
}

// Where agent installers put binaries that a GUI-launched Orca may not have on PATH.
function agentDirs(): string[] {
  const home = homedir()
  if (process.platform === 'win32') return [join(home, '.local', 'bin'), join(process.env.APPDATA || join(home, 'AppData', 'Roaming'), 'npm')]
  return [join(home, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin']
}

/** Full path of an installed binary, searched like a shell would (PATHEXT on Windows); '' when missing. */
export function findBinary(binary: string): string {
  if (binary.includes('/') || binary.includes('\\')) return existsSync(binary) ? binary : ''
  const pathExt = (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
  const exts = process.platform !== 'win32' || pathExt.some((ext: string) => binary.toUpperCase().endsWith(ext.toUpperCase())) ? [''] : pathExt
  for (const dir of [...(process.env.PATH || '').split(delimiter), ...agentDirs()]) {
    if (!dir) continue
    for (const ext of exts) {
      const candidate = join(dir, binary + ext)
      try {
        accessSync(candidate, constants.X_OK)
        return candidate
      } catch {
        // keep looking
      }
    }
  }
  return ''
}

/**
 * Windows runs .cmd/.bat files (npm's agent shims, Orca's CLI) only through cmd.exe. Every argument
 * is quoted; quotes, % and line breaks are refused because cmd.exe would still interpret them.
 */
export function commandLine(file: string, args: string[]): { file: string; args: string[]; windowsVerbatimArguments?: true } {
  if (process.platform !== 'win32' || !/\.(cmd|bat)$/i.test(file)) return { file, args }
  const parts = [file, ...args]
  if (parts.some((part) => /["%\r\n]/.test(part))) throw new GitError('Cannot pass quotes, % or line breaks to a .cmd program.')
  return {
    file: process.env.ComSpec || 'cmd.exe',
    args: ['/d', '/v:off', '/s', '/c', `"${parts.map((part) => `"${part}"`).join(' ')}"`],
    windowsVerbatimArguments: true
  }
}

function spawnText(binary: string, args: string[], repo: string, cwd: string, stdin: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (running.has(repo)) return reject(new GitError('A commit message is already being generated.'))
    let child: ChildProcess
    try {
      const command = commandLine(process.platform === 'win32' ? findBinary(binary) || binary : binary, args)
      child = spawn(command.file, command.args, {
        cwd,
        env: agentEnv(),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsVerbatimArguments: command.windowsVerbatimArguments
      })
    } catch (error) {
      return reject(new GitError(error instanceof Error ? error.message : String(error)))
    }
    running.set(repo, child)
    let stdout = ''
    let stderr = ''
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const settle = (error: GitError | null, value = '') => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (error) reject(error)
      else resolve(value)
    }
    let timedOut = false
    timer = setTimeout(() => {
      timedOut = true
      terminate(child)
    }, GENERATE_TIMEOUT_MS)
    timer.unref?.()
    child.stdout?.setEncoding('utf8')
    child.stderr?.setEncoding('utf8')
    child.stdout?.on('data', (chunk: string) => {
      stdout += chunk
    })
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk
    })
    child.on('error', (error) => {
      running.delete(repo)
      settle(new GitError(error.message))
    })
    child.on('close', (code, signal) => {
      running.delete(repo)
      if (timedOut) settle(new GitError('Commit message generation timed out.'))
      else if (signal || stopped.has(child)) settle(new GitError(STOPPED))
      else if (code !== 0) settle(new GitError((stderr || stdout || `${binary} failed`).trim()))
      else settle(null, stdout)
    })
    child.stdin?.on('error', () => {})
    child.stdin?.end(stdin)
  })
}

export const STOPPED = 'Commit message generation stopped.'

function agentEnv(): NodeJS.ProcessEnv {
  // Windows spells it Path; a second PATH key would leave the child with two.
  const pathKey = Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH'
  return {
    ...process.env,
    [pathKey]: [process.env.PATH, ...agentDirs()].filter(Boolean).join(delimiter),
    GIT_TERMINAL_PROMPT: '0'
  }
}

function clip(value: string, max: number): string {
  if (value.length <= max) return value
  return `${value.slice(0, max)}\n...(truncated, ${value.length - max} characters omitted)`
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function stringOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}
