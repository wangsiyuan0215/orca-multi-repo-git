# Changelog

## 1.18.0 — 2026-12-31

### Improvements

- When the commit button acts as sync, it hides zero counts: only the pull count when pulling, only the push count when pushing.

## 1.17.0 — 2026-12-30

### Features

- GitHub Issues pane, collapsed by default below GitHub Actions: every GitHub repository's issues split into Open / Closed tabs with totals, 10 per page with **Load more** (each status keeps its own page position). Each row shows the number, title, author, labels, comment count and update time.
- Click an issue to open it in Orca's built-in browser; right-click for Open on GitHub / Copy Link. Read-only, pull requests excluded, refreshes every 30 seconds while open.

## 1.16.0 — 2026-12-30

### Features

- In the Changes pane, the repository sync button keeps its sync icon and also shows the ahead/behind counts (`3↓ 0↑`, zero included).
- When a repository has commits to pull or push, the commit button below the message box acts as sync (pull, push or sync) and shows the same icon and counts.

### Improvements

- Ahead/behind counts in the Changes pane now match the icon and text color instead of orange and green.

## 1.15.0 — 2026-12-29

### Features

- GitHub Actions pane now shows a branch level under each repository: every local branch is listed, branches with workflow runs expand to show them, and branches without Actions expand to show a hint.
- The current branch is marked at the right end of its row in both Repositories and GitHub Actions.

### Improvements

- GitHub Actions loads all branches of a repository in one query instead of one query per branch, and re-running or cancelling a run refreshes only that repository.
- The panel refreshes with less work: unchanged data is reused and icon assets are cached.
- The current-branch marker is lighter and less prominent.

## 1.14.0 — 2026-12-29

### Features

- Drag a branch or commit row out of the panel as text: a branch copies its name, and a commit copies its message and short hash.

### Improvements

- Dragging a branch or commit row shows a compact preview of just its icon, name and hash, and hides open cards and tooltips.

## 1.13.0 — 2026-12-29

### Features

- Drag files and folders from Changes into chat to insert their workspace-relative path.
- Repositories with uncommitted changes now show an orange dot on the repo icon in the Changes pane; hover the icon to see how many files changed.

### Improvements

- While dragging a Changes row, the preview shows only its icon and name instead of the full row.

## 1.12.0 — 2026-12-28

### Features

- Changes groups: folder rows now have buttons to stage or unstage the whole folder and to discard all its changes (asks first).
- Changes group headers now have an Expand All / Collapse All button for their folders in tree view.

### Bug Fixes

- Unstaging a folder in a repository with no commits yet failed; it now works.
- In a repository with no commits yet, discarding a staged file or folder now warns that the file will be deleted instead of saying it will discard changes.

### Improvements

- Discarding a folder with many files no longer freezes the panel while it runs: the files are discarded in batches.
- Success messages now have a green border and progress bar.

## 1.11.0 — 2026-12-25

### Features

- Auto fetch: every 3 minutes the repositories of the focused workspace are fetched in the background, so the ↓/↑ counts follow the remotes without clicking anything. Turn it off in the panel's view menu.
- After Sync, a message tells what it did: how many commits were pulled and pushed, or that the repository is already up to date.

### Improvements

- The Changes header now has one network button: it shows the ↓ / ↑ counts and pulls, pushes or syncs accordingly, with a tooltip stating the number of commits. With nothing to pull or push it shows the sync icon.
- Repositories header: the Push button only shows when there is something to push or the branch is not published yet. The Checkout button on it (which only re-selected the current branch) is gone.
- Repositories header: Pull and Push are greyed out during a merge, rebase or while conflicts are unresolved, like the Changes header.
- Branch rows: a branch that is ahead of its remote now offers Push instead of Fetch; tags and branches without an upstream no longer offer a "Fetch" that actually fetched the whole repository.
- "Push (force)" on the Outgoing group only shows when the branch has diverged from its remote. In the ⋯ menu, Push is greyed out when there is nothing to push and Push (force) when the branch has no upstream.
- More space between the date and the action buttons on branch rows.
- Informational messages (such as "Link copied") now show as a neutral notice instead of a red error.

## 1.10.0 — 2026-12-25

### Features

- Deleting a local branch now asks, in the same confirmation, whether to also delete its branch on the remote and whether to force the delete (`git branch -D`, unmerged commits are lost). Both are off by default; the remote option is greyed out when the branch has no upstream.

### Bug Fixes

- Fetch on the checked-out branch's row in Repositories failed with "input: Invalid input". It works again.
- Fetch, Push, Pull and other actions started from the Repositories pane now show its progress line at the top of the pane, not only the one at the top of the panel.

### Improvements

- The Refresh buttons now also look for repositories added to the workspace since the last scan, instead of waiting up to 30 seconds.
- While an action runs, the ⋯ menu button, the branch button (checkout) and the ↓/↑ count button in a repository header show a spinner, like the other action buttons.

## 1.9.0 — 2026-12-24

### Features

- Remote branches in Repositories can now be deleted from their right-click menu, one at a time or several selected together (asks first).
- The checked-out branch in Repositories now shows a permanent marker at the right end of its row.

### Bug Fixes

- Fetching, expanding, staging and other actions in the Changes, Repositories and GitHub Actions panes no longer make the panel flicker; rows that did not change stay in place while the data refreshes.

### Improvements

- Fetch on a remote branch now fetches only that branch's remote.
- Switching to a remote branch whose local branch already exists now also fast-forwards that local branch to it; a branch that has diverged is left as it is.
- On the Remote tab, the repository header shows only Fetch, and remote branches no longer offer Create Tag….
- Row buttons in Repositories no longer sit under the scrollbar.

## 1.8.1 — 2026-12-24

### Bug Fixes

- File names in any language (Chinese, Japanese, Korean, emoji…) now show as written in commit and stash file lists, instead of escapes like `\345\215…` with a stray `"`. Happened whenever Git's `core.quotepath` was on, its default (e.g. on Windows).
- Clicking a file in a commit from another branch, or one the commit deleted, now opens that version of the file instead of failing with "file not found". A renamed file is listed once, under its new name.

## 1.8.0 — 2026-12-24

### Features

- Expanding a local branch in Repositories now shows "Incoming" (commits to pull) and "Outgoing" (commits to push) above its history, each only when it has commits, separated from the history by a short line. Expand them to see the commits, with files, hover card and the usual right-click menu.
- Incoming has Fetch and Pull buttons, Outgoing has Push and, on the checked-out branch, Force Push (`--force-with-lease`, asks first). Right-click either for Change Upstream…, Collapse, Expand and Refresh.
- The Repositories pane has its own progress line above its title while its refresh, commits or files are loading.

### Improvements

- Loading commits or files in Repositories shows a sliding progress line instead of "Loading…" text.
- Refreshing all repositories now also shows the progress line at the top of the panel.

## 1.7.1 — 2026-12-24

### Bug Fixes

- Switching to another workspace now refreshes the GitHub Actions pane instead of showing the previous workspace's runs.
- The branch picker's scrollbar no longer overlaps the branch names.

### Improvements

- Starting a new GitHub Actions refresh cancels the request that is still running, so older results no longer replace newer ones.

## 1.7.0 — 2026-12-23

### Features

- Right-click a file in Changes for a menu: Open Changes, Open File, Discard / Delete, Stage / Unstage, Stash Changes…, Add to .gitignore, Reveal in Finder / File Explorer (Open Containing Folder on Linux), Copy Changes (Patch) and Copy Relative Path. The right-clicked file is highlighted until you click elsewhere.
- A thin gradient progress line at the top of the panel, in the theme's colour, shows while a git action or a refresh is running.
- Each repo's refresh button now refreshes only that repo. Refreshing everything spins all the refresh buttons, and Sync no longer shares its spinner with refresh.

### Improvements

- Branches with updates to pull are light orange instead of red, so they no longer look like an error. Deleted upstreams stay red.
- Moving the pointer back into the panel refreshes all repos.
- Files in Changes are indented slightly more.

## 1.6.0 — 2026-12-23

### Features

- GitHub Actions pane (collapsed by default): the latest 10 workflow runs of each repo's checked-out branch, refreshed every 30 seconds while open, with a refresh button and drag-to-resize. Uses your own `gh` login.
- Expand a run to see its jobs; right-click to re-run failed jobs, re-run all jobs, cancel (with confirmation), open on GitHub or copy the link.
- "View Actions" in the branch right-click menu shows that branch's runs.
- Windows and Linux are now supported alongside macOS.

## 1.5.0 — 2026-12-23

### Features

- Branches whose remote branch was deleted are marked in a deeper red with warning icons, and no longer offer pull or fetch.
- Shift-click selects a range of branches, tags or stashes; Cmd/Ctrl-click adds or removes one. Right-click a selection to pull, fetch, delete branches or tags, drop stashes, or copy names in one go.
- Deleting a branch that is not fully merged offers a confirmed force delete.
- A collapsed repo in Repositories shows its current branch after the name.
- Errors appear as toasts in the bottom-right corner: two lines with expand/collapse, copy and close, auto-closing after 5 seconds (paused on hover). Up to 5 stack, newest at the bottom.

### Bug Fixes

- Pulling or fetching a branch that is not checked out now fast-forwards that branch instead of only fetching the remote.

### Improvements

- Action buttons show a busy state while their git command runs: network actions show a spinner, local actions grey out, and repeat clicks are ignored.
- Hovering a repo title in Changes shows its remote URL after 2 seconds instead of immediately.

## 1.4.0 — 2026-12-23

### Features

- The status bar shows the parent repository branch. Hover shows the remote URL and branch; click to sync that repo.
- Each Changes repo header has a Stash button.
- A workspace with one repo can collapse Changes and Repositories.

### Bug Fixes

- Hover and status-bar remote URLs hide credentials for every URL scheme.

### Improvements

- Sync on a Changes repo header shows a spinning icon while it runs.

## 1.3.0 — 2026-12-23

### Features

- Clicking a changed file opens Orca's native diff.
- Ahead/behind counts on a Changes repo are separate pull, push, or sync buttons; the branch name still opens checkout.
- A merge, rebase, cherry-pick, revert, or patch apply in progress shows Continue and Abort as icons on the Changes banner and on the current branch row.
- Sync fetches, merges a diverged upstream, then pushes.
- Hovering a repo title in Changes shows that repo's remote URL.

### Bug Fixes

- Committing or syncing with unresolved conflicts is refused.
- Parent discard, stage, or commit will not change a nested repository that Git tracks as a gitlink.
- Opening a file follows symlinks and refuses targets outside the workspace.
- Merge commits list the files they brought in.
- A failed action refreshes the repo instead of leaving a stale list.
- Repo paths that contain `|` still match the right commit list.
- Icon themes cannot inject script or load remote content.

### Improvements

- AI commit messages run outside the repository, so generation is faster.
- Expanding many repos stays responsive; a huge change list stays within the panel size limit.
- Workspace scan skips generated folders unless that folder is itself a repo.
- The panel reloads icons when the theme changes, without refetching them on every poll.

## 1.2.1 — 2026-12-23

### Improvements

- The plugin listing now shows an icon, a cover, and screenshots.

## 1.2.0 — 2026-12-22

### Features

- A merge, rebase, cherry-pick, revert, or patch apply in progress shows a banner with the conflict count, Continue, and Abort.
- Each repo highlights its next action: Commit, Pull, Sync, Push, or Publish Branch.
- Right-click a repo, branch, tag, or commit to copy its name. Commits can also copy the SHA or the full message.

### Bug Fixes

- A repo that fails to load shows its own error; the rest of the panel still works.
- Nested repositories are not listed as untracked folders in the parent, and parent discard, stage, or commit will not delete or add them.
- File paths that leave the repository through a symlink are refused.
- Branch names with Unicode characters or `#` can be used.
- Publishing a branch uses the configured push remote.
- Stopping AI commit-message generation kills the agent; a stuck run times out.
- The scan-limit note appears only when a repository was actually skipped.

### Improvements

- The commit message box uses the same corner radius as the Commit button.
- The panel still refreshes every 4 seconds while focused, and less often when it is in the background or a refresh is slow.
- Workspace scan looks at most 3 folders deep and 64 repos, skips symlink folders, and says so when something was left out.

## 1.1.1 — 2026-12-22

### Features

- Confirmations appear in the panel for dangerous actions: discard, delete untracked files, merge, rebase, reset, revert, detached checkout, delete branch or tag, and stash apply, pop, or drop.

### Bug Fixes

- Discard works again. Tracked files are restored; untracked files are deleted. Both still use the undo icon; the confirmation copy distinguishes discard from delete.

### Improvements

- The confirmation dialog is a compact card with a warning icon, Cancel, and Confirm.

## 1.1.0 — 2026-12-22

### Features

- Click a repo's branch name in Changes to search and check out a local or remote branch.
- View & Sort on Changes: hide repositories, and sort that repo list by name, path, or status.
- Cascading menus: opening a submenu keeps the parent menu visible.

### Bug Fixes

- File types the icon theme does not map (for example `.js`, `.css`, `.html`) get a type icon; unknown files still use the generic file icon.

### Improvements

- Each repo lists the current branch first, then other local branches by name.
- Expanded change lists have a little extra space at the bottom inside the repo.

## 1.0.0 — 2026-12-22

### Features

- Source Control panel for every Git repo, nested repo and submodule in the focused workspace.
- Per-repo changes (tree or list), stage / unstage / discard, commit, Sync, Pull, Fetch, Push.
- AI commit messages with the agent configured in Orca, with a stop button.
- Repositories pane with local, remote, stash and tag tabs, paged commit history and commit files.
- GitLens-style commit hover card and right-click menus for branch, tag and stash operations.
- Light / dark theme, Orca file icons, English and Simplified Chinese.
