# AGENTS.md — Multi-Repo Git (Orca plugin)

Agent-facing context for this repo.

## What this is

Orca plugin that adds a **Git panel to Orca's right sidebar**: local changes, commit, and branches for every Git repo in the focused workspace, laid out like Cursor / VS Code Source Control plus GitLens' branch view.

- **Plugin name:** Multi-Repo Git (`orca-plugin.json` `name`)
- **Plugin id:** `multi-repo-git` (panel id `multi-repo-git`); loaded locally as `local.multi-repo-git` (Orca names the publisher after the install source: GitHub/GitLab owner, or `local` for a folder)
- **Current version:** see `orca-plugin.json` (do not hardcode here)
- **Runtime:** Orca plugin manifest v2, `pluginApi: 1`, `engines.orca >=1.4.291`, `execution: "trusted-worker"`. Worker is TypeScript (`src/worker.ts`, run by Orca, no build step); the panel is plain HTML/CSS/JS (`src/panel.html` + `src/panel/*.css` + `src/panel/*.js`, `ui: "html"`, `whenHidden: "keep"`).
- **Capabilities:** `workspace:read`, `workspace:write` (only for `editor.open`), `storage:own` (collapse/tab/view state per workspace), `notifications:show` (why `scm.syncParent` failed).
- **Network:** none of its own. `git pull/fetch/push` talk to the repo's own remotes (`autofetch.ts` runs `git fetch --prune` every 3 min for the focused workspace unless the user turned it off). The GitHub Actions and GitHub Issues panes run the user's own `gh` CLI (its auth, its api.github.com calls) only while that pane is open. No telemetry.
- **Platforms:** macOS, Windows and Linux are all supported; CI (`.github/workflows/test.yml`) runs `orca plugin validate`, `orca plugin test` and the 100% coverage gate on Ubuntu and Windows against pinned Orca `ORCA_VERSION`; the local macOS pre-push hook runs the same gate before every push and release.

## Business problem

Orca's built-in Source Control covers one repo. Workspaces here hold a parent repo plus many nested repos/submodules (e.g. a monorepo-style folder with a dozen child repos). The user wants, in one panel:

1. Every repo's changes, commit box, and Cursor-order actions (sync, pull, commit, refresh, ⋯ more)
2. A Repositories pane with local / remote / stash / tag tabs, commit history (paged), and per-commit files
3. GitLens-style right-click menus on repos and branches for the git operations that make sense locally
4. A GitHub Actions pane (collapsed by default): every branch of each repo, its latest workflow runs, jobs, re-run / cancel
5. A GitHub Issues pane below it (collapsed by default): every GitHub repo's open / closed issues with totals, 10 per page, and clicking one opens it in Orca's built-in browser
6. Theme (light/dark) and language (zh / en) that follow Orca

## Architecture (one sentence)

The panel polls the worker every 4 s → `worker.ts` resolves the focused local workspace, scans it for repos (cached), and runs `git` only inside repos that scan returned → the panel re-renders only when the data changed.

```text
┌──────────────────────────────┐   orca.plugin.request('scm.*')   ┌──────────────────────────────┐
│ src/panel.html (sandboxed UI) │ ───────────────────────────────► │ src/worker.ts (trusted)       │
│  state → render() DOM         │ ◄─────────────────────────────── │  locateWorkspace / knownRepos │
│  orca.storage, orca.locale    │   'scm.changed' (panels.post)    │  withRepo → lock → git.ts     │
└──────────────────────────────┘                                   └──────────────┬───────────────┘
                                                                                  │ spawnSync / execFile
                                                                          real git binary (git --exec-path)
```

### Source map

| File                 | Responsibility                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `orca-plugin.json`   | Manifest: one panel `multi-repo-git`, worker `src/worker.ts`, capabilities                         |
| `src/protocol.ts`    | The panel ↔ worker contract (`PluginRequests` / `PluginPanelEvents`); both sides read it           |
| `src/worker.ts`      | Request handlers and input validation                                                              |
| `src/workspace.ts`   | Focused-workspace resolution, repo-list cache (`knownRepos`), `withRepo` guard, per-repo lock      |
| `src/status-bar.ts`  | Parent-repo status-bar item (own 4 s timer) and the "Sync Parent Repository" command                 |
| `src/autofetch.ts`   | Background `git fetch --prune` every 3 min (toggle in the panel's view menu, stored as `autoFetch`); `fetchSettled()` makes user actions wait for a running fetch, called inside the repo lock |
| `src/git.ts`         | All git operations: status/refs/commits/stash parsing, mutations, `runOp` allowlist, `safeRef`     |
| `src/exec.ts`        | Child processes: git runner (`gitBin`/`git`/`gitAsync`/`gitOk`, concurrency cap), `GitError`, `findBinary`, `commandLine` (Windows `.cmd`) |
| `src/scan.ts`        | Repo discovery: `scanRepos` / `findRepos`, bounded in depth and count                              |
| `src/icons.ts`       | Lucide chrome icons + active Orca file-icon theme (reads Orca's profile SQLite settings, cached 2 s) |
| `src/icon-data.ts`   | Lookup tables only: file name / extension → Lucide icon, Lucide SVG bodies (`LUCIDE`); new chrome icons go here |
| `src/commit-ai.ts`   | AI commit message via the agent configured in Orca's Source Control AI settings                    |
| `src/github.ts`      | GitHub Actions and Issues via `gh` (`MULTI_REPO_GIT_GH` overrides the binary): remote → `owner/name`, runs/jobs, one GraphQL query per repo for open/closed issues with totals and paging, 30 s cache, re-run/cancel of listed runs only |
| `src/panel.html`     | Panel entry: markup shell only, loads the `src/panel/*.css` sheets and `src/panel/*.js` scripts in order |
| `src/panel/*.css`    | Panel styles per area, loaded in `panel.html` order (later sheets win ties): `base` (theme variables, page, progress), `panes` (frame, rows, icons, tree guides), `changes`, `actions`, `issues`, `branches`, `overlays`, `popups`, `motion` (keyframes, transitions, pending states, reduced motion; must stay last) |
| `src/panel/*.js`     | Panel logic as classic scripts sharing one global scope, loaded in `panel.html` order: `i18n` (ZH dictionary, `t()`), `core` (state, `patch()`), `data` (polling, worker requests), `render` (pane frame, repo header, shared file list), `changes` (Changes pane), `actions` (GitHub Actions), `issues` (GitHub Issues), `branches` (Repositories), `overlays` (toast, tooltip, hover card), `popups` (menu engine, confirm, text prompt, branch picker), `menus` (menu contents), `dom` (helpers), `boot` (event wiring + first refresh, must stay last) |
| `src/*.test.ts`      | `orca/testing` tests (git, exec, worker, icons, commit-ai, github)                                 |
| `src/test-support.ts` | Test-only helpers: `nodeBin` (cross-platform fake executable), `useSettings` (temp Orca settings DB) |
| `.github/workflows/test.yml` | CI: validate + test with the 100% coverage gate on Ubuntu and Windows against pinned Orca `ORCA_VERSION`; each OS job enforces the gate itself |
| `.github/scripts/coverage.mjs` | Coverage gate: merges `NODE_V8_COVERAGE` dirs, fails below 100% and lists every line/column not run |
| `docs/images/`       | README / listing screenshots, made from a fake demo workspace only                                 |
| `.orca/`             | Generated typings (`orca plugin types`), local screenshots, `demo-child` nested repo for manual testing — git-ignored |

## Worker requests (contract in `src/protocol.ts`)

| Request              | What it does                                                                 |
| -------------------- | ---------------------------------------------------------------------------- |
| `scm.snapshot`       | Focused workspace + one `git status` summary per repo (parallel, 16 lanes)    |
| `scm.ui`             | Chrome icons, view mode, AI toggle, folder/file icons                        |
| `scm.repo`           | Files (status), branches/remotes/tags (one `for-each-ref`), stashes          |
| `scm.commits`        | `{ commits, more }`, 10 per page (`COMMIT_PAGE`), `skip` for "Load more"; `range: incoming/outgoing` = commits vs `@{upstream}` |
| `scm.commitFiles`    | Files of a commit or stash                                                   |
| `scm.commitInfo`     | Hover card: author, full message, refs, file/line stats (merges vs 1st parent) |
| `scm.stage/unstage/stageAll/discard/discardAll/commit/pull/fetch/push/sync/checkout` | The basic actions |
| `scm.op`             | Allowlisted branch/tag/stash ops (`GIT_OPS` in `git.ts`): pullBranch, setUpstream, merge, rebase, reset (mixed), rename/delete/create branch, create/delete tag, stash push/apply/pop/drop, force push (`--force-with-lease`), revert |
| `scm.patch`          | `git format-patch -1 --stdout` (or `stash show -p`) for "Create Patch…"       |
| `scm.generate`       | AI commit message with Orca's configured agent, model and agentArgs         |
| `scm.generateStop`   | Kills the running commit-message agent for that repo                         |
| `scm.open`           | Opens a Changes file's native diff via the Orca CLI, otherwise `editor.open`; with `hash`, writes that commit's/stash's copy to `<git dir>/orca-multi-repo-git/<sha>/` (pruned after 24 h) and opens it, since `editor.open` refuses paths outside the workspace |
| `scm.actions`        | Per GitHub repo: all local branches (plus a remote branch picked via "View Actions" in `views`), each with its last 10 runs from one repo-wide `gh run list` grouped by `headBranch`; `fresh` skips the 30 s cache, `paths` refreshes only those repos |
| `scm.actionJobs`     | `gh run view --json jobs` for a run `scm.actions` listed                      |
| `scm.actionOp`       | `rerunFailed` / `rerun` / `cancel` on a listed run whose state allows it       |
| `scm.issues`         | Per GitHub repo: open and closed issues with totals (`gh api graphql`, 10 per page); `pages` = repo → loaded pages per status (cursor-chunked past 100), `fresh` skips the 30 s cache, `paths` refreshes only those repos |
| `scm.issueOpen`      | Opens `https://github.com/<slug>/issues/<number>` in an Orca browser tab via `orca browser tab create --worktree path:<workspace> --focus --json`; returns `opened: false` when the CLI cannot |

Every mutation returns the fresh `ScmRepoDetail` and posts `scm.changed`. The Actions and Issues panes poll on their own (30 s, only while open), never in the 4 s poll.

## Performance contract (measured 2026-12-22)

Baseline one poll (15 repos expanded, 40 dirty files each, + one commit list): **22.4 s → 0.22 s**. Keep it there:

- **Never spawn `/usr/bin/git` directly.** On macOS it is an xcrun shim (~32 ms per spawn vs ~3 ms). `gitBin()` resolves the real binary once via `git --exec-path` (macOS only; Windows and Linux use the PATH `git`); route every git call through `git()` / `gitAsync()` / `gitOk()`.
- **Requests must not build a snapshot.** `requireLocalWorkspace` only resolves the workspace; `withRepo` checks against `knownRepos()` (30 s TTL, forced re-walk only when a path is unknown).
- One `git status` per repo for summaries (upstream comes from the `-b` header); one `for-each-ref` for all refs. Do not add per-repo git calls to the poll path without measuring.
- Icons are cached by basename and chrome SVGs once; settings re-read at most every 2 s.
- The panel skips `render()` when its data signature is unchanged (minute bucket included so relative times refresh; unchanged detail/commit/file/action objects reuse their cached JSON), and otherwise patches the DOM instead of replacing it, so unchanged rows are not repainted.
- A ref change keeps the loaded commits and files on screen and reloads them in the background; never clear a cache that is on screen (it blanks the list for a frame).
- GitHub Actions: one `gh run list` per GitHub slug per repo (grouped by `headBranch`, limit scaled by branch count, 16 lanes), never one per branch; collapsed branches do not build run rows; a re-run/cancel refreshes only that repo (`paths`).
- GitHub Issues: one GraphQL query per repo returns both open and closed first pages and totals in a single `gh` call; loading more refreshes only that repo (`paths`), collapsed repos do not build rows, and pages already loaded stay in the panel's UI state so switching open/closed does not refetch.

To re-measure: temporarily add a `src/zz-bench.test.ts` that builds a synthetic workspace and times `scm.snapshot` + `scm.repo` per repo through `mountWorker`; delete it afterwards (it adds ~40 s to `orca plugin test`).

## Develop & verify

```bash
O=/Applications/Orca.app/Contents/Resources/bin/orca   # `orca` is not on PATH on this machine
$O plugin validate .
$O plugin test .        # orca/testing, must stay green
$O plugin check .
$O plugin dev watch .   # load + stream logs/reloads (interactive)
```

Panel script has no type check: after editing `src/panel/*.js`, at least syntax-check it:

```bash
for f in src/panel/*.js; do node --check "$f"; done
```

Coverage of the gated files (`GATED` in `.github/scripts/coverage.mjs`; add every new worker-side `.ts` there) must stay at 100%. Every CI matrix job (Ubuntu and Windows) enforces the gate on its own coverage, and the local macOS pre-push hook enforces it before every push. A quick local look:

```bash
rm -rf /tmp/mrg-cov && NODE_V8_COVERAGE=/tmp/mrg-cov $O plugin test . && node .github/scripts/coverage.mjs /tmp/mrg-cov
```

`npx -p typescript tsc --noEmit -p .` reports missing `@types/node` (no `package.json` here); filter those out, anything else is real.

Cross-platform rules (CI enforces them):

- Paths: compare with `isInside()` (handles other Windows drives), never `startsWith('/')`; send repo-relative paths to the panel with `/`.
- Child processes: `.cmd`/`.bat` programs (npm agent shims, Windows `orca.cmd`) go through `commandLine()` in `exec.ts`; look binaries up with `findBinary()` (PATHEXT aware); stop process trees with `taskkill /T` on Windows. Orca's CLI is `orca` (macOS), `orca.cmd` (Windows), `orca-ide` (Linux).
- Tests: fake executables via `nodeBin()`, never `#!/bin/sh` scripts; directory symlinks as `'junction'`; guard OS-only checks with `process.platform`.

New user-visible text: add the English key to `t('…')` **and** its Chinese entry in the `ZH` dictionary in `src/panel/i18n.js`. Worker error messages are English; add common ones to `ZH` so `t(state.error)` translates them.

## Pre-push gate (local macOS)

`.githooks/pre-push` is installed on this machine (`git config core.hooksPath .githooks` plus a `.git/hooks/pre-push` symlink so TRAE sessions chain it). Every `git push` runs `orca plugin validate .`, `orca plugin test .` and `.github/scripts/coverage.mjs` (100% coverage); a failure blocks the push. The working tree must be clean. Never use `git push --no-verify`. Fresh clone: `git config core.hooksPath .githooks`. Override the Orca binary with `ORCA_BIN` if it is not at `/Applications/Orca.app`.

## Local sync (Orca dev plugin)

The folder is loaded into Orca as the development plugin `local.multi-repo-git` (`$O plugin list` shows `running  trusted-worker, dev`).

**After any code change that affects the running plugin** (panel, worker, manifest), agents must reload it end-to-end — do not wait for the user to say 同步:

1. `$O plugin validate .` and `$O plugin test .` pass.
2. `$O plugin dev reload .` — if the manifest's capabilities changed, Orca asks for `--approve <fingerprint>`; show the fingerprint to the user instead of approving silently.
3. Optionally `$O plugin shot . --panel multi-repo-git --theme light|dark --out .orca/shots/<name>.png` to look at the result.
4. If the panel still shows old UI, tell the user once to reopen the panel / reload; do not restart Orca yourself.

Rules:

- Docs-only edits (`AGENTS.md`, comments) do not require a reload.
- Plugin logs: `$O plugin logs local.multi-repo-git`.
- `.orca/demo-child` is a nested repo for manual multi-repo testing; never commit it (`.orca/` is ignored).

## Publish

Public repo `wangsiyuan0215/orca-multi-repo-git`, branch `main`, topic `orca-plugin` (lists it on onorca.dev). Commits use the personal email `siyuan0215@gmail.com` (repo-local git config).

**Release flow (required before every publish — pushing to GitHub alone is not a release; when the user says 发版, run this flow end-to-end):**

1. **Release commit:** bump `orca-plugin.json` `version` and add the user-facing CHANGELOG section `## X.Y.Z — <date>` in the same commit on `main`, then push (`git push origin main`). The push triggers `.github/workflows/test.yml` on Ubuntu + Windows; wait for that exact commit's run to finish with `success`.
2. **Local macOS gate:** run the local tests + 100% coverage gate on the same commit and clean working tree (see the platform gates below). Do not tag or publish while any platform is pending or failed.
3. **Confirm with the user:** show the proposed CHANGELOG section and wait for explicit approval; local `dev reload` / `dev load` is not a publish.
4. **Automated publish:** after approval, run `.github/workflows/publish.yml` with `workflow_dispatch` and input `version=X.Y.Z` (e.g. `gh workflow run publish.yml -f version=X.Y.Z`). It verifies the run is from `main`, `orca-plugin.json` `version` = input = the `CHANGELOG.md` section `## X.Y.Z — <date>` (extracted as GitHub Release notes; missing section/user-facing groups fail), the `vX.Y.Z` tag does not exist, a successful `test.yml` run exists for the exact `HEAD` SHA, and the `orca-plugin` topic is set; then it creates and pushes the annotated tag `vX.Y.Z` and creates the GitHub Release.
5. **Orca publish:** the Orca community catalog (`stablyai/orca-community-plugins`) is generated from the `orca-plugin` topic + pushed tag and picks up the new tag by itself — never open a PR there. (`docs/reference/plugin-authoring.md#5-publish-to-a-catalog` with `orca plugin release-entry .` is only for pinned own/custom catalogs.)
6. **Done only when:** CI tests passed, `publish.yml` succeeded (tag + GitHub Release), and the community catalog lists the new tag. Do not stop at `git push origin main`.

**Release constraint (required before every publish):**

1. **CHANGELOG / catalog / GitHub Release notes = plugin user-facing only.** Newest first: `## <version> — <date>`, grouped `### Features` / `### Bug Fixes` / `### Improvements` (omit empty groups).
2. **Do not** put non-plugin work in `CHANGELOG.md`: CI, AGENTS/docs-for-agents, publish plumbing, repo hygiene, internal refactors with no UX change.
3. **Tooling-only changes get no version bump and no release.**
4. If the pitch changes, update `orca-plugin.json` `description` and `README.md` together.
5. Bump `orca-plugin.json` `version` and write the CHANGELOG section in the same release commit.
6. **Tag only a tested commit.** CI tests Ubuntu and Windows and enforces 100% coverage on each; macOS is enforced locally by the pre-push hook. On the release commit, with a clean working tree:
   1. The `test` run for this exact commit succeeded: `gh run list --workflow test.yml --commit "$(git rev-parse HEAD)"` shows `success`.
   2. macOS tests plus the 100% coverage gate pass:

      ```bash
      rm -rf /tmp/mrg-release && NODE_V8_COVERAGE=/tmp/mrg-release/macos $O plugin test . &&
        node .github/scripts/coverage.mjs /tmp/mrg-release/macos
      ```

   If either fails or the run is still going, do not tag or create the GitHub Release.
7. **Before any real publish, the user must confirm the CHANGELOG content.** Show the proposed section and wait for explicit approval. Local `dev reload` is not a publish.

## Pending decisions / open questions

- SSH / WSL workspaces are refused (`isLocalHost`); remote support is out of scope for now.
- The ⋯ / right-click menus implement git operations only. Not implemented on purpose: worktrees (Orca owns them), PRs, AI changelog/explain, open on remote, all Compare/diff views, Share/Copy/Favorites, terminal, commit graph, search.
- Chinese covers `zh*` locales with Simplified text only.
- GitHub Actions: github.com only (no GitHub Enterprise), workflow runs only (no outside checks such as Codecov, no logs, no `workflow_dispatch`, no PRs/releases). Links open through `orca.shell.openExternal` (the panel copies the link when that API is missing).
- GitHub Issues: read-only (no create / comment / close), github.com only, issues only (PRs excluded), open and closed states only (no label or assignee filters). Clicking an issue opens it in Orca's built-in browser through the Orca CLI; when that is unavailable the panel falls back to the system browser / copying the link.

## Platform differences (required for every feature)

Every feature must account for platform differences at both the **host** level and the **OS** level. Do not assume "Orca on macOS" just because that is the local dev machine.

- **Host:** Orca versions differ in plugin API (`pluginApi`, `engines.orca`), capabilities, the panel's Electron/Chromium version (`prompt()` is unavailable, for example), and workspace/editor APIs. Use only APIs present in `.orca/types`; when a capability is missing, degrade rather than break the panel. GUI-launched Orca has a different `PATH` / env than one launched from a terminal.
- **OS:** macOS / Windows / Linux. `gitBin()` resolution must cover `git.exe` and per-OS install dirs (the xcrun shim is macOS-only). Paths go through `path.join` / `path.relative`; git output always uses `/`, so convert before passing paths to the host or `editor.open`. Account for case-insensitive file systems, CRLF / `core.autocrlf`, non-ASCII paths (`core.quotepath`), spawn argument quoting and length limits on Windows, and credential helpers / SSH agents per OS.
- Local debug commands (`/Applications/Orca.app/...`) are for this machine only; do not bake them into code.
- If a platform cannot be supported or verified, say so explicitly in the code (`shortcut:` comment) or under "Known ceilings" — never silently assume it works.

## Coding conventions for agents

- **Smallest correct diff.** No new deps (there is no `package.json`), no abstractions, no drive-by refactors.
- Worker/git code: TypeScript, strict typings from `.orca/types`; types shared with the panel live in `src/protocol.ts`.
- Panel: plain JS in `src/panel/*.js` (no modules: a top-level statement may only use what earlier scripts or its own file define; startup code goes in `boot.js`), DOM built with `createElement` + `textContent` (never inject repo/branch/file names as HTML; `innerHTML` only for SVG from `icons.ts`). Style only with `--orca-*` theme variables; colours Orca does not provide (push green) are defined per `:root` / `:root.dark`.
- Native dialogs: `confirm()` works in the panel; `prompt()` does not (Electron). Use `askText()` (inline input in the menu) for names.
- Expand/collapse motion: set `state.toggled` to the toggled key; `twist(open, key)` / `enter(el, key)` animate only that element so polling re-renders do not replay animations. Honour `prefers-reduced-motion`.
- Leave one runnable check for non-trivial logic in the matching `*.test.ts`.

## Boundaries — do not

- Do not pass arbitrary git arguments from the panel. New operations go into `GIT_OPS` / `runOp` with every ref validated by `safeRef` (blocks `-`-prefixed refs, `..`, whitespace) and file paths by `safeRepoFile`.
- Do not run git outside repos returned by the workspace scan (`withRepo`), or on SSH/WSL workspaces.
- Destructive actions (discard, reset, delete branch/tag, drop stash, force push) must confirm in the panel first; force push stays `--force-with-lease`.
- Do not read or write Orca's profile database except the read-only settings query in `icons.ts`.
- Do not restart Orca or approve plugin capabilities on the user's behalf.
- Do not commit `.orca/`, secrets, or screenshots of private repos.
- Do not put CI / AGENTS / non-UX changes into `CHANGELOG.md`, and do not publish before the user confirms the CHANGELOG.

## Quick change recipes

| Goal                                   | Touch                                                                 |
| -------------------------------------- | --------------------------------------------------------------------- |
| Repo header buttons / order            | `repoHead()` in `src/panel/render.js`                                 |
| Commit box / Changes groups            | `commitBox()`, `changeRepo()`, `groupHead()` in `src/panel/changes.js` |
| ⋯ / right-click menus                  | `repoMenu()`, `refMenu()`, `commitMenu()`, `stashActions()` in `src/panel/menus.js`; ops in `runOp()` (`git.ts`) + `GitOp` (`protocol.ts`) |
| Branch row look (counts, ⇄, colours)   | `refRow()` (`branches.js`), `syncCounts()`, `syncState()` (`dom.js`), `.ref.*` CSS |
| Commit paging                          | `COMMIT_PAGE` / `readCommits()` in `git.ts`, `loadCommits()` in `src/panel/data.js` |
| File status parsing                    | `parsePorcelain()` / `STATUS_ARGS` in `git.ts`                         |
| Repo discovery / cache                 | `scanRepos()` (`scan.ts`), `knownRepos()` / `REPO_SCAN_TTL_MS` (`workspace.ts`) |
| Strings / language                     | `ZH` dictionary + `t()` in `src/panel/i18n.js`                         |
| Theme colours / hover / motion         | `:root` variables in `src/panel/base.css`; keyframes and transitions in `src/panel/motion.css` |
| File icons                             | `src/icons.ts`; tables in `src/icon-data.ts`                           |
| AI commit message                      | `src/commit-ai.ts`                                                     |
| GitHub Actions pane                    | `src/github.ts`; `src/panel/actions.js` (`renderActions()`, `branchBlock()`, `runBlock()`, `runMenu()`), `loadActions()` in `data.js`; "View Actions" in `refMenu()` |
| GitHub Issues pane                     | `readIssues()` / `fetchIssues()` in `src/github.ts`; `src/panel/issues.js` (`renderIssues()`, `issuesRepo()`, `issueRow()`, `issueMoreBtn()`), `loadIssues()` / `issuePagesInput()` in `data.js`; `scm.issueOpen` in `worker.ts` |

## Known ceilings (intentional, see `shortcut:` comments)

- Repo detail and mutations still use `spawnSync`, so one slow repo blocks other requests while it runs.
- `findRepos` walks the whole workspace, skipping only `.git` and `node_modules`; new nested repos appear within 30 s.
- Every changed file carries its icon SVG in each poll; switch to an icon map if a huge change set nears the 1 MiB worker result.
- The panel builds a fresh tree on each data change and `patch()` morphs `#app` into it: equal subtrees stay, plain containers update in place, elements with handlers (tracked through `addEventListener`) are kept or swapped whole because their handlers close over their own subtree. Never reach a row through an ancestor captured at build time, and mirror any DOM property state the render depends on into an attribute (see the commit box's `data-value`). Collapsing has no exit animation.
- Polling every 4 s; Orca has no git status event.
