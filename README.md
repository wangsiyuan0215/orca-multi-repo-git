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
- **Status bar sync.** The parent branch stays in the status bar. Hover shows the remote URL and branch; click to fetch, merge a diverged upstream, then push. While it runs the item says Loading… / 加载中….
- **AI commit messages.** Uses the agent, model and arguments you configured in Orca's Source Control AI settings. Click again to stop.
- **Repositories pane.** Local branches, remotes, stashes and tags per repo, with ahead/behind counts and upstream tracking.
- **Commit history.** Paged commit list per branch, files per commit, and a GitLens-style hover card with author, full message, refs and line stats.
- **Right-click menus.** Checkout, merge, rebase, reset, rename / delete / create branch, tags, stash push / apply / pop / drop, force push (`--force-with-lease`), revert, create patch.
- **Feels native.** Follows Orca's light / dark theme and file-icon theme; English and Simplified Chinese.
- **Fast.** One poll across 15 repos with 40 changed files each takes about 0.2 s.

| Commit hover card | Repo actions |
| --- | --- |
| ![Commit hover card](docs/images/commit-hover.png) | ![Repo ⋯ menu](docs/images/repo-menu.png) |

| Dark theme | Branch menu | 中文界面 |
| --- | --- | --- |
| ![Dark theme](docs/images/overview-dark.png) | ![Branch right-click menu](docs/images/branch-menu-dark.png) | ![Chinese UI](docs/images/overview-zh.png) |

## Permissions

| Capability | Why |
| --- | --- |
| `workspace:read` | Find the focused workspace and its repos |
| `workspace:write` | Open a clicked file in Orca's editor |
| `storage:own` | Remember collapsed sections, tabs and view mode per workspace |

The plugin makes no network calls of its own. `git fetch / pull / push` talk only to your repos' own remotes. No telemetry.

Destructive actions (discard, reset, delete branch or tag, drop stash, force push) always ask for confirmation first.

## Limits

- Local workspaces only; SSH and WSL workspaces are not supported yet.
- Clicking a file in Changes opens Orca's diff tab. Commit and stash files still open the source file. If the file has no remaining change, or the diff cannot be opened, the source file opens instead.
- The panel polls every 4 seconds while focused, and less often when it is in the background or a refresh is slow (Orca has no Git status event). Workspace scan looks at most 3 folders deep and 64 repos.

## Develop

```sh
orca plugin validate .
orca plugin test .
orca plugin dev watch .
```

The worker (`src/worker.ts`, `src/git.ts`) runs local `git`; the panel is plain HTML/CSS/JS (`src/panel.*`); `src/protocol.ts` types both sides.

## License

[MIT](LICENSE)
