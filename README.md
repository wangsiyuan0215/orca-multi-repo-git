# Multi-Repo Git

![Multi-Repo Git for Orca](docs/images/hero.png)

**Source Control for every repo in your workspace, in one Orca sidebar panel.**

Monorepo-with-submodules? A parent folder holding a dozen service repos? Orca's built-in Source Control shows one repo at a time. Multi-Repo Git finds every Git repo, nested repo and submodule in the focused workspace and gives each one its own changes list, commit box, branches and history, laid out like Cursor / VS Code Source Control with a GitLens-style branch view. The status bar shows the parent repo's branch; click it to sync.

![Multi-Repo Git in Orca's right sidebar](docs/images/overview-light.png)

## Install

```sh
orca plugin install wangsiyuan0215/orca-multi-repo-git
```

Then open **Multi-Repo Git** from Orca's right sidebar. The status bar shows the parent repository branch.

## Features

- **All repos, one panel.** Parent repo, nested child repos and submodules are discovered automatically; new repos appear within 30 seconds. A workspace with one repo still collapses Changes and Repositories.
- **Changes like Cursor / VS Code.** Staged and unstaged files per repo, tree or list view, stage / unstage / discard, click a changed file to open its diff in the editor.
- **Commit from anywhere.** Commit box per repo with `⌘↵`, plus Sync, Stash, Refresh and ⋯ on each Changes header. Pull, Fetch and Push stay on the Repositories header.
- **Auto fetch.** Every 3 minutes the repos of the focused workspace are fetched in the background, so the ahead / behind counts follow the remotes. Turn it off in the panel's view menu.
- **Status bar sync.** The parent branch stays in the status bar. Hover shows the remote URL and branch; click to fetch, merge a diverged upstream, then push. While it runs the item says Loading… / 加载中….
- **AI commit messages.** Uses the agent, model and arguments you configured in Orca's Source Control AI settings. Click again to stop.
- **Repositories pane.** Local branches, remotes, stashes and tags per repo, with ahead/behind counts and upstream tracking.
- **Commit history.** Paged commit list per branch with Incoming / Outgoing commits on top, files per commit, and a GitLens-style hover card with author, full message, refs and line stats.
- **Right-click menus.** Checkout, merge, rebase, reset, rename / delete / create branch, tags, stash push / apply / pop / drop, force push (`--force-with-lease`), revert, create patch.
- **GitHub Actions pane.** Collapsed by default. Shows the latest 10 workflow runs of each repo's checked-out branch, or any branch via **View Actions** in the branch right-click menu. Expand a run to see its jobs; re-run failed jobs or all jobs, cancel a running run, or open it on GitHub. Refreshes every 30 seconds while open. Uses your own [GitHub CLI](https://cli.github.com) (`gh auth login`).
- **GitHub Issues pane.** Collapsed by default, below Actions. Every GitHub repo's issues split into Open / Closed tabs with totals, 10 per page with **Load more** (each status keeps its own pages). Shows number, title, author, labels, comment count and update time; click an issue to open it in Orca's built-in browser, right-click for Open on GitHub / Copy Link. Refreshes every 30 seconds while open; read-only, PRs excluded. Uses `gh`.
- **Feels native.** Follows Orca's light / dark theme and file-icon theme; English and Simplified Chinese. Runs on macOS, Windows and Linux.
- **Fast.** One poll across 15 repos with 40 changed files each takes about 0.2 s.

| Commit hover card | Repo actions |
| --- | --- |
| ![Commit hover card](docs/images/commit-hover.png) | ![Repo ⋯ menu](docs/images/repo-menu.png) |

| Dark theme | Branch menu | 中文界面 |
| --- | --- | --- |
| ![Dark theme](docs/images/overview-dark.png) | ![Branch right-click menu](docs/images/branch-menu-dark.png) | ![Chinese UI](docs/images/overview-zh.png) |

| GitHub Actions |
| --- |
| ![GitHub Actions pane with a failed run expanded into its jobs](docs/images/actions-dark.png) |

## Permissions

| Capability | Why |
| --- | --- |
| `workspace:read` | Find the focused workspace and its repos |
| `workspace:write` | Open a clicked file in Orca's editor |
| `storage:own` | Remember collapsed sections, tabs and view mode per workspace |
| `notifications:show` | Tell you why syncing the parent repository from the status bar failed |

The plugin makes no network calls of its own. `git fetch / pull / push` talk only to your repos' own remotes (a background `git fetch` every 3 minutes unless you turn Auto fetch off). The GitHub Actions and GitHub Issues panes run your own `gh` CLI, with its login, only while the pane is open. No telemetry.

Destructive actions (discard, reset, delete branch or tag, drop stash, force push, cancel a workflow run) always ask for confirmation first.

## Limits

- Local workspaces only; SSH and WSL workspaces are not supported yet.
- Clicking a file in Changes opens Orca's diff tab. Commit and stash files still open the source file. If the file has no remaining change, or the diff cannot be opened, the source file opens instead.
- The panel polls every 4 seconds while focused, and less often when it is in the background or a refresh is slow (Orca has no Git status event). Workspace scan looks at most 3 folders deep and 64 repos.
- GitHub Actions: github.com repos only (no GitHub Enterprise), workflow runs only (no third-party checks, logs or manual dispatch). Needs `gh` installed and signed in; otherwise the pane says how to fix it.
- GitHub Issues: read-only, github.com repos only, issues only (no pull requests), Open / Closed states only. Needs `gh` installed and signed in. Clicking an issue opens Orca's built-in browser via the Orca CLI; without that it falls back to the system browser.

## Develop

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

The worker (`src/worker.ts`, `src/git.ts`) runs local `git`; the panel is plain HTML/CSS/JS (`src/panel.*`); `src/protocol.ts` types both sides.

## License

[MIT](LICENSE)
