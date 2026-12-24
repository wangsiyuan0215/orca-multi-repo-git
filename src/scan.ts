// Repo discovery: walks the workspace for folders holding a .git entry, bounded in depth and count.
import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SCAN_MAX_DEPTH = 3
const SCAN_MAX_REPOS = 64
// shortcut: generated folders are skipped unless that folder is itself a repo
const SCAN_SKIP = new Set(['.git', 'node_modules', 'dist', 'build', 'target', 'out', '.next', '.turbo', 'coverage', '.cache', '.output', '.nuxt'])

export function findRepos(root: string, options: { maxDepth?: number; maxRepos?: number } = {}): string[] {
  return scanRepos(root, options).repos
}

/** An unreadable or missing folder reads as empty: no repo in it, nothing to walk. */
export function readDirEntries(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

export function scanRepos(
  root: string,
  options: { maxDepth?: number; maxRepos?: number } = {}
): { repos: string[]; truncated: boolean } {
  const maxDepth = options.maxDepth ?? SCAN_MAX_DEPTH
  const maxRepos = options.maxRepos ?? SCAN_MAX_REPOS
  const found: string[] = []
  let truncated = false
  let probes = 0
  const walk = (dir: string, depth: number) => {
    if (found.length >= maxRepos) {
      if (hasRepo(dir, 0)) truncated = true
      return
    }
    const entries = readDirEntries(dir)
    if (entries.some((entry) => entry.name === '.git')) found.push(dir)
    const children = entries.filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !skipScanDir(dir, entry.name))
    if (depth >= maxDepth) {
      if (children.some((entry) => hasRepo(join(dir, entry.name), 0))) truncated = true
      return
    }
    for (let i = 0; i < children.length; i++) {
      if (found.length >= maxRepos) {
        if (children.slice(i).some((entry) => hasRepo(join(dir, entry.name), 0))) truncated = true
        return
      }
      walk(join(dir, children[i]!.name), depth + 1)
    }
  }
  const hasRepo = (dir: string, depth: number): boolean => {
    if (depth > 16 || probes > 4000) {
      truncated = true
      return false
    }
    probes++
    const entries = readDirEntries(dir)
    if (entries.some((entry) => entry.name === '.git')) return true
    return entries.some(
      (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !skipScanDir(dir, entry.name) && hasRepo(join(dir, entry.name), depth + 1)
    )
  }
  walk(resolve(root), 0)
  return { repos: found, truncated }
}

function skipScanDir(parent: string, name: string): boolean {
  if (name === '.git' || name === 'node_modules') return true
  return SCAN_SKIP.has(name) && !existsSync(join(parent, name, '.git'))
}
