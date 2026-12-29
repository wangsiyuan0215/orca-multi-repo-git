// GitHub Actions through the user's own `gh` CLI: the plugin holds no token, gh talks to api.github.com.
import { execFile } from 'node:child_process'
import { commandLine, findBinary } from './exec'
import { mapLimit, readActionBranches } from './git'
import type { ActionBranch, ActionJob, ActionOp, ActionRun, ActionsSnapshot, RepoActions, RunState } from './protocol'

const GH_TIMEOUT_MS = 20_000
const ACTIONS_TTL_MS = 30_000
const ACTIONS_CONCURRENCY = 16
const RUN_LIMIT = 10
/** One repo-wide run list per GitHub slug; runs are grouped by `headBranch` instead of one gh call per branch. */
const REPO_RUN_LIMIT = 100
const RUN_FIELDS = 'databaseId,workflowName,displayTitle,event,status,conclusion,createdAt,updatedAt,url,headBranch'
const RUNNING_JOBS_TTL_MS = 10_000
const FAILED = new Set(['failure', 'timed_out', 'startup_failure'])

type RawRun = {
  databaseId: number
  workflowName: string
  displayTitle: string
  event: string
  status: string
  conclusion: string | null
  createdAt: string
  updatedAt: string
  url: string
  headBranch: string
}

/** A job as the REST API returns it (`gh api …/runs/{id}/jobs`, ~3x faster than `gh run view --json jobs`). */
type RawJob = {
  id: number
  name: string
  status: string
  conclusion: string | null
  started_at: string | null
  completed_at: string | null
  html_url: string
}

class GhUnavailable extends Error {
  constructor(readonly state: 'missing' | 'unauthenticated') {
    super(state === 'missing' ? 'GitHub CLI (gh) is not installed.' : 'Run gh auth login to sign in to GitHub.')
  }
}

// shortcut: one entry per repo + viewed branch, never pruned; bounded by the branches someone picks to view
const cache = new Map<string, { at: number; value: Promise<RepoActions | null>; signal?: AbortSignal }>()
// shortcut: one entry per run attempt someone expanded, never pruned; a few KB each
const jobsCache = new Map<string, { at: number; final: boolean; value: Promise<ActionJob[]> }>()

/** `owner/name` of a github.com remote URL, else null. */
export function githubSlug(url: string): string | null {
  // shortcut: github.com only; GitHub Enterprise hosts need `gh -R host/owner/name` and a host allowlist
  const match =
    /^(?:https?:\/\/(?:[^@/]+@)?(?:www\.)?github\.com\/|(?:ssh:\/\/)?git@(?:ssh\.)?github\.com(?::\d+)?[:/])([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      url.trim()
    )
  return match ? `${match[1]}/${match[2]}` : null
}

export function stateOf(status: string, conclusion: string | null): RunState {
  if (status.toLowerCase() !== 'completed') return 'running'
  const result = (conclusion ?? '').toLowerCase()
  if (result === 'success') return 'passed'
  if (result === 'cancelled') return 'cancelled'
  return FAILED.has(result) ? 'failed' : 'idle'
}

export async function readActions(repos: { path: string; view?: string }[], fresh = false, signal?: AbortSignal): Promise<ActionsSnapshot> {
  let gh: ActionsSnapshot['gh'] = 'ok'
  const rows = await mapLimit(repos, ACTIONS_CONCURRENCY, async ({ path, view }) => {
    try {
      return await cached(path, view, fresh, signal)
    } catch (error) {
      if (error instanceof GhUnavailable) gh = error.state
      return null
    }
  })
  signal?.throwIfAborted()
  return { gh, repos: gh === 'ok' ? rows.filter((row): row is RepoActions => row !== null) : [] }
}

export async function readJobs(path: string, runId: number): Promise<ActionJob[]> {
  const { branch, run } = await knownRun(path, runId)
  // A finished run's jobs never change until it is re-run, which moves updatedAt.
  const key = `${branch.slug}#${runId}#${run.updatedAt}`
  const hit = jobsCache.get(key)
  if (hit && (hit.final || Date.now() - hit.at < RUNNING_JOBS_TTL_MS)) return hit.value
  const value = gh(['api', `repos/${branch.slug}/actions/runs/${runId}/jobs?per_page=100`]).then((raw) =>
    (JSON.parse(raw) as { jobs: RawJob[] }).jobs.map(toJob)
  )
  jobsCache.set(key, { at: Date.now(), final: run.state !== 'running', value })
  value.catch(() => {
    if (jobsCache.get(key)?.value === value) jobsCache.delete(key)
  })
  return value
}

export async function runAction(path: string, runId: number, op: ActionOp): Promise<RepoActions> {
  const { repo, branch, run, view } = await knownRun(path, runId)
  const running = run.state === 'running'
  const allowed = op === 'cancel' ? running : !running && (op === 'rerun' || run.state === 'failed' || run.state === 'cancelled')
  if (!allowed) throw new Error('This run cannot do that now.')
  if (op === 'cancel') {
    // gh reports any 409 as "completed", but GitHub also answers 409 for a run still in progress whose cancel is
    // under way or that is stuck; force-cancel is GitHub's documented fallback for a run that ignores cancel.
    await gh(['run', 'cancel', String(runId), '-R', branch.slug]).catch((error: Error) => {
      if (!/cannot cancel a workflow run that is completed/i.test(error.message)) throw error
      return gh(['api', '-X', 'POST', `repos/${branch.slug}/actions/runs/${runId}/force-cancel`])
    })
  } else {
    await gh(['run', 'rerun', String(runId), '-R', branch.slug, ...(op === 'rerunFailed' ? ['--failed'] : [])])
  }
  return (await cached(path, view, true)) ?? repo
}

function cached(path: string, view: string | undefined, fresh: boolean, signal?: AbortSignal): Promise<RepoActions | null> {
  const key = path + '\0' + (view ?? '')
  const hit = cache.get(key)
  if (hit && !fresh && !hit.signal?.aborted && Date.now() - hit.at < ACTIONS_TTL_MS) return hit.value
  const value = loadRepo(path, view, signal)
  cache.set(key, { at: Date.now(), value, signal })
  value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key)
  })
  return value
}

async function loadRepo(path: string, view: string | undefined, signal?: AbortSignal): Promise<RepoActions | null> {
  signal?.throwIfAborted()
  const { branches: refs, remoteUrl } = await readActionBranches(path, view)
  const prepared = refs.map((branch) => ({ ...branch, slug: githubSlug(branch.remoteUrl) }))
  const slug = prepared.find((branch) => branch.current)?.slug || prepared.find((branch) => branch.slug)?.slug || githubSlug(remoteUrl)
  if (!slug) return null
  const counts = new Map<string, number>()
  for (const branch of prepared) {
    if (branch.slug) counts.set(branch.slug, (counts.get(branch.slug) ?? 0) + 1)
  }
  const runMaps = new Map<string, Map<string, ActionRun[]>>()
  let error: string | undefined
  await Promise.all(
    [...counts].map(async ([remote, count]) => {
      try {
        const limit = Math.min(REPO_RUN_LIMIT, Math.max(RUN_LIMIT, RUN_LIMIT * count))
        const raw = JSON.parse(
          await gh(['run', 'list', '-R', remote, '--limit', String(limit), '--json', RUN_FIELDS], signal)
        ) as RawRun[]
        const runsByBranch = new Map<string, ActionRun[]>()
        for (const item of raw) {
          const list = runsByBranch.get(item.headBranch) ?? []
          if (list.length < RUN_LIMIT) {
            list.push(toRun(item))
            runsByBranch.set(item.headBranch, list)
          }
        }
        runMaps.set(remote, runsByBranch)
      } catch (caught) {
        if (caught instanceof GhUnavailable || signal?.aborted) throw caught
        error ??= caught instanceof Error ? caught.message : String(caught)
      }
    })
  )
  signal?.throwIfAborted()
  const branches: ActionBranch[] = prepared.map((branch) => ({
    name: branch.name,
    current: branch.current,
    slug: branch.slug || slug,
    runs: branch.slug ? runMaps.get(branch.slug)?.get(branch.target) ?? [] : []
  }))
  return { path, slug, branches, ...(error ? { error } : {}) }
}

/** Only runs this worker listed for the repo, never an id the panel made up. */
async function knownRun(
  path: string,
  runId: number
): Promise<{ repo: RepoActions; branch: ActionBranch; run: ActionRun; view?: string }> {
  for (const [key, entry] of cache) {
    if (!key.startsWith(path + '\0')) continue
    const repo = await entry.value.catch(() => null)
    for (const branch of repo?.branches ?? []) {
      const run = branch.runs.find((item) => item.id === runId)
      if (run) return { repo: repo as RepoActions, branch, run, view: key.slice(path.length + 1) || undefined }
    }
  }
  throw new Error('Unknown workflow run.')
}

function toRun(raw: RawRun): ActionRun {
  return {
    id: raw.databaseId,
    workflow: raw.workflowName,
    title: raw.displayTitle,
    event: raw.event,
    state: stateOf(raw.status, raw.conclusion),
    createdAt: time(raw.createdAt),
    updatedAt: time(raw.updatedAt),
    url: raw.url
  }
}

function toJob(raw: RawJob): ActionJob {
  const state = stateOf(raw.status, raw.conclusion)
  const start = time(raw.started_at)
  const end = state === 'running' ? Date.now() : time(raw.completed_at)
  return {
    id: raw.id,
    name: raw.name,
    state,
    seconds: start && end ? Math.max(0, Math.round((end - start) / 1000)) : null,
    url: raw.html_url
  }
}

/** gh reports unset times as 0001-01-01, the REST API as null. */
function time(value: string | null | undefined): number | null {
  const ms = Date.parse(value ?? '')
  return ms > 0 ? ms : null
}

function gh(args: string[], signal?: AbortSignal): Promise<string> {
  return new Promise((resolveGh, reject) => {
    const bin = findBinary(process.env.MULTI_REPO_GIT_GH || 'gh')
    if (!bin) throw new GhUnavailable('missing')
    const command = commandLine(bin, args)
    const options = {
      encoding: 'utf8' as const,
      timeout: GH_TIMEOUT_MS,
      // shortcut: abort kills only the direct child; a .cmd/.bat MULTI_REPO_GIT_GH shim on Windows leaves its gh running
      signal,
      maxBuffer: 8 * 1024 * 1024,
      windowsVerbatimArguments: command.windowsVerbatimArguments,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1' }
    }
    execFile(command.file, command.args, options, (error, stdout, stderr) => {
      if (!error) return resolveGh(stdout)
      const detail = (stderr || error.message).trim()
      reject(/gh auth login|not logged in/i.test(detail) ? new GhUnavailable('unauthenticated') : new Error(detail.split('\n')[0]))
    })
  })
}
