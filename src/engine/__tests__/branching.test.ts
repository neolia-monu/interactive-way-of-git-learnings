import { describe, expect, it } from 'vitest';
import { createInitialRepo, resolveConflict, type GitRepoState } from '../index';
import {
  bad,
  branchMessages,
  byMessage,
  commitOf,
  currentBranch,
  head,
  headMessages,
  joined,
  ok,
  okAll,
  run,
} from './helpers';

/** clean repo + `feature` branch carrying one extra commit; HEAD back on main. */
function withFeature(): GitRepoState {
  return okAll(createInitialRepo(), [
    'git switch -c feature',
    'edit feature.txt "feature work"',
    'git add feature.txt',
    'git commit -m "Add feature work"',
    'git switch main',
  ]);
}

/** clean repo with two extra commits A then B on main. */
function withTwoCommits(): GitRepoState {
  return okAll(createInitialRepo(), [
    'edit a.txt "A"',
    'git add a.txt',
    'git commit -m "commit A"',
    'edit b.txt "B"',
    'git add b.txt',
    'git commit -m "commit B"',
  ]);
}

describe('git branch', () => {
  it('creates a branch at HEAD and lists branches with a * on the current one', () => {
    const result = run(createInitialRepo(), 'git branch dev');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('branch');
    expect(result.state.branches.dev).toBe(head(result.state));
    expect(currentBranch(result.state)).toBe('main');
    const list = run(result.state, 'git branch').output;
    expect(list).toContain('* main');
    expect(list).toContain('  dev');
  });

  it('creates a branch at an explicit start point', () => {
    const state = ok(withTwoCommits(), 'git branch old HEAD~1');
    expect(state.branches.old).toBe(commitOf(state, 'main').parentIds[0]);
  });

  it('rejects duplicate and invalid branch names', () => {
    const state = ok(createInitialRepo(), 'git branch dev');
    expect(bad(state, 'git branch dev').error).toMatch(/already exists/i);
    expect(bad(state, 'git branch "bad name"').error).toMatch(/not a valid branch name/i);
  });

  it('-d refuses an unmerged branch, -D forces, merged branches delete with -d', () => {
    const state = withFeature();
    expect(bad(state, 'git branch -d feature').error).toMatch(/not fully merged/i);
    const forced = ok(state, 'git branch -D feature');
    expect(forced.branches.feature).toBeUndefined();
    const merged = okAll(state, ['git merge feature', 'git branch -d feature']);
    expect(merged.branches.feature).toBeUndefined();
  });

  it('cannot delete the current branch or a missing branch', () => {
    expect(bad(createInitialRepo(), 'git branch -D main').error).toBeTruthy();
    expect(bad(createInitialRepo(), 'git branch -d ghost').error).toMatch(/not found/i);
  });

  it('deleting an unmerged branch orphans its commits (they stay in state)', () => {
    const state = withFeature();
    const featureCommit = commitOf(state, 'feature').id;
    const next = ok(state, 'git branch -D feature');
    expect(next.commits[featureCommit]?.orphaned).toBe(true);
  });
});

describe('git switch / checkout', () => {
  it('switch -c creates and moves to a new branch, writing a reflog entry', () => {
    const result = run(createInitialRepo(), 'git switch -c topic');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('checkout');
    expect(result.state.head).toEqual({ type: 'branch', ref: 'topic' });
    expect(result.state.branches.topic).toBe(result.state.branches.main);
    expect(result.state.reflog[0]?.action).toBe('checkout');
    expect(result.state.reflog[0]?.message).toMatch(/main to topic/);
  });

  it('switch updates the working tree to the target branch contents', () => {
    const onFeature = ok(withFeature(), 'git switch feature');
    expect(onFeature.workingTree['feature.txt']).toEqual({ content: 'feature work', status: 'clean' });
    const back = ok(onFeature, 'git switch main');
    expect(back.workingTree['feature.txt']).toBeUndefined();
  });

  it('switch to a missing branch fails', () => {
    expect(bad(createInitialRepo(), 'git switch nowhere').error).toBeTruthy();
  });

  it('carries uncommitted changes across when they do not collide', () => {
    const state = okAll(withFeature(), ['edit scratch.txt "mine"', 'git switch feature']);
    expect(state.head).toEqual({ type: 'branch', ref: 'feature' });
    expect(state.workingTree['scratch.txt']).toEqual({ content: 'mine', status: 'untracked' });
  });

  it('refuses to switch when local changes would be overwritten', () => {
    const base = okAll(createInitialRepo(), [
      'git switch -c topic',
      'edit README.md "topic readme"',
      'git add README.md',
      'git commit -m "topic readme"',
      'git switch main',
      'edit README.md "dirty main readme"',
    ]);
    const result = bad(base, 'git switch topic');
    expect(result.error).toMatch(/overwritten|commit or stash/i);
    expect(currentBranch(result.state)).toBe('main');
    expect(result.state.workingTree['README.md']?.content).toBe('dirty main readme');
  });

  it('checkout -b behaves like switch -c; checkout <branch> like switch', () => {
    const state = ok(createInitialRepo(), 'git checkout -b topic');
    expect(state.head).toEqual({ type: 'branch', ref: 'topic' });
    expect(ok(state, 'git checkout main').head).toEqual({ type: 'branch', ref: 'main' });
  });

  it('checkout <commit> detaches HEAD; commits made there are orphaned after switching away', () => {
    const first = byMessage(createInitialRepo(), 'Initial commit').id;
    let state = ok(createInitialRepo(), `git checkout ${first}`);
    expect(state.head).toEqual({ type: 'detached', commitId: first });
    state = okAll(state, ['edit lost.txt "x"', 'git add lost.txt', 'git commit -m "detached work"']);
    const lost = byMessage(state, 'detached work').id;
    expect(state.head).toEqual({ type: 'detached', commitId: lost });
    state = ok(state, 'git switch main');
    expect(state.commits[lost]?.orphaned).toBe(true);
    expect(state.reflog.map((r) => r.commitId)).toContain(lost);
  });

  it('checkout -- <file> restores a file from the index', () => {
    const original = createInitialRepo().workingTree['README.md']?.content;
    const state = okAll(createInitialRepo(), ['edit README.md "nope"', 'git checkout -- README.md']);
    expect(state.workingTree['README.md']?.content).toBe(original);
  });

  it('switch on a remote-only branch name creates a tracking branch (DWIM)', () => {
    const state = createInitialRepo('conflict-arena');
    const withRemote: GitRepoState = {
      ...state,
      branches: Object.fromEntries(Object.entries(state.branches).filter(([name]) => name !== 'feature/checkout')),
    };
    const next = ok(withRemote, 'git switch feature/checkout');
    expect(next.branches['feature/checkout']).toBe(state.remoteBranches['origin/feature/checkout']);
    expect(currentBranch(next)).toBe('feature/checkout');
  });
});

describe('git merge (clean cases)', () => {
  it('fast-forwards when HEAD is an ancestor: no new commit, branch pointer moves', () => {
    const base = withFeature();
    const count = base.commitOrder.length;
    const result = run(base, 'git merge feature');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('merge');
    expect(result.state.branches.main).toBe(base.branches.feature);
    expect(result.state.commitOrder).toHaveLength(count);
    expect(result.state.workingTree['feature.txt']?.status).toBe('clean');
    expect(joined(result)).toMatch(/fast-forward/i);
  });

  it('--no-ff always creates a merge commit with two parents [ours, theirs]', () => {
    const base = withFeature();
    const state = ok(base, 'git merge --no-ff feature');
    const merge = commitOf(state, 'main');
    expect(merge.parentIds).toEqual([base.branches.main, base.branches.feature]);
    expect(merge.message).toMatch(/Merge branch 'feature'/);
    expect(merge.files['feature.txt']).toBe('feature work');
  });

  it('diverged branches with disjoint changes merge into a merge commit automatically', () => {
    const state = okAll(withFeature(), [
      'edit main-only.txt "main work"',
      'git add main-only.txt',
      'git commit -m "main side"',
      'git merge feature',
    ]);
    const merge = commitOf(state, 'main');
    expect(merge.parentIds).toHaveLength(2);
    expect(merge.files['feature.txt']).toBe('feature work');
    expect(merge.files['main-only.txt']).toBe('main work');
    expect(state.mergeInProgress).toBeUndefined();
  });

  it('merges edits to different lines of the same file without conflict', () => {
    const state = okAll(createInitialRepo(), [
      'edit shared.txt "l1\\nl2\\nl3\\nl4\\nl5"',
      'git add shared.txt',
      'git commit -m "add shared"',
      'git switch -c topic',
      'edit shared.txt "l1 topic\\nl2\\nl3\\nl4\\nl5"',
      'git add shared.txt',
      'git commit -m "topic edits top"',
      'git switch main',
      'edit shared.txt "l1\\nl2\\nl3\\nl4\\nl5 main"',
      'git add shared.txt',
      'git commit -m "main edits bottom"',
      'git merge topic',
    ]);
    expect(Object.keys(state.conflicts)).toHaveLength(0);
    expect(commitOf(state, 'main').files['shared.txt']).toBe('l1 topic\nl2\nl3\nl4\nl5 main');
  });

  it('reports already up to date when there is nothing to merge', () => {
    const result = run(createInitialRepo(), 'git merge main');
    expect(result.error).toBeUndefined();
    expect(joined(result)).toMatch(/already up to date/i);
  });

  it('--squash stages the combined changes without creating a merge commit', () => {
    const base = withFeature();
    const result = run(base, 'git merge --squash feature');
    expect(result.error).toBeUndefined();
    expect(result.state.branches.main).toBe(base.branches.main);
    expect(result.state.stagingArea['feature.txt']).toBe('feature work');
    const done = ok(result.state, 'git commit -m "Squashed feature"');
    const squashed = commitOf(done, 'main');
    expect(squashed.parentIds).toEqual([base.branches.main]);
    expect(squashed.files['feature.txt']).toBe('feature work');
  });

  it('merge of an unknown branch fails', () => {
    expect(bad(createInitialRepo(), 'git merge ghost').error).toBeTruthy();
  });

  it('refuses to merge with uncommitted tracked changes', () => {
    const state = okAll(withFeature(), ['edit README.md "dirty"']);
    expect(bad(state, 'git merge feature').error).toMatch(/local changes|commit or stash/i);
  });
});

describe('merge conflicts', () => {
  const conflicted = (): GitRepoState => ok(createInitialRepo('conflict-arena'), 'git merge feature/checkout');

  it('detects a content conflict and enters the merge-in-progress state', () => {
    const base = createInitialRepo('conflict-arena');
    const result = run(base, 'git merge feature/checkout');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('conflict');
    const state = result.state;
    expect(Object.keys(state.conflicts)).toEqual(['src/checkout.ts']);
    const conflict = state.conflicts['src/checkout.ts'];
    expect(conflict?.oursContent).toBe(commitOf(base, 'main').files['src/checkout.ts']);
    expect(conflict?.theirsContent).toBe(commitOf(base, 'feature/checkout').files['src/checkout.ts']);
    expect(conflict?.theirsLabel).toBe('feature/checkout');
    expect(conflict?.oursLabel).toBeTruthy();
    expect(state.mergeInProgress).toEqual({
      sourceBranch: 'feature/checkout',
      sourceCommitId: base.branches['feature/checkout'],
    });
    expect(state.workingTree['src/checkout.ts']?.status).toBe('conflicted');
    expect(state.workingTree['src/checkout.ts']?.content).toMatch(/<<<<<<< [\s\S]*=======[\s\S]*>>>>>>> feature\/checkout/);
    expect(state.branches.main).toBe(base.branches.main);
  });

  it('status mentions unmerged paths while a merge is in progress', () => {
    expect(joined(run(conflicted(), 'git status'))).toMatch(/unmerged|both modified/i);
  });

  it('cannot commit while conflicts remain', () => {
    expect(bad(conflicted(), 'git commit -m "try"').error).toMatch(/unmerged|conflict/i);
  });

  it.each([
    ['ours', (c: { oursContent: string; theirsContent: string }) => c.oursContent],
    ['theirs', (c: { oursContent: string; theirsContent: string }) => c.theirsContent],
  ] as const)('resolveConflict(%s) writes that side, stages the file and clears the conflict', (choice, pick) => {
    const state = conflicted();
    const conflict = state.conflicts['src/checkout.ts'];
    if (!conflict) throw new Error('expected conflict');
    const result = resolveConflict(state, 'src/checkout.ts', choice);
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('conflict');
    expect(result.state.conflicts).toEqual({});
    expect(result.state.workingTree['src/checkout.ts']?.content).toBe(pick(conflict));
    expect(result.state.workingTree['src/checkout.ts']?.status).toBe('staged');
    expect(result.state.mergeInProgress).toBeDefined();
  });

  it('resolveConflict(both) keeps both sides and the merge commit has two parents', () => {
    const state = conflicted();
    const conflict = state.conflicts['src/checkout.ts'];
    const resolved = resolveConflict(state, 'src/checkout.ts', 'both').state;
    const content = resolved.workingTree['src/checkout.ts']?.content ?? '';
    for (const line of (conflict?.oursContent ?? '').split('\n').filter(Boolean)) expect(content).toContain(line);
    for (const line of (conflict?.theirsContent ?? '').split('\n').filter(Boolean)) expect(content).toContain(line);
    expect(content).not.toMatch(/<<<<<<<|>>>>>>>/);
    const done = ok(resolved, 'git commit -m "Merge feature/checkout"');
    const merge = commitOf(done, 'main');
    expect(merge.parentIds).toEqual([state.branches.main, state.branches['feature/checkout']]);
    expect(done.mergeInProgress).toBeUndefined();
    expect(merge.files['src/checkout.ts']).toBe(content);
    expect(merge.files['src/checkout.test.ts']).toBeDefined();
  });

  it('a plain "git commit" without -m finishes the merge using the default message', () => {
    const resolved = resolveConflict(conflicted(), 'src/checkout.ts', 'ours').state;
    const done = ok(resolved, 'git commit');
    expect(commitOf(done, 'main').message).toMatch(/Merge branch 'feature\/checkout'/);
  });

  it('git resolve <file> --theirs works from the terminal, and manual edit + add also resolves', () => {
    const viaCli = ok(conflicted(), 'git resolve src/checkout.ts --theirs');
    expect(viaCli.conflicts).toEqual({});
    const manual = okAll(conflicted(), ['edit src/checkout.ts "hand merged"', 'git add src/checkout.ts']);
    expect(manual.conflicts).toEqual({});
    expect(commitOf(ok(manual, 'git commit -m "manual merge"'), 'main').files['src/checkout.ts']).toBe('hand merged');
  });

  it('resolveConflict on a path that is not conflicted returns an error result', () => {
    const result = resolveConflict(createInitialRepo(), 'README.md', 'ours');
    expect(result.error).toBeTruthy();
    expect(result.event.type).toBe('error');
  });

  it('merge --abort restores the pre-merge working tree', () => {
    const base = createInitialRepo('conflict-arena');
    const aborted = ok(ok(base, 'git merge feature/checkout'), 'git merge --abort');
    expect(aborted.conflicts).toEqual({});
    expect(aborted.mergeInProgress).toBeUndefined();
    expect(aborted.stagingArea).toEqual({});
    expect(aborted.workingTree['src/checkout.ts']?.content).toBe(commitOf(base, 'main').files['src/checkout.ts']);
    expect(aborted.workingTree['src/checkout.ts']?.status).toBe('clean');
    expect(aborted.workingTree['src/checkout.test.ts']).toBeUndefined();
    expect(aborted.branches.main).toBe(base.branches.main);
  });

  it('merge --abort without a merge fails', () => {
    expect(bad(createInitialRepo(), 'git merge --abort').error).toMatch(/no merge/i);
  });
});

describe('git reset', () => {
  it('--soft HEAD~1 moves the branch but keeps the undone commit staged', () => {
    const base = withTwoCommits();
    const result = run(base, 'git reset --soft HEAD~1');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('reset');
    const state = result.state;
    expect(state.branches.main).toBe(commitOf(base, 'main').parentIds[0]);
    expect(state.stagingArea['b.txt']).toBe('B');
    expect(state.workingTree['b.txt']?.status).toBe('staged');
  });

  it('--mixed (the default) unstages but keeps files in the working tree', () => {
    const base = withTwoCommits();
    for (const command of ['git reset --mixed HEAD~1', 'git reset HEAD~1']) {
      const state = ok(base, command);
      expect(state.stagingArea).toEqual({});
      expect(state.workingTree['b.txt']).toEqual({ content: 'B', status: 'untracked' });
    }
  });

  it('--hard discards commits, staging and working changes but keeps untracked files', () => {
    const base = okAll(withTwoCommits(), ['edit a.txt "dirty"', 'touch keep-me.txt']);
    const state = ok(base, 'git reset --hard HEAD~2');
    expect(headMessages(state)[0]).toBe('Document usage');
    expect(state.workingTree['a.txt']).toBeUndefined();
    expect(state.workingTree['b.txt']).toBeUndefined();
    expect(state.workingTree['keep-me.txt']?.status).toBe('untracked');
    expect(state.stagingArea).toEqual({});
  });

  it('orphans the dropped commits but keeps them in the reflog', () => {
    const base = withTwoCommits();
    const dropped = head(base);
    const state = ok(base, 'git reset --hard HEAD~1');
    expect(state.commits[dropped]?.orphaned).toBe(true);
    expect(state.reflog[0]?.action).toBe('reset');
    expect(state.reflog.some((r) => r.commitId === dropped)).toBe(true);
  });

  it('accepts HEAD@{N}, branch names and commit ids as targets', () => {
    const base = withTwoCommits();
    const afterHard = ok(base, 'git reset --hard HEAD~1');
    expect(head(ok(afterHard, 'git reset --hard HEAD@{1}'))).toBe(head(base));
    const first = byMessage(base, 'Initial commit').id;
    expect(head(ok(base, `git reset --hard ${first}`))).toBe(first);
    const withBranch = ok(base, 'git branch snapshot HEAD~1');
    expect(head(ok(withBranch, 'git reset --hard snapshot'))).toBe(withBranch.branches.snapshot);
  });

  it('fails for unknown targets and for HEAD~N beyond the root', () => {
    expect(bad(createInitialRepo(), 'git reset --hard nonsense').error).toBeTruthy();
    expect(bad(createInitialRepo(), 'git reset --hard HEAD~99').error).toBeTruthy();
  });

  it('on a detached HEAD only HEAD moves, not any branch', () => {
    const base = withTwoCommits();
    const mainTip = base.branches.main;
    const detached = ok(base, `git checkout ${mainTip}`);
    const reset = ok(detached, 'git reset --hard HEAD~1');
    expect(reset.head.type).toBe('detached');
    expect(reset.branches.main).toBe(mainTip);
  });
});

describe('git revert and cherry-pick', () => {
  it('revert adds a new commit that undoes an earlier one, keeping history', () => {
    const base = withTwoCommits();
    const result = run(base, 'git revert HEAD');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('revert');
    const state = result.state;
    const reverted = commitOf(state, 'main');
    expect(reverted.message).toBe('Revert "commit B"');
    expect(reverted.parentIds).toEqual([head(base)]);
    expect(reverted.files['b.txt']).toBeUndefined();
    expect(reverted.files['a.txt']).toBe('A');
    expect(state.workingTree['b.txt']).toBeUndefined();
    expect(state.commits[head(base)]?.orphaned).toBeFalsy();
  });

  it('revert can undo a non-HEAD commit by id', () => {
    const base = withTwoCommits();
    const a = byMessage(base, 'commit A').id;
    const state = ok(base, `git revert ${a}`);
    const files = commitOf(state, 'main').files;
    expect(files['a.txt']).toBeUndefined();
    expect(files['b.txt']).toBe('B');
  });

  it('revert reports a conflict when later changes touch the same lines', () => {
    const base = okAll(createInitialRepo(), [
      'edit c.txt "v1"',
      'git add c.txt',
      'git commit -m "c v1"',
      'edit c.txt "v2"',
      'git add c.txt',
      'git commit -m "c v2"',
      'edit c.txt "v3"',
      'git add c.txt',
      'git commit -m "c v3"',
    ]);
    const target = byMessage(base, 'c v2').id;
    const result = run(base, `git revert ${target}`);
    expect(result.event.type).toBe('conflict');
    expect(result.state.conflicts['c.txt']).toBeDefined();
  });

  it('cherry-pick copies a commit onto the current branch as a new commit', () => {
    const base = withFeature();
    const source = commitOf(base, 'feature');
    const result = run(base, `git cherry-pick ${source.id}`);
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('cherry-pick');
    const picked = commitOf(result.state, 'main');
    expect(picked.id).not.toBe(source.id);
    expect(picked.message).toBe(source.message);
    expect(picked.parentIds).toEqual([base.branches.main]);
    expect(picked.files['feature.txt']).toBe('feature work');
    expect(result.state.branches.feature).toBe(source.id);
    expect(result.event.affectedCommitIds).toContain(picked.id);
  });

  it('cherry-pick by branch name picks its tip', () => {
    const state = ok(withFeature(), 'git cherry-pick feature');
    expect(headMessages(state)[0]).toBe('Add feature work');
  });

  it('cherry-pick of a change that is already present fails as empty', () => {
    const state = ok(withFeature(), 'git cherry-pick feature');
    expect(bad(state, 'git cherry-pick feature').error).toMatch(/empty|nothing to commit/i);
  });

  it('cherry-pick of an unknown commit fails', () => {
    expect(bad(createInitialRepo(), 'git cherry-pick deadbee').error).toBeTruthy();
  });

  it('cherry-pick keeps unrelated branch history untouched', () => {
    const base = withFeature();
    const state = ok(base, 'git cherry-pick feature');
    expect(branchMessages(state, 'feature')).toEqual(branchMessages(base, 'feature'));
  });
});
