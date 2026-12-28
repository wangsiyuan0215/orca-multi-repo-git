import { chmodSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, symlinkSync, utimesSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { assert, test } from 'orca/testing'
import {
  checkoutBranch,
  checkoutRef,
  commitRepo,
  COMMIT_PAGE,
  fetchRepo,
  isInside,
  pullRepo,
  pushRepo,
  syncRepo,
  readCommitDraft,
  readRemoteUrl,
  readCommitFiles,
  readCommits,
  readCommitInfo,
  readFilePatch,
  readPatch,
  readRepo,
  runOp,
  runOps,
  discardFile,
  discardFiles,
  safeRepoFile,
  stageFile,
  stageFiles,
  stageGroups,
  discardGroups,
  readRepoAsync,
  unstageFile,
  summarizeRepos,
  workspaceRelative,
  writeRevisionFile,
  REVISION_TTL_MS
} from './git'
import { findRepos, readDirEntries, scanRepos } from './scan'
import type { GitOp } from './protocol'
import './test-support'

function git(cwd: string, args: string[]): void {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || result.stdout)
}

function initRepo(dir: string): void {
  mkdirSync(dir, { recursive: true })
  git(dir, ['init', '-b', 'main'])
  git(dir, ['config', 'user.email', 'git@example.test'])
  git(dir, ['config', 'user.name', 'Git Test'])
  writeFileSync(join(dir, 'README.md'), 'hello\n')
  git(dir, ['add', 'README.md'])
  git(dir, ['commit', '-m', 'init'])
}

test('finds a parent repo and a nested child repo', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-scan-'))
  try {
    initRepo(root)
    const child = join(root, 'child')
    initRepo(child)
    writeFileSync(join(child, '.gitkeep-check'), '')
    const found = findRepos(root)
    assert.deepEqual(found, [root, child])
    const summary = await summarizeRepos(root, found)
    assert.equal(summary[0]?.parentRel, null)
    assert.equal(summary[1]?.parentRel, '.')
    assert.equal(summary[0]?.upstream, null)
    assert.equal(summary[0]?.dirty, 0)
    assert.equal(readRepo(root).files.some((file) => file.path === 'child' || file.path === 'child/'), false)
    assert.equal(isInside(root, child), true)
    assert.equal(isInside(root, join(root, '..')), false)
    if (process.platform === 'win32') assert.equal(isInside('C:\\repo', 'D:\\repo\\file'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('groups untracked files and commits staged work', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-status-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    mkdirSync(join(root, 'src/deep/er'), { recursive: true })
    writeFileSync(join(root, 'src/deep/er/a.ts'), 'a\n')
    let detail = readRepo(root)
    assert.equal(detail.files.some((file) => file.path === 'notes.txt' && file.group === 'untracked'), true)
    assert.equal(detail.files.some((file) => file.path === 'src/deep/er/a.ts' && file.group === 'untracked'), true)
    rmSync(join(root, 'src'), { recursive: true })
    stageFile(root, 'notes.txt')
    detail = readRepo(root)
    assert.equal(detail.files.some((file) => file.path === 'notes.txt' && file.group === 'staged'), true)
    commitRepo(root, 'add notes')
    detail = readRepo(root)
    assert.equal(detail.files.length, 0)
    writeFileSync(join(root, 'README.md'), 'renamed base\n')
    git(root, ['mv', 'README.md', 'README2.md'])
    detail = readRepo(root)
    assert.equal(detail.files.some((file) => file.path === 'README2.md' && file.group === 'staged'), true)
    assert.equal(detail.files.some((file) => file.path === 'README.md'), false)
    assert.equal(detail.branches.some((branch) => branch.name === 'main' && branch.current), true)
    writeFileSync(join(root, 'other.txt'), 'o\n')
    stageGroups(root, ['untracked'])
    assert.equal(readRepo(root).files.some((file) => file.path === 'other.txt' && file.group === 'staged'), true)
    const asyncDetail = await readRepoAsync(root)
    assert.equal(asyncDetail.files.some((file) => file.path === 'other.txt' && file.group === 'staged'), true)
    unstageFile(root, 'other.txt')
    mkdirSync(join(root, 'src/deep'), { recursive: true })
    writeFileSync(join(root, 'src/deep/new.txt'), 'n\n')
    stageFile(root, 'src/deep/new.txt')
    unstageFile(root, 'src')
    assert.equal(readRepo(root).files.some((file) => file.path === 'src/deep/new.txt' && file.group === 'untracked'), true)
    discardGroups(root, ['untracked'])
    assert.equal(readRepo(root).files.some((file) => file.path === 'other.txt'), false)
    assert.equal(asyncDetail.unborn, undefined)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('discards a list of mixed files in one call per group', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-discard-list-'))
  try {
    initRepo(root)
    mkdirSync(join(root, 'src/a/b'), { recursive: true })
    const paths = Array.from({ length: 205 }, (_, index) => `src/a/b/f${index}.txt`)
    for (const path of [...paths, 'README.md', 'staged.txt']) writeFileSync(join(root, path), 'base\n')
    git(root, ['add', '.'])
    git(root, ['commit', '-m', 'base'])
    for (const path of [...paths, 'README.md']) writeFileSync(join(root, path), 'changed\n')
    git(root, ['add', 'staged.txt'])
    writeFileSync(join(root, 'staged.txt'), 'staged\n')
    git(root, ['add', 'staged.txt'])
    writeFileSync(join(root, 'new.txt'), 'new\n')
    mkdirSync(join(root, 'child'))
    git(join(root, 'child'), ['init'])
    const files = readRepo(root).files
    discardFiles(root, files)
    assert.equal(readRepo(root).files.length, 0)
    assert.equal(readFileSync(join(root, 'src/a/b/f204.txt'), 'utf8').trim(), 'base')
    assert.equal(existsSync(join(root, 'new.txt')), false)
    assert.equal(existsSync(join(root, 'child/.git')), true)
    assert.throws(() => discardFiles(root, [{ path: 'child/', group: 'untracked' }]), /Nothing to discard/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('discards a list of staged files in a repo with no commits', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-unborn-discard-list-'))
  try {
    git(root, ['init', '-b', 'main'])
    for (const name of ['a.txt', 'b.txt', 'c.txt']) writeFileSync(join(root, name), name + '\n')
    stageFiles(root, ['a.txt', 'b.txt', 'c.txt'])
    discardFiles(root, readRepo(root).files)
    assert.equal(existsSync(join(root, 'a.txt')), false)
    assert.equal(existsSync(join(root, 'c.txt')), false)
    assert.equal(readRepo(root).files.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('switches branches', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-branch-'))
  try {
    initRepo(root)
    git(root, ['switch', '-c', 'topic'])
    git(root, ['branch', 'zeta'])
    git(root, ['branch', 'alpha'])
    git(root, ['branch', '功能'])
    checkoutBranch(root, '功能')
    assert.equal(readRepo(root).branches.find((branch) => branch.current)?.name, '功能')
    checkoutBranch(root, 'main')
    const detail = readRepo(root)
    assert.equal(detail.branches.find((branch) => branch.current)?.name, 'main')
    assert.equal(detail.branches.some((branch) => branch.name === '功能'), true)
    assert.deepEqual(
      detail.branches.map((branch) => branch.name).filter((name) => name !== '功能'),
      ['main', 'alpha', 'topic', 'zeta']
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('marks merge conflicts and keeps repo files inside the workspace', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-conflict-'))
  try {
    initRepo(root)
    git(root, ['switch', '-c', 'other'])
    writeFileSync(join(root, 'README.md'), 'other\n')
    git(root, ['commit', '-am', 'other'])
    git(root, ['switch', 'main'])
    writeFileSync(join(root, 'README.md'), 'main\n')
    git(root, ['commit', '-am', 'main'])
    const merge = spawnSync('git', ['merge', 'other'], { cwd: root, encoding: 'utf8' })
    assert.notEqual(merge.status, 0)
    let detail = readRepo(root)
    assert.equal(detail.operation, 'merge')
    assert.equal(detail.files.some((file) => file.path === 'README.md' && file.group === 'conflict' && file.label === 'C'), true)
    assert.equal(workspaceRelative(root, root, 'README.md'), 'README.md')
    assert.throws(() => safeRepoFile(root, '../secret'), /outside/)
    writeFileSync(root + '-secret.txt', 'secret\n')
    symlinkSync(root + '-secret.txt', join(root, 'leak'))
    assert.equal(safeRepoFile(root, 'leak'), 'leak')
    assert.throws(() => workspaceRelative(root, root, 'leak'), /outside/)
    assert.throws(() => commitRepo(root, 'nope'), /conflicts/)
    writeFileSync(join(root, 'README.md'), 'resolved\n')
    stageFile(root, 'README.md')
    runOp(root, 'continueMerge')
    detail = readRepo(root)
    assert.equal(detail.operation, null)
    assert.equal(detail.files.some((file) => file.group === 'conflict'), false)
    git(root, ['reset', '--hard', 'HEAD~1'])
    const mergeAgain = spawnSync('git', ['merge', 'other'], { cwd: root, encoding: 'utf8' })
    assert.notEqual(mergeAgain.status, 0)
    detail = readRepo(root)
    runOp(root, 'abortMerge')
    detail = readRepo(root)
    assert.equal(detail.operation, null)
    assert.equal(detail.files.some((file) => file.group === 'conflict'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(root + '-secret.txt', { force: true })
  }
})

test('lists remotes, tags, stashes and commit files', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-refs-'))
  try {
    initRepo(root)
    git(root, ['remote', 'add', 'origin', 'https://user:secret@example.test/demo.git'])
    git(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
    git(root, ['tag', 'v1'])
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    git(root, ['stash', 'push', '-u', '-m', 'wip notes'])
    const detail = readRepo(root)
    assert.equal(detail.remoteUrl, 'https://example.test/demo.git')
    git(root, ['remote', 'set-url', 'origin', 'ssh://alice:secret@example.test/demo.git'])
    assert.equal(readRepo(root).remoteUrl, 'ssh://example.test/demo.git')
    assert.equal(detail.remotes.some((item) => item.name === 'origin/main'), true)
    assert.equal(detail.tags.some((item) => item.name === 'v1'), true)
    assert.equal(detail.stashes[0]?.name, 'stash@{0}')
    const { commits, more } = readCommits(root, 'main')
    assert.equal(commits[0]?.subject, 'init')
    assert.equal(more, false)
    assert.equal(readCommitFiles(root, commits[0]?.hash ?? '').some((file) => file.path === 'README.md'), true)
    assert.equal(readCommitFiles(root, 'stash@{0}').some((file) => file.path === 'notes.txt'), true)
    git(root, ['switch', '-c', 'feat'])
    writeFileSync(join(root, 'feat.txt'), 'f\n')
    git(root, ['add', 'feat.txt'])
    git(root, ['commit', '-m', 'feat'])
    git(root, ['switch', 'main'])
    writeFileSync(join(root, 'main.txt'), 'm\n')
    git(root, ['add', 'main.txt'])
    git(root, ['commit', '-m', 'main'])
    git(root, ['merge', '--no-ff', '-m', 'merge feat', 'feat'])
    const mergeHash = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
    assert.equal(readCommitFiles(root, mergeHash).some((file) => file.path === 'feat.txt'), true)

    git(root, ['config', 'core.quotepath', 'true'])
    const names = ['中文/日本語 ファイル.txt', 'Ελληνικά/한국어 😀.md', 'العربية.txt', ...(process.platform === 'win32' ? [] : ['quote"d\tname.txt'])]
    for (const name of names) {
      mkdirSync(join(root, name, '..'), { recursive: true })
      writeFileSync(join(root, name), name)
    }
    git(root, ['add', '--', ...names])
    git(root, ['mv', 'main.txt', 'Русский.txt'])
    git(root, ['commit', '-q', '-m', 'i18n'])
    const i18nHash = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
    const i18nFiles = readCommitFiles(root, i18nHash)
    assert.deepEqual(i18nFiles.map((file) => file.path).sort(), [...names, 'Русский.txt'].sort())
    assert.equal(i18nFiles.find((file) => file.path === 'Русский.txt')?.label, 'R')
    git(root, ['reset', '-q', '--hard', 'HEAD~1'])
    checkoutRef(root, 'v1', 'tag')
    const head = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' })
    assert.equal((head.stdout || '').trim(), 'HEAD')
    checkoutBranch(root, 'main')
    checkoutRef(root, 'origin/main', 'remote')
    assert.equal(readRepo(root).branches.find((branch) => branch.current)?.name, 'main')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('stages and discards working tree files', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-discard-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    discardFile(root, 'README.md', 'changes')
    assert.equal(readRepo(root).files.some((file) => file.path === 'README.md'), false)
    stageFiles(root, ['notes.txt'])
    assert.equal(readRepo(root).files.some((file) => file.path === 'notes.txt' && file.group === 'staged'), true)
    discardFile(root, 'notes.txt', 'staged')
    assert.equal(readRepo(root).files.length, 0)
    writeFileSync(join(root, 'gone.txt'), 'x\n')
    discardFile(root, 'gone.txt', 'untracked')
    assert.equal(existsSync(join(root, 'gone.txt')), false)
    assert.equal(readRepo(root).files.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('does not discard, stage, or commit a nested repository from the parent', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-nested-ops-'))
  try {
    initRepo(root)
    const child = join(root, 'child')
    initRepo(child)
    writeFileSync(join(child, 'secret.txt'), 'keep\n')
    git(child, ['add', 'secret.txt'])
    git(child, ['commit', '-m', 'secret'])
    assert.throws(() => discardFile(root, 'child/', 'untracked'), /nested repository/)
    assert.equal(existsSync(join(child, '.git')), true)
    assert.equal(existsSync(join(child, 'secret.txt')), true)
    assert.throws(() => stageFile(root, 'child/'), /nested repository/)
    assert.throws(() => commitRepo(root, 'oops'), /Nothing to commit/)
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    commitRepo(root, 'add notes')
    const listed = spawnSync('git', ['ls-files', '-s'], { cwd: root, encoding: 'utf8' }).stdout
    assert.equal(listed.includes('child'), false)
    assert.equal(existsSync(join(child, 'secret.txt')), true)
    git(root, ['add', 'child'])
    git(root, ['commit', '-m', 'track child'])
    writeFileSync(join(child, 'secret.txt'), 'next\n')
    git(child, ['commit', '-am', 'child next'])
    assert.equal(readRepo(root).files.some((file) => file.path === 'child' || file.path === 'child/'), true)
    assert.throws(() => discardFile(root, 'child', 'changes'), /nested repository/)
    assert.throws(() => stageFile(root, 'child'), /nested repository/)
    assert.throws(() => commitRepo(root, 'bump child'), /Nothing to commit/)
    const recorded = spawnSync('git', ['ls-tree', 'HEAD', 'child'], { cwd: root, encoding: 'utf8' }).stdout
    const childHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: child, encoding: 'utf8' }).stdout.trim()
    assert.equal(recorded.includes(childHead), false)
    assert.equal(existsSync(join(child, 'secret.txt')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('refuses a file path that walks through a symlink out of the repo', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-symlink-'))
  const outside = mkdtempSync(join(tmpdir(), 'scm-symlink-out-'))
  try {
    initRepo(root)
    writeFileSync(join(outside, 'secret.txt'), 'outside\n')
    symlinkSync(outside, join(root, 'out'), 'junction')
    assert.throws(() => safeRepoFile(root, 'out/secret.txt'), /outside/)
    assert.throws(() => discardFile(root, 'out/secret.txt', 'untracked'), /outside/)
    assert.equal(existsSync(join(outside, 'secret.txt')), true)
    discardFile(root, 'out', 'untracked')
    assert.equal(existsSync(join(root, 'out')), false)
    assert.equal(existsSync(join(outside, 'secret.txt')), true)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('aborts and continues every in-progress operation, applies stashes and sets upstreams', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-progress-'))
  const patchFile = root + '-other.patch'
  try {
    initRepo(root)
    git(root, ['switch', '-c', 'other'])
    writeFileSync(join(root, 'README.md'), 'other\n')
    git(root, ['commit', '-am', 'other'])
    git(root, ['switch', 'main'])
    writeFileSync(join(root, 'README.md'), 'main\n')
    git(root, ['commit', '-am', 'main'])
    const head = () => spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
    const mainHead = head()
    const start = (args: string[], operation: string) => {
      assert.notEqual(spawnSync('git', args, { cwd: root, encoding: 'utf8' }).status, 0)
      assert.equal(readRepo(root).operation, operation)
    }
    const resolveConflict = () => {
      writeFileSync(join(root, 'README.md'), 'resolved\n')
      stageFile(root, 'README.md')
    }
    const conflicts: { begin: string[]; operation: string; abort: GitOp; resume: GitOp }[] = [
      { begin: ['rebase', 'other'], operation: 'rebase', abort: 'abortRebase', resume: 'continueRebase' },
      { begin: ['cherry-pick', 'other'], operation: 'cherry-pick', abort: 'abortCherryPick', resume: 'continueCherryPick' },
      { begin: ['revert', '--no-edit', mainHead], operation: 'revert', abort: 'abortRevert', resume: 'continueRevert' },
      { begin: ['am', patchFile], operation: 'am', abort: 'abortAm', resume: 'continueAm' }
    ]
    writeFileSync(patchFile, spawnSync('git', ['format-patch', '-1', '--stdout', 'other'], { cwd: root, encoding: 'utf8' }).stdout)
    for (const { begin, operation, abort, resume } of conflicts) {
      git(root, ['reset', '--hard', mainHead])
      // Reverting mainHead only conflicts once a later commit has changed the same line.
      if (operation === 'revert') {
        writeFileSync(join(root, 'README.md'), 'later\n')
        git(root, ['commit', '-am', 'later'])
      }
      const before = head()
      start(begin, operation)
      runOp(root, abort)
      assert.equal(readRepo(root).operation, null)
      assert.equal(head(), before)
      start(begin, operation)
      resolveConflict()
      runOp(root, resume)
      assert.equal(readRepo(root).operation, null)
      assert.notEqual(head(), before)
    }

    git(root, ['reset', '--hard', mainHead])
    writeFileSync(join(root, 'scratch.txt'), 's\n')
    runOp(root, 'stash', '', 'wip')
    runOp(root, 'stashApply', 'stash@{0}')
    assert.equal(existsSync(join(root, 'scratch.txt')), true)
    assert.equal(readRepo(root).stashes.length, 1)
    assert.throws(() => runOp(root, 'stashApply', 'main'), /Invalid stash/)

    git(root, ['remote', 'add', 'origin', 'https://example.test/demo.git'])
    git(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
    runOp(root, 'setUpstream', 'main', 'origin/main')
    assert.equal(readRepo(root).branches.find((branch) => branch.name === 'main')?.upstream, 'origin/main')

    git(root, ['commit', '--allow-empty', '-q', '-m', 'local only'])
    git(root, ['commit', '--allow-empty', '-q', '-m', 'remote only'])
    git(root, ['update-ref', 'refs/remotes/origin/main', 'HEAD'])
    git(root, ['reset', '-q', '--hard', 'HEAD~2'])
    git(root, ['commit', '--allow-empty', '-q', '-m', 'unpushed'])
    const subjects = (range: 'incoming' | 'outgoing') => readCommits(root, 'main', 0, range).commits.map((commit) => commit.subject)
    assert.deepEqual(subjects('incoming'), ['remote only', 'local only'])
    assert.deepEqual(subjects('outgoing'), ['unpushed'])
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(patchFile, { force: true })
  }
})

test('writes a file as of a commit or stash for the editor', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-revision-'))
  try {
    initRepo(root)
    const bytes = Buffer.from([0, 255, 1, 0xe4, 0xb8])
    mkdirSync(join(root, '中文'))
    writeFileSync(join(root, '中文', '图 片.bin'), bytes)
    git(root, ['add', '-A'])
    git(root, ['commit', '-q', '-m', 'bin'])
    const rev = () => spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
    const added = rev()
    git(root, ['rm', '-q', '中文/图 片.bin'])
    git(root, ['commit', '-q', '-m', 'drop'])
    const dropped = rev()

    const copy = writeRevisionFile(root, added.slice(0, 7), '中文/图 片.bin')
    assert.equal(realpathSync.native(copy), join(realpathSync.native(root), '.git', 'orca-multi-repo-git', added, '中文', '图 片.bin'))
    assert.deepEqual(readFileSync(copy), bytes)
    assert.deepEqual(readFileSync(writeRevisionFile(root, dropped, '中文/图 片.bin')), bytes)

    writeFileSync(join(root, 'new.txt'), 'n\n')
    git(root, ['stash', '-u'])
    assert.equal(readFileSync(writeRevisionFile(root, 'stash@{0}', 'new.txt'), 'utf8'), 'n\n')
    assert.throws(() => writeRevisionFile(root, added, 'nope.txt'), /not in that commit/)
    assert.throws(() => writeRevisionFile(root, 'HEAD', 'README.md'), /Invalid commit/)

    const old = new Date(Date.now() - REVISION_TTL_MS - 60_000)
    utimesSync(join(root, '.git', 'orca-multi-repo-git', added), old, old)
    writeRevisionFile(root, dropped, 'README.md')
    assert.equal(existsSync(join(root, '.git', 'orca-multi-repo-git', added)), false)
    assert.equal(existsSync(join(root, '.git', 'orca-multi-repo-git', dropped)), true)
    assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout, '')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('detects and aborts a conflicting rebase', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-rebase-'))
  try {
    initRepo(root)
    git(root, ['switch', '-c', 'other'])
    writeFileSync(join(root, 'README.md'), 'other\n')
    git(root, ['commit', '-am', 'other'])
    git(root, ['switch', 'main'])
    writeFileSync(join(root, 'README.md'), 'main\n')
    git(root, ['commit', '-am', 'main'])
    const rebase = spawnSync('git', ['rebase', 'other'], { cwd: root, encoding: 'utf8' })
    assert.notEqual(rebase.status, 0)
    let detail = readRepo(root)
    assert.equal(detail.operation, 'rebase')
    assert.equal(detail.files.some((file) => file.group === 'conflict'), true)
    runOp(root, 'abortRebase')
    detail = readRepo(root)
    assert.equal(detail.operation, null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('publishes an unpublished branch and reports the push remote', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-publish-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-publish-bare-'))
  try {
    initRepo(root)
    git(bare, ['init', '--bare'])
    git(root, ['remote', 'add', 'origin', bare])
    pushRepo(root)
    const summary = (await summarizeRepos(root, [root]))[0]
    assert.equal(summary?.upstream, 'origin/main')
    const main = readRepo(root).branches.find((branch) => branch.name === 'main')
    assert.equal(main?.upstream, 'origin/main')
    assert.equal(main?.pushRemote, 'origin')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
  }
})

test('parses porcelain v2 staged and unstaged states', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-v2-'))
  try {
    initRepo(root)
    git(root, ['mv', 'README.md', 'NOTES.md'])
    const renamed = readRepo(root)
    assert.equal(renamed.files.some((file) => file.path === 'NOTES.md' && file.group === 'staged' && file.label === 'R'), true)
    git(root, ['commit', '-m', 'rename'])
    writeFileSync(join(root, 'my file.txt'), 'spaced\n')
    git(root, ['add', 'my file.txt'])
    git(root, ['commit', '-m', 'spaced'])
    git(root, ['mv', 'my file.txt', 'your file.txt'])
    writeFileSync(join(root, 'your file.txt'), 'spaced again\n')
    const spaced = readRepo(root)
    assert.equal(spaced.files.some((file) => file.path === 'your file.txt' && file.group === 'staged' && file.label === 'R'), true)
    assert.equal(spaced.files.some((file) => file.path === 'your file.txt' && file.group === 'changes' && file.label === 'M'), true)
    git(root, ['add', 'your file.txt'])
    git(root, ['commit', '-m', 'spaced rename'])
    writeFileSync(join(root, 'NOTES.md'), 'changed\n')
    stageFile(root, 'NOTES.md')
    writeFileSync(join(root, 'NOTES.md'), 'changed again\n')
    const both = readRepo(root)
    assert.deepEqual(
      both.files.filter((file) => file.path === 'NOTES.md').map((file) => file.group).sort(),
      ['changes', 'staged']
    )
    assert.equal(both.files.find((file) => file.group === 'changes')?.label, 'M')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('tracks change and ref tokens', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-token-'))
  try {
    initRepo(root)
    const initial = readRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    const dirty = readRepo(root)
    assert.notEqual(dirty.token, initial.token)
    assert.equal(dirty.refsToken, initial.refsToken)
    commitRepo(root, 'change readme')
    const committed = readRepo(root)
    assert.equal(committed.files.length, 0)
    assert.notEqual(committed.refsToken, dirty.refsToken)
    git(root, ['branch', 'feature/bar'])
    const nested = readRepo(root)
    git(root, ['branch', 'feature/foo'])
    assert.notEqual(readRepo(root).refsToken, nested.refsToken)
    git(root, ['commit', '--allow-empty', '-m', 'tip'])
    const beforeMove = readRepo(root)
    git(root, ['branch', '-f', 'feature/foo', 'HEAD'])
    assert.notEqual(readRepo(root).refsToken, beforeMove.refsToken)
    const beforePick = readRepo(root)
    writeFileSync(join(root, '.git', 'CHERRY_PICK_HEAD'), '0'.repeat(40) + '\n')
    assert.notEqual(readRepo(root).refsToken, beforePick.refsToken)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('reads a linked worktree whose .git is a file', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-wt-'))
  const parent = mkdtempSync(join(tmpdir(), 'scm-wt-parent-'))
  try {
    initRepo(root)
    const wt = join(parent, 'wt')
    git(root, ['worktree', 'add', '-b', 'wt-branch', wt])
    writeFileSync(join(wt, 'README.md'), 'worktree change\n')
    rmSync(join(root, '.git', 'worktrees', basename(wt), 'refs'), { recursive: true, force: true })
    const detail = readRepo(wt)
    assert.equal(detail.files.some((file) => file.path === 'README.md' && file.group === 'changes'), true)
    assert.equal(detail.operation, null)
    assert.equal(detail.branches.find((branch) => branch.current)?.name, 'wt-branch')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(parent, { recursive: true, force: true })
  }
})

test('reports a broken repo error without hiding other repos', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-err-'))
  const broken = mkdtempSync(join(tmpdir(), 'scm-err-bad-'))
  try {
    initRepo(root)
    mkdirSync(join(broken, '.git'), { recursive: true })
    const summaries = await summarizeRepos(root, [root, broken])
    const bad = summaries.find((repo) => repo.path === broken)
    assert.equal(bad?.branch, '?')
    assert.equal(typeof bad?.error, 'string')
    assert.equal((bad?.error ?? '').length > 0, true)
    assert.equal(summaries.find((repo) => repo.path === root)?.error, undefined)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(broken, { recursive: true, force: true })
  }
})

test('bounds repo discovery by depth and count and skips symlinks', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-bounds-'))
  const outside = mkdtempSync(join(tmpdir(), 'scm-bounds-out-'))
  try {
    mkdirSync(join(root, '.git'), { recursive: true })
    const a = join(root, 'a')
    mkdirSync(join(a, '.git'), { recursive: true })
    const b = join(a, 'b')
    mkdirSync(join(b, '.git'), { recursive: true })
    const c = join(b, 'c')
    mkdirSync(join(c, '.git'), { recursive: true })
    mkdirSync(join(c, 'd', '.git'), { recursive: true })
    mkdirSync(join(outside, '.git'), { recursive: true })
    symlinkSync(outside, join(root, 'link'), 'junction')
    assert.deepEqual(findRepos(root), [root, a, b, c])
    assert.equal(scanRepos(root).truncated, true)
    assert.deepEqual(findRepos(root, { maxDepth: 1 }), [root, a])
    assert.equal(scanRepos(root, { maxDepth: 1 }).truncated, true)
    assert.deepEqual(findRepos(root, { maxRepos: 2 }), [root, a])
    assert.equal(scanRepos(root, { maxRepos: 2 }).truncated, true)
    mkdirSync(join(root, 'empty'))
    assert.equal(scanRepos(root, { maxDepth: 8, maxRepos: 5 }).truncated, false)
    assert.equal(scanRepos(root, { maxDepth: 8, maxRepos: 64 }).truncated, false)
    mkdirSync(join(root, 'src', 'features', 'auth', 'components'), { recursive: true })
    assert.equal(scanRepos(root).truncated, true)
    rmSync(join(c, 'd'), { recursive: true, force: true })
    assert.equal(scanRepos(root).truncated, false)
    const nested = join(root, 'dist')
    mkdirSync(join(nested, '.git'), { recursive: true })
    mkdirSync(join(root, 'build', 'out'), { recursive: true })
    assert.equal(findRepos(root).includes(nested), true)
    assert.equal(findRepos(root).includes(join(root, 'build')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('links each nested repo to its nearest parent and queues extra git calls', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-deep-nest-'))
  try {
    initRepo(root)
    initRepo(join(root, 'a'))
    initRepo(join(root, 'a', 'b'))
    const summaries = await summarizeRepos(root, findRepos(root))
    assert.deepEqual(
      summaries.map((repo) => repo.parentRel),
      [null, '.', 'a']
    )
    const details = await Promise.all([root, join(root, 'a'), join(root, 'a', 'b')].map((path) => readRepoAsync(path)))
    assert.deepEqual(
      details.map((detail) => detail.branches[0]?.name),
      ['main', 'main', 'main']
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('summarizeRepos runs each repo through the guard', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-guard-'))
  try {
    initRepo(root)
    const calls: string[] = []
    const summaries = await summarizeRepos(root, [root], async (path, work) => {
      calls.push(path)
      return work()
    })
    assert.deepEqual(calls, [root])
    assert.equal(summaries[0]?.branch, 'main')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('reads the branch of a repo with no commits yet', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-unborn-'))
  try {
    git(root, ['init', '-b', 'main'])
    writeFileSync(join(root, 'notes.txt'), 'n\n')
    const summary = await summarizeRepos(root, [root])
    assert.equal(summary[0]?.branch, 'main')
    assert.equal(summary[0]?.upstream, null)
    assert.equal(summary[0]?.dirty, 1)
    stageFile(root, 'notes.txt')
    unstageFile(root, 'notes.txt')
    assert.equal(readRepo(root).files.some((file) => file.path === 'notes.txt' && file.group === 'untracked'), true)
    mkdirSync(join(root, 'sub'))
    writeFileSync(join(root, 'sub/a.txt'), 'a\n')
    stageFile(root, 'sub/a.txt')
    unstageFile(root, 'sub')
    assert.equal(readRepo(root).files.some((file) => file.group === 'staged'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('syncs a diverged branch and stops before push when merge conflicts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-sync-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-sync-bare-'))
  const other = join(tmpdir(), 'scm-sync-other-' + Date.now())
  try {
    initRepo(root)
    git(bare, ['init', '--bare', '-b', 'main'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['clone', '--', bare, other])
    git(other, ['config', 'user.email', 'git@example.test'])
    git(other, ['config', 'user.name', 'Git Test'])
    writeFileSync(join(other, 'remote.txt'), 'remote\n')
    git(other, ['add', 'remote.txt'])
    git(other, ['commit', '-m', 'remote'])
    git(other, ['push'])
    writeFileSync(join(root, 'local.txt'), 'local\n')
    git(root, ['add', 'local.txt'])
    git(root, ['commit', '-m', 'local'])
    const diverged = (await summarizeRepos(root, [root]))[0]
    assert.equal(diverged?.ahead, 1)
    assert.equal(diverged?.behind, 0)
    git(root, ['fetch'])
    const fetched = (await summarizeRepos(root, [root]))[0]
    assert.equal(fetched?.ahead, 1)
    assert.equal(fetched?.behind, 1)
    assert.deepEqual(syncRepo(root), { pulled: 1, pushed: 2 })
    const synced = (await summarizeRepos(root, [root]))[0]
    assert.equal(synced?.ahead, 0)
    assert.equal(synced?.behind, 0)
    assert.equal(readRepo(root).files.length, 0)
    git(other, ['pull'])
    writeFileSync(join(other, 'README.md'), 'from remote\n')
    git(other, ['commit', '-am', 'remote edit'])
    git(other, ['push'])
    writeFileSync(join(root, 'README.md'), 'from local\n')
    git(root, ['commit', '-am', 'local edit'])
    assert.throws(() => syncRepo(root), /Resolve conflicts before syncing/)
    const conflicted = readRepo(root)
    assert.equal(conflicted.operation, 'merge')
    assert.equal(conflicted.files.some((file) => file.path === 'README.md' && file.group === 'conflict'), true)
    const remoteTip = spawnSync('git', ['--git-dir', bare, 'log', '-1', '--format=%s'], { encoding: 'utf8' }).stdout.trim()
    assert.equal(remoteTip, 'remote edit')
    assert.throws(() => syncRepo(root), /Finish the current git operation before syncing/)
    runOp(root, 'abortMerge')
    git(root, ['checkout', '--detach'])
    assert.throws(() => syncRepo(root), /detached HEAD/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})

test('reads the upstream branch and ahead count', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-upstream-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-upstream-bare-'))
  try {
    initRepo(root)
    git(bare, ['init', '--bare'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['commit', '--allow-empty', '-m', 'local'])
    const summary = (await summarizeRepos(root, [root]))[0]
    assert.equal(summary?.upstream, 'origin/main')
    assert.equal(summary?.ahead, 1)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
  }
})

test('flags gone upstreams and runs batch ref operations', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-batch-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-batch-bare-'))
  try {
    initRepo(root)
    git(bare, ['init', '--bare'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['branch', 'a'])
    git(root, ['branch', 'b'])
    git(root, ['push', '-u', 'origin', 'a', 'b'])
    git(root, ['push', 'origin', '--delete', 'a'])
    git(root, ['fetch', '--prune'])
    let branches = readRepo(root).branches
    assert.equal(branches.find((branch) => branch.name === 'a')?.gone, true)
    assert.equal(branches.find((branch) => branch.name === 'b')?.gone, false)
    git(root, ['switch', '-c', 'c'])
    git(root, ['commit', '--allow-empty', '-m', 'unmerged'])
    git(root, ['switch', 'main'])
    assert.throws(() => runOps(root, 'deleteBranch', ['a', 'c', 'b']), /c:/)
    assert.deepEqual(readRepo(root).branches.map((branch) => branch.name), ['main', 'c'])
    runOps(root, 'forceDeleteBranch', ['c'])
    for (const name of ['one', 'two', 'three']) {
      writeFileSync(join(root, name), name)
      runOp(root, 'stash', '', name)
    }
    runOps(root, 'stashDrop', ['stash@{0}', 'stash@{2}'])
    assert.deepEqual(readRepo(root).stashes.map((stash) => stash.subject.endsWith('two')), [true])
    assert.throws(() => runOps(root, 'merge', ['main']), /several refs/)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
  }
})

test('pages commits', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-page-'))
  try {
    initRepo(root)
    for (let i = 1; i <= COMMIT_PAGE; i++) git(root, ['commit', '--allow-empty', '-q', '-m', `c${i}`])
    const first = readCommits(root, 'main')
    assert.equal(first.commits.length, COMMIT_PAGE)
    assert.equal(first.more, true)
    const second = readCommits(root, 'main', COMMIT_PAGE)
    assert.deepEqual(second.commits.map((commit) => commit.subject), ['init'])
    assert.equal(second.more, false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('runs branch, tag and stash operations', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-ops-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    git(root, ['commit', '-am', 'change readme'])
    const [change] = readCommits(root, 'main').commits
    assert.equal(readPatch(root, change?.hash ?? '').includes('+changed'), true)
    runOp(root, 'revert', change?.hash)
    assert.equal(readCommits(root, 'main').commits[0]?.subject.startsWith('Revert'), true)
    runOp(root, 'createBranch', 'main', 'topic')
    runOp(root, 'renameBranch', 'topic', 'feature')
    runOp(root, 'createTag', 'feature', 'v1')
    let detail = readRepo(root)
    assert.equal(detail.branches.some((branch) => branch.name === 'feature' && branch.current), true)
    assert.equal(detail.tags.some((tag) => tag.name === 'v1'), true)
    runOp(root, 'deleteTag', 'v1')
    writeFileSync(join(root, 'scratch.txt'), 's\n')
    runOp(root, 'stash', '', 'wip')
    assert.equal(readRepo(root).files.length, 0)
    runOp(root, 'stashPop', 'stash@{0}')
    detail = readRepo(root)
    assert.equal(detail.files.some((file) => file.path === 'scratch.txt'), true)
    assert.equal(detail.tags.length, 0)
    assert.throws(() => runOp(root, 'pullBranch', 'main'), /no upstream/)
    assert.throws(() => runOp(root, 'merge', '--upload-pack=x'), /Invalid ref/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('reads commit info for the hover card', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-info-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'hello\nworld\n')
    writeFileSync(join(root, 'new.txt'), 'a\nb\n')
    git(root, ['add', '-A'])
    git(root, ['commit', '-m', 'Add new\n\nBody line'])
    const info = readCommitInfo(root, readCommits(root, 'main').commits[0]?.hash ?? '')
    assert.equal(info.author, 'Git Test')
    assert.equal(info.message, 'Add new\n\nBody line')
    assert.deepEqual([info.added, info.modified, info.deleted, info.insertions, info.deletions], [1, 1, 0, 3, 0])
    assert.deepEqual(info.refs, ['main'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('finds a repo whose .git is a file', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-gitfile-'))
  try {
    mkdirSync(join(root, 'vendor'), { recursive: true })
    writeFileSync(join(root, 'vendor', '.git'), 'gitdir: ../.git/modules/vendor\n')
    assert.deepEqual(findRepos(root), [join(root, 'vendor')])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('scans past an empty limit, unreadable folders and very deep folders', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-scan-edge-'))
  const locked = join(root, 'locked')
  try {
    mkdirSync(join(root, '.git'))
    mkdirSync(join(root, ...Array<string>(18).fill('d')), { recursive: true })
    mkdirSync(locked)
    chmodSync(locked, 0)
    assert.deepEqual(scanRepos(root, { maxRepos: 0 }), { repos: [], truncated: true })
    assert.deepEqual(scanRepos(join(root, 'missing')), { repos: [], truncated: false })
    assert.deepEqual(scanRepos(root, { maxDepth: 0 }), { repos: [root], truncated: true })
  } finally {
    chmodSync(locked, 0o755)
    rmSync(root, { recursive: true, force: true })
  }
})

test('reads untracked drafts, stash pages, patches and paths that are gone', async () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-draft-'))
  try {
    initRepo(root)
    assert.equal(workspaceRelative(root, root, 'missing.txt'), 'missing.txt')
    writeFileSync(join(root, 'big.txt'), 'x'.repeat(210_000) + '\n')
    writeFileSync(join(root, 'small.txt'), 'small\n')
    const draft = readCommitDraft(root)
    assert.equal(draft.files, 'U\tbig.txt\nU\tsmall.txt')
    assert.equal(draft.patch.includes('+++ b/big.txt'), true)
    assert.equal(draft.patch.includes('small.txt'), false)
    rmSync(join(root, 'big.txt'))
    git(root, ['stash', 'push', '-u', '-m', 'wip'])
    assert.deepEqual(readCommits(root, 'stash@{0}').commits.map((commit) => commit.subject), ['On main: wip'])
    assert.deepEqual(readCommits(root, 'stash@{3}'), { commits: [], more: false })
    assert.throws(() => readPatch(root, 'not-a-hash'), /Invalid commit/)
    assert.equal(await readRemoteUrl(join(root, 'missing'), null), '')
    assert.throws(() => syncRepo(join(root, 'missing')), /Not a git repository/)
    mkdirSync(join(root, 'scratch', 'inner'), { recursive: true })
    writeFileSync(join(root, 'scratch', 'inner', 'f.txt'), 'f\n')
    discardFile(root, 'scratch', 'untracked')
    assert.equal(existsSync(join(root, 'scratch')), false)
    assert.throws(() => discardFile(root, 'missing.txt', 'untracked'), /ENOENT/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('stashes, ignores and patches a single changed file', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-file-ops-'))
  try {
    initRepo(root)
    writeFileSync(join(root, 'README.md'), 'changed\n')
    writeFileSync(join(root, 'staged.txt'), 'staged\n')
    git(root, ['add', 'staged.txt'])
    writeFileSync(join(root, 'new [1].txt'), 'new\n')
    assert.match(readFilePatch(root, 'README.md', 'changes'), /\+changed/)
    assert.match(readFilePatch(root, 'staged.txt', 'staged'), /\+staged/)
    assert.match(readFilePatch(root, 'new [1].txt', 'untracked'), /\+new/)

    runOp(root, 'stashFile', 'README.md', 'one file')
    const after = readRepo(root)
    assert.deepEqual(after.files.map((file) => file.path).sort(), ['new [1].txt', 'staged.txt'])
    assert.equal(after.stashes[0]?.subject, 'On main: one file')

    writeFileSync(join(root, '.gitignore'), 'dist')
    runOp(root, 'ignoreFile', 'new [1].txt')
    runOp(root, 'ignoreFile', 'new [1].txt')
    assert.equal(readFileSync(join(root, '.gitignore'), 'utf8'), 'dist\n/new \\[1].txt\n')
    assert.equal(readRepo(root).files.some((file) => file.path === 'new [1].txt'), false)
    assert.throws(() => runOp(root, 'ignoreFile', '../x'), /outside the repository/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('discards a staged file in a repo with no commits', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-unborn-discard-'))
  try {
    git(root, ['init', '-b', 'main'])
    writeFileSync(join(root, 'a.txt'), 'a\n')
    stageFile(root, 'a.txt')
    assert.equal(readRepo(root).unborn, true)
    discardFile(root, 'a.txt', 'staged')
    assert.equal(existsSync(join(root, 'a.txt')), false)
    assert.equal(readRepo(root).files.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('pulls, pushes, fast-forwards and force-pushes through a remote', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-remote-'))
  const bare = mkdtempSync(join(tmpdir(), 'scm-remote-bare-'))
  const other = join(tmpdir(), 'scm-remote-other-' + Date.now())
  const remoteTip = (ref: string) =>
    spawnSync('git', ['--git-dir', bare, 'log', '-1', '--format=%s', ref], { encoding: 'utf8' }).stdout.trim()
  const localTip = (ref: string) => spawnSync('git', ['log', '-1', '--format=%s', ref], { cwd: root, encoding: 'utf8' }).stdout.trim()
  try {
    initRepo(root)
    git(bare, ['init', '--bare', '-b', 'main'])
    git(root, ['remote', 'add', 'origin', bare])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['branch', 'topic'])
    git(root, ['push', '-u', 'origin', 'topic'])
    git(root, ['commit', '--allow-empty', '-m', 'a'])
    pushRepo(root)
    assert.equal(remoteTip('main'), 'a')
    git(root, ['commit', '--allow-empty', '-m', 'b'])
    pushRepo(root, 'main')
    assert.equal(remoteTip('main'), 'b')
    git(root, ['branch', 'side'])
    pushRepo(root, 'side')
    assert.equal(remoteTip('side'), 'b')

    git(root, ['clone', '--', bare, other])
    git(other, ['config', 'user.email', 'git@example.test'])
    git(other, ['config', 'user.name', 'Git Test'])
    git(other, ['commit', '--allow-empty', '-m', 'c'])
    git(other, ['switch', 'topic'])
    git(other, ['commit', '--allow-empty', '-m', 'd'])
    git(other, ['switch', '-c', 'remote-only'])
    git(other, ['push', '--all', 'origin'])
    pullRepo(root)
    assert.equal(localTip('main'), 'c')
    runOp(root, 'pullBranch', 'topic')
    assert.equal(localTip('topic'), 'd')
    git(root, ['fetch'])
    checkoutRef(root, 'origin/remote-only', 'remote')
    assert.equal(readRepo(root).branches.find((branch) => branch.current)?.upstream, 'origin/remote-only')
    git(root, ['switch', 'main'])

    git(other, ['switch', 'main'])
    git(other, ['commit', '--allow-empty', '-m', 'e'])
    git(other, ['push'])
    runOp(root, 'pullBranch', 'main')
    assert.equal(localTip('main'), 'e')
    git(other, ['commit', '--allow-empty', '-m', 'f'])
    git(other, ['push'])
    syncRepo(root)
    assert.equal(localTip('main'), 'f')
    git(root, ['commit', '--amend', '--allow-empty', '-m', 'f2'])
    runOp(root, 'forcePush')
    assert.equal(remoteTip('main'), 'f2')

    git(other, ['fetch'])
    git(other, ['reset', '--hard', 'origin/main'])
    writeFileSync(join(other, 'clash.txt'), 'remote\n')
    git(other, ['add', 'clash.txt'])
    git(other, ['commit', '-m', 'g'])
    git(other, ['push'])
    git(root, ['commit', '--allow-empty', '-m', 'h'])
    writeFileSync(join(root, 'clash.txt'), 'local\n')
    // git words this refusal in the user's language, so check the outcome instead of the message.
    assert.throws(() => syncRepo(root))
    assert.equal(readRepo(root).operation, null)
    assert.equal(localTip('main'), 'h')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(bare, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})

test('fetches, deletes and switches to remote branches across remotes', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-remotes-'))
  const origin = mkdtempSync(join(tmpdir(), 'scm-remotes-origin-'))
  const fork = mkdtempSync(join(tmpdir(), 'scm-remotes-fork-'))
  const remoteRefs = () => readRepo(root).remotes.map((ref) => ref.name).sort()
  const tip = (ref: string) => spawnSync('git', ['log', '-1', '--format=%s', ref], { cwd: root, encoding: 'utf8' }).stdout.trim()
  try {
    initRepo(root)
    git(origin, ['init', '--bare', '-b', 'main'])
    git(fork, ['init', '--bare', '-b', 'main'])
    git(root, ['remote', 'add', 'origin', origin])
    git(root, ['remote', 'add', 'my/fork', fork])
    git(root, ['push', '-u', 'origin', 'main'])
    git(root, ['push', 'origin', 'main:a', 'main:b', 'main:c'])
    git(root, ['push', 'my/fork', 'main:feature/x'])

    git(root, ['--git-dir', fork, 'branch', 'later', 'feature/x'])
    fetchRepo(root, 'my/fork/feature/x')
    assert.equal(remoteRefs().includes('my/fork/later'), true)
    assert.throws(() => fetchRepo(root, 'nope/main'), /Unknown remote/)
    assert.throws(() => runOp(root, 'deleteRemoteBranch', '-x/main'), /Invalid ref/)

    runOp(root, 'deleteRemoteBranch', 'my/fork/feature/x')
    runOps(root, 'deleteRemoteBranch', ['origin/a', 'origin/b'])
    assert.deepEqual(remoteRefs(), ['my/fork/later', 'origin/c', 'origin/main'])

    git(root, ['branch', 'c', 'origin/c'])
    git(root, ['commit', '--allow-empty', '-m', 'ahead'])
    git(root, ['push', 'origin', 'main:c'])
    git(root, ['fetch', 'origin'])
    checkoutRef(root, 'origin/c', 'remote')
    assert.equal(tip('HEAD'), 'ahead')
    git(root, ['commit', '--allow-empty', '-m', 'local only'])
    git(root, ['switch', 'main'])
    git(root, ['commit', '--allow-empty', '-m', 'remote only'])
    git(root, ['push', 'origin', '+main:c'])
    git(root, ['fetch', 'origin'])
    checkoutRef(root, 'origin/c', 'remote')
    assert.equal(tip('HEAD'), 'local only')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(origin, { recursive: true, force: true })
    rmSync(fork, { recursive: true, force: true })
  }
})

test('reads directory entries only for real directories', () => {
  const root = mkdtempSync(join(tmpdir(), 'scm-readdir-'))
  try {
    const file = join(root, 'file.txt')
    writeFileSync(file, 'x\n')
    assert.deepEqual(readDirEntries(file), [])
    assert.deepEqual(readDirEntries(join(root, 'missing')), [])
    assert.deepEqual(readDirEntries(root).map((entry) => entry.name), ['file.txt'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
