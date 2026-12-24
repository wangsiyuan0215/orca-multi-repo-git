// Child processes: the git runner (real binary, per-repo env, concurrency cap), binary lookup and Windows .cmd quoting.
import { execFile, spawnSync } from 'node:child_process'
import { accessSync, constants, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'

export const GIT_TIMEOUT_MS = 30_000
const GIT_MAX_BUFFER = 64 * 1024 * 1024
const GIT_CONCURRENCY = 8

export class GitError extends Error {
  readonly code = 'action_failed'
  constructor(message: string) {
    super(message)
    this.name = 'GitError'
  }
}

export function gitAllowDiff(repo: string, args: string[]): string {
  try {
    return git(repo, args)
  } catch {
    return ''
  }
}

export async function gitAllowDiffAsync(repo: string, args: string[]): Promise<string> {
  try {
    return await gitAsync(repo, args)
  } catch {
    return ''
  }
}

let gitBinary = ''

export function gitBin(): string {
  return (gitBinary ||= realGit(process.platform))
}

// macOS /usr/bin/git is an xcrun shim that costs ~30 ms per spawn; the exec-path binary is the real git.
// Elsewhere keep the PATH git: Git for Windows' libexec git.exe needs the DLL path its wrapper sets up.
// A failed spawn leaves stdout null, which names no file, so the PATH git is used.
export function realGit(
  platform: string,
  execPath = (): string => String(spawnSync('git', ['--exec-path'], { encoding: 'utf8', timeout: GIT_TIMEOUT_MS }).stdout).trim()
): string {
  if (platform !== 'darwin') return 'git'
  const real = join(execPath(), 'git')
  return existsSync(real) ? real : 'git'
}

// core.quotepath=false: print non-ASCII paths as UTF-8 instead of quoted octal escapes, whatever the user's git config says.
export function gitArgs(repo: string, args: string[]): string[] {
  return ['-C', repo, '-c', 'core.quotepath=false', ...args]
}

export function spawnOptions(timeout: number, repo: string) {
  const ceiling = dirname(resolve(repo))
  const GIT_CEILING_DIRECTORIES = [ceiling, process.env.GIT_CEILING_DIRECTORIES].filter(Boolean).join(delimiter)
  return {
    encoding: 'utf8' as const,
    timeout,
    maxBuffer: GIT_MAX_BUFFER,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', GIT_CEILING_DIRECTORIES }
  }
}

export function gitOk(repo: string, args: string[]): boolean {
  return spawnSync(gitBin(), gitArgs(repo, args), spawnOptions(GIT_TIMEOUT_MS, repo)).status === 0
}

let gitActive = 0
const gitWait: (() => void)[] = []

async function withGitSlot<T>(work: () => Promise<T>): Promise<T> {
  while (gitActive >= GIT_CONCURRENCY) await new Promise<void>((resolveWait) => gitWait.push(resolveWait))
  gitActive++
  try {
    return await work()
  } finally {
    gitActive--
    gitWait.shift()?.()
  }
}

export function gitAsync(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): Promise<string> {
  if (!existsSync(join(repo, '.git'))) return Promise.reject(new GitError(`Not a git repository: ${repo}`))
  return withGitSlot(
    () =>
      new Promise((resolveGit, reject) => {
        execFile(gitBin(), gitArgs(repo, args), spawnOptions(timeout, repo), (error, stdout, stderr) => {
          if (error) reject(new GitError((stderr || stdout || error.message).trim()))
          else resolveGit(stdout)
        })
      })
  )
}

export function git(repo: string, args: string[], timeout = GIT_TIMEOUT_MS): string {
  if (!existsSync(join(repo, '.git'))) throw new GitError(`Not a git repository: ${repo}`)
  // shortcut: mutations and repo detail still use spawnSync and block the worker per call; move them to gitAsync if a slow repo stalls other requests
  const result = spawnSync(gitBin(), gitArgs(repo, args), spawnOptions(timeout, repo))
  if (result.error) throw new GitError(result.error.message)
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || `git ${args[0]} failed`).trim()
    throw new GitError(detail)
  }
  return result.stdout
}

// Where agent installers put binaries that a GUI-launched Orca may not have on PATH.
export function agentDirs(): string[] {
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
