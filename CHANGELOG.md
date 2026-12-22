# Changelog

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
