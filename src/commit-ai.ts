// Generate a commit message with the same Source Control AI settings Orca uses.
import { spawn, type ChildProcess } from 'node:child_process'
import { homedir } from 'node:os'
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
  if (fenced) text = (fenced[1] ?? '').trim()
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

export function stopCommitMessage(repo: string): boolean {
  const child = running.get(repo)
  if (!child) return false
  child.kill('SIGTERM')
  return true
}

async function runAgent(agentId: string, model: string, agentArgs: string, prompt: string, cwd: string, custom: string): Promise<string> {
  if (agentId === 'custom') {
    if (!custom) throw new GitError('Custom commit-message command is empty.')
    return spawnText(custom, [], cwd, prompt)
  }
  const spec = agentSpec(agentId, model, agentArgs)
  if (!spec) throw new GitError(`Commit message AI agent "${agentId}" is not supported by this plugin.`)
  return spawnText(spec.binary, spec.args, cwd, prompt)
}

// Mirrors Orca's agent registry (buildArgs) for the agents that print plain text on stdin input.
// shortcut: agentArgs is split on whitespace, quoted arguments are not supported.
export function agentSpec(agentId: string, model = '', agentArgs = ''): { binary: string; args: string[] } | null {
  const extra = agentArgs.split(/\s+/).filter(Boolean)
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

function firstAvailableAgent(): string {
  for (const id of ['cursor', 'claude', 'codex']) {
    if (agentSpec(id)) return id
  }
  return ''
}

function spawnText(binary: string, args: string[], cwd: string, stdin: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (running.has(cwd)) return reject(new GitError('A commit message is already being generated.'))
    const child = spawn(binary, args, {
      cwd,
      env: agentEnv(),
      stdio: ['pipe', 'pipe', 'pipe']
    })
    running.set(cwd, child)
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
      reject(new GitError('Commit message generation timed out.'))
    }, GENERATE_TIMEOUT_MS)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      stdout += chunk
    })
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      running.delete(cwd)
      reject(new GitError(error.message))
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      running.delete(cwd)
      if (signal) reject(new GitError(STOPPED))
      else if (code !== 0) reject(new GitError((stderr || stdout || `${binary} failed`).trim()))
      else resolve(stdout)
    })
    child.stdin.on('error', () => {})
    child.stdin.end(stdin)
  })
}

export const STOPPED = 'Commit message generation stopped.'

function agentEnv(): NodeJS.ProcessEnv {
  const extra = [join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin']
  return {
    ...process.env,
    PATH: [process.env.PATH, ...extra].filter(Boolean).join(delimiter),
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
