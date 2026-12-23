# Changelog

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
