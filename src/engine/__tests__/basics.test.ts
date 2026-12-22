import { describe, expect, it } from 'vitest';
import {
  createInitialRepo,
  executeGitCommand,
  getHeadCommitId,
  type GitRepoState,
} from '../index';
import { tokenize } from '../parser';
import {
  bad,
  branchMessages,
  byMessage,
  commitOf,
  head,
  headMessages,
  joined,
  ok,
  okAll,
  run,
} from './helpers';

const PRESETS = [
  'clean',
  'diverged-remote',
  'bisect-mystery',
  'stacked-prs',
  'conflict-arena',
  'release-train',
] as const;

describe('presets and deterministic repo construction', () => {
  it('defaults to the clean preset: a few commits on main synced with origin/main', () => {
    const state = createInitialRepo();
    expect(state.head).toEqual({ type: 'branch', ref: 'main' });
    expect(Object.keys(state.commits).length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(state.commits).length).toBeLessThanOrEqual(3);
    expect(state.branches.main).toBeDefined();
    expect(state.remoteBranches['origin/main']).toBe(state.branches.main);
    expect(state.remoteOnlyCommitIds).toEqual([]);
    expect(state.stagingArea).toEqual({});
    expect(state.stash).toEqual([]);
    expect(state.bisect.active).toBe(false);
    expect(Object.values(state.workingTree).every((f) => f.status === 'clean')).toBe(true);
    expect(state.worktrees[0]).toMatchObject({ isMain: true, branch: 'main' });
  });

  it.each(PRESETS)('preset "%s" is internally consistent', (preset) => {
    const state = createInitialRepo(preset);
    const ids = Object.keys(state.commits);
    expect(state.commitOrder.slice().sort()).toEqual(ids.slice().sort());
    for (const commit of Object.values(state.commits)) {
      expect(commit.id).toMatch(/^[0-9a-f]{7}$/);
      for (const parentId of commit.parentIds) expect(state.commits[parentId]).toBeDefined();
    }
    for (const tip of [...Object.values(state.branches), ...Object.values(state.remoteBranches)]) {
      expect(state.commits[tip]).toBeDefined();
    }
    expect(getHeadCommitId(state)).not.toBeNull();
    expect(state.reflog.length).toBeGreaterThan(0);
    expect(state.reflog[0]?.commitId).toBe(getHeadCommitId(state));
    expect(state.commandHistory).toEqual([]);
  });

  it.each(PRESETS)('preset "%s" is fully deterministic (no randomness)', (preset) => {
    expect(createInitialRepo(preset)).toEqual(createInitialRepo(preset));
  });

  it('diverged-remote has local commits on main and remote-only commits ahead of origin/main', () => {
    const state = createInitialRepo('diverged-remote');
    expect(state.remoteOnlyCommitIds.length).toBeGreaterThanOrEqual(1);
    expect(state.branches.main).not.toBe(state.remoteBranches['origin/main']);
    const mainLog = branchMessages(state, 'main');
    expect(mainLog.length).toBeGreaterThan(3);
  });

  it('bisect-mystery has 12 linear commits, one buggy commit around #7/#8 and a v1.0 tag', () => {
    const state = createInitialRepo('bisect-mystery');
    expect(state.commitOrder).toHaveLength(12);
    const buggy = Object.values(state.commits).filter((c) => c.isBuggy);
    expect(buggy).toHaveLength(1);
    const buggyIndex = state.commitOrder.indexOf((buggy[0] as { id: string }).id) + 1;
    expect([7, 8]).toContain(buggyIndex);
    const v1 = state.tags['v1.0'];
    expect(v1).toBeDefined();
    expect(state.commitOrder.indexOf((v1 as { commitId: string }).commitId)).toBeLessThan(buggyIndex - 1);
    expect(Object.values(state.commits).every((c) => c.parentIds.length <= 1)).toBe(true);
  });

  it('stacked-prs has the stack/1-schema -> stack/2-api -> stack/3-ui chain', () => {
    const state = createInitialRepo('stacked-prs');
    for (const name of ['main', 'stack/1-schema', 'stack/2-api', 'stack/3-ui']) {
      expect(state.branches[name], name).toBeDefined();
    }
    expect(commitOf(state, 'stack/2-api').parentIds[0]).toBe(state.branches['stack/1-schema']);
    expect(commitOf(state, 'stack/3-ui').parentIds[0]).toBe(state.branches['stack/2-api']);
  });

  it('conflict-arena has main and feature/checkout both editing src/checkout.ts differently', () => {
    const state = createInitialRepo('conflict-arena');
    const main = commitOf(state, 'main').files['src/checkout.ts'];
    const feature = commitOf(state, 'feature/checkout').files['src/checkout.ts'];
    expect(main).toBeDefined();
    expect(feature).toBeDefined();
    expect(main).not.toBe(feature);
  });

  it('release-train has a v1.2.0 tag on release/v1.2 and main ahead of it', () => {
    const state = createInitialRepo('release-train');
    expect(state.tags['v1.2.0']).toBeDefined();
    expect(state.branches['release/v1.2']).toBeDefined();
    expect(state.tags['v1.2.0']?.commitId).toBe(state.branches['release/v1.2']);
    expect(state.tags['v1.2.1']).toBeUndefined();
    expect(branchMessages(state, 'main').length).toBeGreaterThan(branchMessages(state, 'release/v1.2').length - 1);
  });
});

describe('command parsing', () => {
  it('tokenizes quoted arguments and keeps HEAD@{N} intact', () => {
    expect(tokenize('git commit -m "hello brave world"')).toEqual(['git', 'commit', '-m', 'hello brave world']);
    expect(tokenize("git commit -m 'single quoted'")).toEqual(['git', 'commit', '-m', 'single quoted']);
    expect(tokenize('git reset --hard HEAD@{2}')).toEqual(['git', 'reset', '--hard', 'HEAD@{2}']);
    expect(tokenize('   git    status   ')).toEqual(['git', 'status']);
  });

  it('rejects empty and unknown commands with an error event', () => {
    const state = createInitialRepo();
    expect(bad(state, '').error).toBeTruthy();
    expect(bad(state, 'git frobnicate').error).toMatch(/not a git command/i);
    expect(bad(state, 'ls -la').error).toBeTruthy();
  });

  it('records every command in commandHistory without mutating the input state', () => {
    const state = createInitialRepo();
    const snapshot = JSON.stringify(state);
    const next = ok(state, 'git status');
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(next.commandHistory).toEqual(['git status']);
    const next2 = ok(next, 'git log --oneline');
    expect(next2.commandHistory).toEqual(['git status', 'git log --oneline']);
  });

  it('never mutates the input state even for mutating commands', () => {
    const state = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt']);
    const snapshot = JSON.stringify(state);
    const result = run(state, 'git commit -m "add a"');
    expect(result.error).toBeUndefined();
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(result.state).not.toBe(state);
  });
});

describe('sandbox helpers: touch and edit', () => {
  it('touch creates an untracked file', () => {
    const state = ok(createInitialRepo(), 'touch notes.md');
    expect(state.workingTree['notes.md']?.status).toBe('untracked');
  });

  it('edit writes content (with \\n escapes) and marks tracked files modified', () => {
    let state = ok(createInitialRepo(), 'edit src/app.ts "line one\\nline two"');
    expect(state.workingTree['src/app.ts']?.content).toBe('line one\nline two');
    expect(state.workingTree['src/app.ts']?.status).toBe('modified');
    state = ok(state, 'edit brand-new.txt "hi"');
    expect(state.workingTree['brand-new.txt']).toEqual({ content: 'hi', status: 'untracked' });
  });

  it('edit requires a file path', () => {
    bad(createInitialRepo(), 'edit');
    bad(createInitialRepo(), 'touch');
  });
});

describe('git status / add / restore', () => {
  it('status reports a clean tree on a fresh repo', () => {
    const result = run(createInitialRepo(), 'git status');
    expect(result.error).toBeUndefined();
    expect(joined(result)).toMatch(/On branch main/);
    expect(joined(result)).toMatch(/working tree clean/);
    expect(result.event.type).toBe('info');
  });

  it('status lists untracked, modified and staged files in separate sections', () => {
    let state = okAll(createInitialRepo(), [
      'touch new.txt',
      'edit README.md "changed readme"',
      'edit src/app.ts "changed app"',
      'git add src/app.ts',
    ]);
    const text = joined(run(state, 'git status'));
    expect(text).toMatch(/Changes to be committed/);
    expect(text).toMatch(/Changes not staged for commit/);
    expect(text).toMatch(/Untracked files/);
    expect(text).toMatch(/new\.txt/);
    expect(text).toMatch(/README\.md/);
    expect(text).toMatch(/src\/app\.ts/);
    state = ok(state, 'git add .');
    expect(joined(run(state, 'git status'))).not.toMatch(/Untracked files/);
  });

  it('add stages a file: stagingArea holds its content and status becomes staged', () => {
    const state = okAll(createInitialRepo(), ['edit notes.md "todo"', 'git add notes.md']);
    expect(state.stagingArea['notes.md']).toBe('todo');
    expect(state.workingTree['notes.md']?.status).toBe('staged');
  });

  it('add . stages every change at once and emits a stage event', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'touch b.txt', 'edit README.md "x"']);
    const result = run(base, 'git add .');
    expect(result.event.type).toBe('stage');
    expect(Object.keys(result.state.stagingArea).sort()).toEqual(['README.md', 'a.txt', 'b.txt']);
  });

  it('add of a missing file fails with a pathspec error', () => {
    expect(bad(createInitialRepo(), 'git add ghost.txt').error).toMatch(/pathspec/i);
  });

  it('restore --staged unstages but keeps the working change', () => {
    const state = okAll(createInitialRepo(), [
      'edit README.md "draft"',
      'git add README.md',
      'git restore --staged README.md',
    ]);
    expect(state.stagingArea['README.md']).toBeUndefined();
    expect(state.workingTree['README.md']).toEqual({ content: 'draft', status: 'modified' });
  });

  it('restore discards working-tree edits of a tracked file', () => {
    const original = createInitialRepo().workingTree['README.md']?.content;
    const state = okAll(createInitialRepo(), ['edit README.md "oops"', 'git restore README.md']);
    expect(state.workingTree['README.md']).toEqual({ content: original, status: 'clean' });
  });

  it('restore on an untracked file fails', () => {
    const state = ok(createInitialRepo(), 'touch scratch.txt');
    expect(bad(state, 'git restore scratch.txt').error).toBeTruthy();
  });
});

describe('git commit', () => {
  it('creates a commit with the previous HEAD as parent and moves the branch', () => {
    const before = okAll(createInitialRepo(), ['edit feature.ts "export const a = 1"', 'git add feature.ts']);
    const parent = head(before);
    const result = run(before, 'git commit -m "Add feature"');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('commit');
    const state = result.state;
    const created = commitOf(state, 'main');
    expect(created.message).toBe('Add feature');
    expect(created.parentIds).toEqual([parent]);
    expect(created.files['feature.ts']).toBe('export const a = 1');
    expect(created.id).toMatch(/^[0-9a-f]{7}$/);
    expect(state.stagingArea).toEqual({});
    expect(state.workingTree['feature.ts']?.status).toBe('clean');
    expect(state.commitOrder.at(-1)).toBe(created.id);
    expect(result.event.affectedCommitIds).toContain(created.id);
    expect(state.reflog[0]?.commitId).toBe(created.id);
    expect(state.reflog[0]?.action).toBe('commit');
  });

  it('commit ids are deterministic for the same command script', () => {
    const script = ['edit a.txt "1"', 'git add a.txt', 'git commit -m "one"'];
    expect(head(okAll(createInitialRepo(), script))).toBe(head(okAll(createInitialRepo(), script)));
  });

  it('commit ids differ for different messages', () => {
    const a = okAll(createInitialRepo(), ['edit a.txt "1"', 'git add a.txt', 'git commit -m "one"']);
    const b = okAll(createInitialRepo(), ['edit a.txt "1"', 'git add a.txt', 'git commit -m "two"']);
    expect(head(a)).not.toBe(head(b));
  });

  it('fails when nothing is staged or no message is given', () => {
    expect(bad(createInitialRepo(), 'git commit -m "empty"').error).toMatch(/nothing to commit/i);
    const staged = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt']);
    expect(bad(staged, 'git commit').error).toBeTruthy();
  });

  it('commit --amend -m rewrites HEAD: same parent, new id, old commit orphaned', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "typo mesage"']);
    const oldId = head(base);
    const parent = commitOf(base, 'main').parentIds[0];
    const amended = ok(base, 'git commit --amend -m "fixed message"');
    const newId = head(amended);
    expect(newId).not.toBe(oldId);
    expect(commitOf(amended, 'main').parentIds[0]).toBe(parent);
    expect(commitOf(amended, 'main').message).toBe('fixed message');
    expect(amended.commits[oldId]?.orphaned).toBe(true);
    expect(amended.commits[newId]?.orphaned).toBeFalsy();
    expect(amended.reflog.map((r) => r.commitId)).toContain(oldId);
  });

  it('commit --amend folds newly staged files into the previous commit', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "add a"']);
    const amended = okAll(base, ['touch b.txt', 'git add b.txt', 'git commit --amend']);
    const node = commitOf(amended, 'main');
    expect(node.message).toBe('add a');
    expect(Object.keys(node.files)).toEqual(expect.arrayContaining(['a.txt', 'b.txt']));
    expect(node.parentIds).toEqual(commitOf(base, 'main').parentIds);
  });
});

describe('git log / diff / blame', () => {
  it('log prints commits newest first', () => {
    const state = okAll(createInitialRepo(), ['touch a.txt', 'git add .', 'git commit -m "newest"']);
    const text = joined(run(state, 'git log'));
    expect(text).toMatch(/commit [0-9a-f]{7}/);
    expect(text.indexOf('newest')).toBeLessThan(text.indexOf('Initial commit'));
    expect(text).toMatch(/HEAD -> main/);
  });

  it('log --oneline prints exactly one line per reachable commit with refs', () => {
    const state = createInitialRepo();
    const result = run(state, 'git log --oneline');
    expect(result.output).toHaveLength(Object.keys(state.commits).length);
    expect(result.output[0]).toContain(head(state));
    expect(result.output[0]).toMatch(/HEAD -> main/);
    expect(result.output[0]).toMatch(/origin\/main/);
  });

  it('log -n limits output', () => {
    const result = run(createInitialRepo(), 'git log --oneline -n 1');
    expect(result.output).toHaveLength(1);
  });

  it('diff shows added and removed lines of a working-tree edit', () => {
    const state = okAll(createInitialRepo(), [
      'edit notes.txt "alpha\\nbeta"',
      'git add notes.txt',
      'git commit -m "notes"',
      'edit notes.txt "alpha\\ngamma"',
    ]);
    const text = joined(run(state, 'git diff'));
    expect(text).toMatch(/notes\.txt/);
    expect(text).toMatch(/^-beta$/m);
    expect(text).toMatch(/^\+gamma$/m);
    expect(text).not.toMatch(/^-alpha$/m);
  });

  it('diff --staged shows staged changes only; plain diff is then empty', () => {
    const state = okAll(createInitialRepo(), ['edit README.md "staged text"', 'git add README.md']);
    expect(joined(run(state, 'git diff --staged'))).toMatch(/^\+staged text$/m);
    expect(joined(run(state, 'git diff')).trim()).toBe('');
  });

  it('blame attributes each line to the commit that introduced it', () => {
    const state = okAll(createInitialRepo(), [
      'edit story.txt "one\\ntwo"',
      'git add story.txt',
      'git commit -m "first draft"',
      'edit story.txt "one\\ntwo\\nthree"',
      'git add story.txt',
      'git commit -m "add third line"',
    ]);
    const first = byMessage(state, 'first draft').id;
    const second = byMessage(state, 'add third line').id;
    const lines = run(state, 'git blame story.txt').output;
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain(first);
    expect(lines[1]).toContain(first);
    expect(lines[2]).toContain(second);
    expect(lines[2]).toContain('three');
  });

  it('blame of an unknown file fails', () => {
    expect(bad(createInitialRepo(), 'git blame nope.txt').error).toBeTruthy();
  });
});

describe('git stash', () => {
  const dirty = (): GitRepoState =>
    okAll(createInitialRepo(), ['edit README.md "wip change"', 'edit new-file.ts "draft"', 'git add new-file.ts']);

  it('stash push saves tracked changes and restores a clean tree', () => {
    const result = run(dirty(), 'git stash push -m "wip"');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('stash');
    const state = result.state;
    expect(state.stash).toHaveLength(1);
    expect(state.stash[0]?.id).toBe('stash@{0}');
    expect(state.stash[0]?.message).toContain('wip');
    expect(state.stash[0]?.branch).toBe('main');
    expect(state.stagingArea).toEqual({});
    expect(state.workingTree['README.md']?.status).toBe('clean');
    expect(state.workingTree['new-file.ts']).toBeUndefined();
  });

  it('bare "git stash" behaves like push and stash list prints entries newest first', () => {
    let state = ok(dirty(), 'git stash');
    state = okAll(state, ['edit README.md "second"', 'git stash']);
    expect(state.stash.map((s) => s.id)).toEqual(['stash@{0}', 'stash@{1}']);
    const list = run(state, 'git stash list').output;
    expect(list).toHaveLength(2);
    expect(list[0]).toMatch(/^stash@\{0\}/);
  });

  it('stash pop brings the changes back and drops the entry', () => {
    const state = okAll(dirty(), ['git stash', 'git stash pop']);
    expect(state.stash).toHaveLength(0);
    expect(state.workingTree['README.md']).toEqual({ content: 'wip change', status: 'modified' });
    expect(state.workingTree['new-file.ts']?.content).toBe('draft');
  });

  it('stash apply keeps the entry', () => {
    const state = okAll(dirty(), ['git stash', 'git stash apply']);
    expect(state.stash).toHaveLength(1);
    expect(state.workingTree['README.md']?.content).toBe('wip change');
  });

  it('stash with no changes or pop on empty stash fails', () => {
    expect(bad(createInitialRepo(), 'git stash').error).toMatch(/no local changes/i);
    expect(bad(createInitialRepo(), 'git stash pop').error).toMatch(/no stash/i);
  });
});

describe('git tag', () => {
  it('creates a lightweight tag on HEAD and lists it', () => {
    const state = ok(createInitialRepo(), 'git tag v0.1');
    expect(state.tags['v0.1']?.commitId).toBe(head(state));
    expect(run(state, 'git tag').output).toContain('v0.1');
  });

  it('creates an annotated tag with a message on a specific commit', () => {
    const base = createInitialRepo();
    const first = byMessage(base, 'Initial commit').id;
    const result = run(base, `git tag -a v0.0 -m "first release" ${first}`);
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('tag');
    expect(result.state.tags['v0.0']).toEqual({ commitId: first, message: 'first release' });
  });

  it('refuses duplicate tags', () => {
    const state = ok(createInitialRepo(), 'git tag v1');
    expect(bad(state, 'git tag v1').error).toMatch(/already exists/i);
  });

  it('keeps HEAD message history intact after tagging', () => {
    const state = ok(createInitialRepo(), 'git tag v1');
    expect(headMessages(state)[0]).toBe(headMessages(createInitialRepo())[0]);
  });
});

describe('executeGitCommand basics', () => {
  it('returns a VisualEvent with every result', () => {
    const result = executeGitCommand(createInitialRepo(), 'git status');
    expect(result.event.summary.length).toBeGreaterThan(0);
    expect(Array.isArray(result.output)).toBe(true);
  });
});
