import { describe, expect, it } from 'vitest';
import {
  applyInteractiveRebase,
  createInitialRepo,
  getHeadCommitId,
  simulateRemoteCommit,
  type GitRepoState,
} from '../index';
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

/** clean repo with three extra local commits X, Y, Z (each adds its own file). */
function withXYZ(): GitRepoState {
  return okAll(createInitialRepo(), [
    'edit x.txt "X"',
    'git add x.txt',
    'git commit -m "commit X"',
    'edit y.txt "Y"',
    'git add y.txt',
    'git commit -m "commit Y"',
    'edit z.txt "Z"',
    'git add z.txt',
    'git commit -m "commit Z"',
  ]);
}

describe('fetch', () => {
  it('moves origin/* forward, clears remote-only commits and leaves local branches alone', () => {
    const base = createInitialRepo('diverged-remote');
    const remoteOnly = base.remoteOnlyCommitIds;
    expect(remoteOnly.length).toBeGreaterThan(0);
    const result = run(base, 'git fetch origin');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('fetch');
    expect(remoteOnly).toContain(result.state.remoteBranches['origin/main']);
    expect(result.state.remoteOnlyCommitIds).toEqual([]);
    expect(result.state.branches.main).toBe(base.branches.main);
    expect(result.state.reflog).toEqual(base.reflog);
  });

  it('plain "git fetch" works and status then reports divergence', () => {
    const state = ok(createInitialRepo('diverged-remote'), 'git fetch');
    expect(joined(run(state, 'git status'))).toMatch(/diverged|ahead|behind/i);
  });

  it('is a no-op when already up to date', () => {
    const result = run(createInitialRepo(), 'git fetch');
    expect(result.error).toBeUndefined();
    expect(result.state.remoteBranches).toEqual(createInitialRepo().remoteBranches);
  });
});

describe('simulateRemoteCommit', () => {
  it('adds a remote-only commit on top of the remote branch without touching origin/main or the input', () => {
    const base = createInitialRepo();
    const snapshot = JSON.stringify(base);
    const next = simulateRemoteCommit(base, 'main', 'Teammate fixes typo', 'Grace', {
      'README.md': 'fixed readme',
    });
    expect(JSON.stringify(base)).toBe(snapshot);
    expect(next.remoteBranches['origin/main']).toBe(base.remoteBranches['origin/main']);
    expect(next.remoteOnlyCommitIds).toHaveLength(1);
    const created = next.commits[next.remoteOnlyCommitIds[0] as string];
    expect(created?.message).toBe('Teammate fixes typo');
    expect(created?.author).toBe('Grace');
    expect(created?.parentIds).toEqual([base.remoteBranches['origin/main']]);
    expect(created?.files['README.md']).toBe('fixed readme');
    expect(next.commitOrder.at(-1)).toBe(created?.id);
  });

  it('chains subsequent remote commits and works without explicit files', () => {
    const one = simulateRemoteCommit(createInitialRepo(), 'main', 'first', 'Ada');
    const two = simulateRemoteCommit(one, 'main', 'second', 'Ada');
    expect(two.remoteOnlyCommitIds).toHaveLength(2);
    const second = two.commits[two.remoteOnlyCommitIds[1] as string];
    expect(second?.parentIds).toEqual([two.remoteOnlyCommitIds[0]]);
    const afterFetch = ok(two, 'git fetch');
    expect(afterFetch.remoteBranches['origin/main']).toBe(second?.id);
  });

  it('a fetch then fast-forward pull brings the commit into the local branch', () => {
    const state = okAll(simulateRemoteCommit(createInitialRepo(), 'main', 'remote work', 'Linus'), ['git pull']);
    expect(headMessages(state)[0]).toBe('remote work');
    expect(state.branches.main).toBe(state.remoteBranches['origin/main']);
  });
});

describe('pull', () => {
  it('pull (merge) integrates remote commits with a merge commit when diverged', () => {
    const base = createInitialRepo('diverged-remote');
    const localTip = base.branches.main;
    const result = run(base, 'git pull');
    expect(result.error).toBeUndefined();
    const merge = commitOf(result.state, 'main');
    expect(merge.parentIds).toHaveLength(2);
    expect(merge.parentIds[0]).toBe(localTip);
    expect(merge.parentIds[1]).toBe(result.state.remoteBranches['origin/main']);
    expect(result.state.remoteOnlyCommitIds).toEqual([]);
  });

  it('pull --rebase replays local commits on top of origin/main keeping history linear', () => {
    const base = createInitialRepo('diverged-remote');
    const localMessages = branchMessages(base, 'main').slice(0, 2);
    const oldLocalTip = base.branches.main;
    const result = run(base, 'git pull --rebase');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('rebase');
    const state = result.state;
    expect(headMessages(state).slice(0, 2)).toEqual(localMessages);
    let node = commitOf(state, 'main');
    let guard = 0;
    while (node.parentIds[0] && guard++ < 50) {
      expect(node.parentIds).toHaveLength(1);
      node = state.commits[node.parentIds[0]] as typeof node;
    }
    expect(commitOf(state, 'main').id).not.toBe(oldLocalTip);
    expect(state.commits[oldLocalTip]?.orphaned).toBe(true);
    const remoteTip = state.remoteBranches['origin/main'] as string;
    const ancestors: string[] = [];
    let cursor: string | undefined = state.commits[state.branches.main as string]?.parentIds[0];
    while (cursor) {
      ancestors.push(cursor);
      cursor = state.commits[cursor]?.parentIds[0];
    }
    expect(ancestors).toContain(remoteTip);
  });

  it('pull reports already up to date when nothing changed', () => {
    const result = run(createInitialRepo(), 'git pull');
    expect(result.error).toBeUndefined();
    expect(joined(result)).toMatch(/already up to date/i);
  });

  it('pull on a branch without a remote counterpart fails', () => {
    const state = ok(createInitialRepo(), 'git switch -c local-only');
    expect(bad(state, 'git pull').error).toBeTruthy();
  });
});

describe('push', () => {
  it('fast-forwards origin/<branch> to the local tip', () => {
    const state = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "a"']);
    const result = run(state, 'git push');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('push');
    expect(result.state.remoteBranches['origin/main']).toBe(state.branches.main);
    expect(joined(run(result.state, 'git push'))).toMatch(/up-to-date/i);
  });

  it('is rejected when the remote has commits we have not integrated', () => {
    const state = createInitialRepo('diverged-remote');
    const result = bad(state, 'git push');
    expect(result.error).toMatch(/rejected/i);
    expect(result.state.remoteBranches).toEqual(state.remoteBranches);
    expect(result.state.remoteOnlyCommitIds).toEqual(state.remoteOnlyCommitIds);
  });

  it('is still rejected after fetch while histories are diverged (non-fast-forward)', () => {
    const state = ok(createInitialRepo('diverged-remote'), 'git fetch');
    expect(bad(state, 'git push').error).toMatch(/rejected/i);
  });

  it('--force-with-lease is rejected when someone pushed since our last fetch', () => {
    const state = createInitialRepo('diverged-remote');
    expect(bad(state, 'git push --force-with-lease').error).toMatch(/rejected|stale/i);
  });

  it('--force-with-lease succeeds after an amend of a pushed commit when remote is as we last saw it', () => {
    const base = ok(createInitialRepo(), 'git commit --amend -m "Rewritten history"');
    expect(bad(base, 'git push').error).toMatch(/rejected/i);
    const pushed = ok(base, 'git push --force-with-lease');
    expect(pushed.remoteBranches['origin/main']).toBe(pushed.branches.main);
  });

  it('--force overwrites unseen remote commits, which become orphaned', () => {
    const base = createInitialRepo('diverged-remote');
    const dropped = base.remoteOnlyCommitIds;
    const state = ok(base, 'git push --force');
    expect(state.remoteBranches['origin/main']).toBe(state.branches.main);
    expect(state.remoteOnlyCommitIds).toEqual([]);
    for (const id of dropped) expect(state.commits[id]?.orphaned).toBe(true);
  });

  it('push -u origin <new branch> publishes a branch; bare push without upstream fails', () => {
    const state = okAll(createInitialRepo(), ['git switch -c feat/new', 'touch n.txt', 'git add n.txt', 'git commit -m "n"']);
    expect(bad(state, 'git push').error).toMatch(/upstream|set-upstream|-u/i);
    const pushed = ok(state, 'git push -u origin feat/new');
    expect(pushed.remoteBranches['origin/feat/new']).toBe(pushed.branches['feat/new']);
    expect(ok(pushed, 'git push').remoteBranches['origin/feat/new']).toBe(pushed.branches['feat/new']);
  });

  it('push of an unknown branch fails', () => {
    expect(bad(createInitialRepo(), 'git push origin ghost').error).toBeTruthy();
  });
});

describe('rebase', () => {
  it('git rebase <onto> replays commits and skips ones already upstream (stacked PR after squash-merge)', () => {
    const base = ok(createInitialRepo('stacked-prs'), 'git switch stack/2-api');
    const oldTip = base.branches['stack/2-api'] as string;
    const result = run(base, 'git rebase main');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('rebase');
    const state = result.state;
    expect(currentBranch(state)).toBe('stack/2-api');
    expect(commitOf(state, 'stack/2-api').parentIds[0]).toBe(base.branches.main);
    expect(commitOf(state, 'stack/2-api').message).toBe(commitOf(base, 'stack/2-api').message);
    expect(state.remoteBranches['origin/stack/2-api']).toBe(oldTip);
    expect(headMessages(state).filter((m) => m === 'Add user schema')).toHaveLength(0);
  });

  it('rebase --onto <newbase> <upstream> <branch> transplants only the commits after <upstream>', () => {
    const base = createInitialRepo('stacked-prs');
    const oldApi = base.branches['stack/2-api'] as string;
    const result = run(base, 'git rebase --onto main stack/1-schema stack/2-api');
    expect(result.error).toBeUndefined();
    const state = result.state;
    expect(currentBranch(state)).toBe('stack/2-api');
    const api = commitOf(state, 'stack/2-api');
    expect(api.parentIds).toEqual([base.branches.main]);
    expect(api.message).toBe(commitOf(base, 'stack/2-api').message);
    expect(api.files['src/api/users.ts']).toBeDefined();
    expect(state.branches['stack/1-schema']).toBe(base.branches['stack/1-schema']);
    expect(state.branches['stack/3-ui']).toBe(base.branches['stack/3-ui']);
    expect(state.commits[oldApi]?.orphaned).toBeFalsy();
  });

  it('can restack the whole stack with two --onto rebases; old commits become orphaned once the force-push lands', () => {
    const base = createInitialRepo('stacked-prs');
    const oldApi = base.branches['stack/2-api'] as string;
    const oldUi = base.branches['stack/3-ui'] as string;
    const state = okAll(base, [
      'git rebase --onto main stack/1-schema stack/2-api',
      `git rebase --onto stack/2-api ${oldApi} stack/3-ui`,
    ]);
    const ui = commitOf(state, 'stack/3-ui');
    expect(ui.parentIds[0]).toBe(state.branches['stack/2-api']);
    expect(ui.files['src/ui/UsersPage.tsx']).toBeDefined();
    expect(currentBranch(state)).toBe('stack/3-ui');
    expect(state.commits[oldUi]?.orphaned).toBeFalsy();
    const pushed = okAll(state, [
      'git push --force-with-lease origin stack/2-api',
      'git push --force-with-lease origin stack/3-ui',
    ]);
    expect(pushed.commits[oldApi]?.orphaned).toBe(true);
    expect(pushed.commits[oldUi]?.orphaned).toBe(true);
  });

  it('then force-with-lease publishes the restacked branches (they were pushed before)', () => {
    const state = okAll(createInitialRepo('stacked-prs'), [
      'git rebase --onto main stack/1-schema stack/2-api',
      'git push --force-with-lease origin stack/2-api',
    ]);
    expect(state.remoteBranches['origin/stack/2-api']).toBe(state.branches['stack/2-api']);
  });

  it('fast-forwards when the current branch is behind the target', () => {
    const base = ok(createInitialRepo('stacked-prs'), 'git switch stack/1-schema');
    const result = run(base, 'git rebase stack/3-ui');
    expect(result.error).toBeUndefined();
    expect(result.state.branches['stack/1-schema']).toBe(base.branches['stack/3-ui']);
  });

  it('says up to date when already based on the target', () => {
    const base = createInitialRepo('stacked-prs');
    expect(joined(run(base, 'git rebase stack/1-schema'))).toMatch(/up to date/i);
  });

  it('refuses to rebase with a dirty working tree', () => {
    const state = okAll(createInitialRepo('stacked-prs'), ['edit README.md "dirty"']);
    expect(bad(state, 'git rebase main').error).toMatch(/unstaged|uncommitted|commit or stash/i);
  });

  it('aborts cleanly (state unchanged) when replaying a commit conflicts', () => {
    const base = ok(createInitialRepo('conflict-arena'), 'git switch feature/checkout');
    const result = run(base, 'git rebase main');
    expect(result.error).toMatch(/conflict/i);
    expect(result.event.type).toBe('conflict');
    expect(result.state.branches).toEqual(base.branches);
    expect(result.state.conflicts).toEqual({});
  });

  it('rebase -i lists the commits to edit as pick lines and changes nothing', () => {
    const base = withXYZ();
    const result = run(base, 'git rebase -i HEAD~3');
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('rebase');
    const lines = result.output.filter((line) => line.startsWith('pick '));
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('commit X');
    expect(lines[2]).toContain('commit Z');
    expect(result.state.branches).toEqual(base.branches);
  });
});

describe('applyInteractiveRebase', () => {
  const plan = (state: GitRepoState) => {
    const x = byMessage(state, 'commit X').id;
    const y = byMessage(state, 'commit Y').id;
    const z = byMessage(state, 'commit Z').id;
    return { x, y, z };
  };

  it('pick keeps every commit (rewritten with new ids, old ones orphaned)', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const result = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'pick' },
      { commitId: z, action: 'pick' },
    ]);
    expect(result.error).toBeUndefined();
    expect(result.event.type).toBe('rebase');
    expect(headMessages(result.state).slice(0, 3)).toEqual(['commit Z', 'commit Y', 'commit X']);
    expect(result.state.commits[z]?.orphaned).toBe(true);
    expect(getHeadCommitId(result.state)).not.toBe(z);
  });

  it('reword changes only the message', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const state = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'reword', newMessage: 'Better message for Y' },
      { commitId: z, action: 'pick' },
    ]).state;
    expect(headMessages(state).slice(0, 3)).toEqual(['commit Z', 'Better message for Y', 'commit X']);
    expect(commitOf(state, 'main').files['y.txt']).toBe('Y');
  });

  it('squash melds a commit into the previous one and joins the messages', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const state = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'squash' },
      { commitId: z, action: 'pick' },
    ]).state;
    const msgs = headMessages(state);
    expect(msgs[0]).toBe('commit Z');
    expect(msgs[1]).toContain('commit X');
    expect(msgs[1]).toContain('commit Y');
    const squashed = state.commits[commitOf(state, 'main').parentIds[0] as string];
    expect(squashed?.files['x.txt']).toBe('X');
    expect(squashed?.files['y.txt']).toBe('Y');
    expect(branchMessages(state, 'main')).toHaveLength(branchMessages(base, 'main').length - 1);
  });

  it('fixup melds a commit but keeps only the previous message', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const state = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'pick' },
      { commitId: z, action: 'fixup' },
    ]).state;
    expect(headMessages(state)[0]).toBe('commit Y');
    expect(commitOf(state, 'main').files['z.txt']).toBe('Z');
  });

  it('drop removes a commit and its changes', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const state = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'drop' },
      { commitId: z, action: 'pick' },
    ]).state;
    expect(headMessages(state).slice(0, 2)).toEqual(['commit Z', 'commit X']);
    expect(commitOf(state, 'main').files['y.txt']).toBeUndefined();
    expect(state.workingTree['y.txt']).toBeUndefined();
    expect(state.commits[y]?.orphaned).toBe(true);
  });

  it('can reorder commits when they are independent', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const state = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: z, action: 'pick' },
      { commitId: y, action: 'pick' },
      { commitId: x, action: 'pick' },
    ]).state;
    expect(headMessages(state).slice(0, 3)).toEqual(['commit X', 'commit Y', 'commit Z']);
  });

  it('rejects a squash/fixup with nothing before it, and unknown commits', () => {
    const base = withXYZ();
    const { x, y, z } = plan(base);
    const first = applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'squash' },
      { commitId: y, action: 'pick' },
      { commitId: z, action: 'pick' },
    ]);
    expect(first.error).toMatch(/squash|fixup|previous/i);
    expect(first.state.branches).toEqual(base.branches);
    const unknown = applyInteractiveRebase(base, 'HEAD~3', [{ commitId: 'abcdef0', action: 'pick' }]);
    expect(unknown.error).toBeTruthy();
    expect(unknown.event.type).toBe('error');
  });

  it('is pure: the input state is not mutated', () => {
    const base = withXYZ();
    const snapshot = JSON.stringify(base);
    const { x, y, z } = plan(base);
    applyInteractiveRebase(base, 'HEAD~3', [
      { commitId: x, action: 'pick' },
      { commitId: y, action: 'drop' },
      { commitId: z, action: 'pick' },
    ]);
    expect(JSON.stringify(base)).toBe(snapshot);
  });
});

describe('reflog and rescue', () => {
  it('reflog lists HEAD movements newest first', () => {
    const state = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "a"']);
    const lines = run(state, 'git reflog').output;
    expect(lines[0]).toMatch(/HEAD@\{0\}.*commit.*a/);
    expect(lines[1]).toMatch(/HEAD@\{1\}/);
    expect(state.reflog.map((r) => r.index)).toEqual(state.reflog.map((_, i) => i));
  });

  it('recovers commits lost to reset --hard via HEAD@{1}', () => {
    const base = okAll(createInitialRepo(), [
      'edit a.txt "A"',
      'git add a.txt',
      'git commit -m "precious work"',
    ]);
    const precious = head(base);
    const lost = ok(base, 'git reset --hard HEAD~1');
    expect(lost.commits[precious]?.orphaned).toBe(true);
    expect(lost.workingTree['a.txt']).toBeUndefined();
    expect(joined(run(lost, 'git reflog'))).toContain(precious);
    const rescued = ok(lost, 'git reset --hard HEAD@{1}');
    expect(head(rescued)).toBe(precious);
    expect(rescued.commits[precious]?.orphaned).toBeFalsy();
    expect(rescued.workingTree['a.txt']?.content).toBe('A');
  });

  it('can also rescue by creating a branch at a reflog commit id', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "will be lost"']);
    const lostId = head(base);
    const state = okAll(base, ['git reset --hard HEAD~1', `git branch rescue ${lostId}`]);
    expect(state.branches.rescue).toBe(lostId);
    expect(state.commits[lostId]?.orphaned).toBeFalsy();
  });
});

describe('git bisect', () => {
  const isBad = (state: GitRepoState): boolean => {
    const id = getHeadCommitId(state) as string;
    return (state.commits[id]?.files['src/pricing.ts'] ?? '').includes('BUG');
  };

  it('requires start before good/bad and reset only while bisecting', () => {
    const base = createInitialRepo('bisect-mystery');
    expect(bad(base, 'git bisect bad').error).toMatch(/start/i);
    expect(bad(base, 'git bisect reset').error).toBeTruthy();
  });

  it('finds the culprit commit in a 12-commit history in at most 4 steps and resets cleanly', () => {
    const base = createInitialRepo('bisect-mystery');
    const buggy = Object.values(base.commits).find((c) => c.isBuggy);
    expect(buggy).toBeDefined();
    let state = ok(base, 'git bisect start');
    expect(state.bisect.active).toBe(true);
    state = ok(state, 'git bisect bad');
    expect(state.bisect.badCommitId).toBe(base.branches.main);
    const started = run(state, 'git bisect good v1.0');
    expect(started.error).toBeUndefined();
    expect(started.event.type).toBe('bisect');
    state = started.state;
    const goodIndex = base.commitOrder.indexOf(base.tags['v1.0']?.commitId as string);
    expect(state.bisect.candidates).toHaveLength(base.commitOrder.length - goodIndex - 1);
    expect(state.bisect.currentCommitId).toBeDefined();
    expect(state.head).toEqual({ type: 'detached', commitId: state.bisect.currentCommitId });

    let steps = 0;
    while (!state.bisect.culpritCommitId) {
      expect(steps++).toBeLessThan(5);
      state = ok(state, isBad(state) ? 'git bisect bad' : 'git bisect good');
    }
    expect(steps).toBeLessThanOrEqual(4);
    expect(state.bisect.culpritCommitId).toBe(buggy?.id);

    const finished = ok(state, 'git bisect reset');
    expect(finished.bisect.active).toBe(false);
    expect(finished.head).toEqual({ type: 'branch', ref: 'main' });
    expect(head(finished)).toBe(base.branches.main);
    expect(finished.workingTree['src/pricing.ts']?.content).toBe(commitOf(base, 'main').files['src/pricing.ts']);
  });

  it('announces the first bad commit in the output', () => {
    let state = okAll(createInitialRepo('bisect-mystery'), ['git bisect start', 'git bisect bad', 'git bisect good v1.0']);
    let last = '';
    while (!state.bisect.culpritCommitId) {
      const result = run(state, isBad(state) ? 'git bisect bad' : 'git bisect good');
      state = result.state;
      last = joined(result);
    }
    expect(last).toMatch(/first bad commit/i);
  });

  it('rejects a good commit that is not an ancestor of the bad one', () => {
    const state = okAll(createInitialRepo('bisect-mystery'), ['git bisect start', 'git bisect bad v1.0']);
    expect(bad(state, 'git bisect good main').error).toMatch(/ancestor|descendant/i);
  });

  it('accepts explicit refs: bisect bad <ref>', () => {
    const base = createInitialRepo('bisect-mystery');
    const state = okAll(base, ['git bisect start', `git bisect bad ${base.branches.main}`]);
    expect(state.bisect.badCommitId).toBe(base.branches.main);
    expect(state.bisect.goodCommitIds).toEqual([]);
  });
});

describe('git worktree', () => {
  it('adds, lists and removes linked worktrees', () => {
    let state = okAll(createInitialRepo(), ['git branch hotfix']);
    const added = run(state, 'git worktree add ../hotfix hotfix');
    expect(added.error).toBeUndefined();
    expect(added.event.type).toBe('worktree');
    state = added.state;
    expect(state.worktrees).toHaveLength(2);
    expect(state.worktrees[1]).toMatchObject({ path: '../hotfix', branch: 'hotfix', headCommitId: state.branches.hotfix });
    const listing = run(state, 'git worktree list').output;
    expect(listing).toHaveLength(2);
    expect(listing[1]).toContain('../hotfix');
    expect(listing[1]).toContain('hotfix');
    state = ok(state, 'git worktree remove ../hotfix');
    expect(state.worktrees).toHaveLength(1);
    expect(state.branches.hotfix).toBeDefined();
  });

  it('add -b creates a new branch for the worktree', () => {
    const state = ok(createInitialRepo(), 'git worktree add -b review ../review');
    expect(state.branches.review).toBe(state.branches.main);
    expect(state.worktrees[1]?.branch).toBe('review');
  });

  it('refuses a branch that is already checked out, a duplicate path, a missing branch', () => {
    const base = ok(createInitialRepo(), 'git branch hotfix');
    expect(bad(base, 'git worktree add ../main-copy main').error).toMatch(/already (checked out|used)/i);
    expect(bad(base, 'git worktree add ../x ghost').error).toBeTruthy();
    const added = ok(base, 'git worktree add ../hotfix hotfix');
    expect(bad(added, 'git worktree add ../hotfix main').error).toBeTruthy();
  });

  it('blocks switching to or deleting a branch checked out in another worktree', () => {
    const state = okAll(createInitialRepo(), ['git branch hotfix', 'git worktree add ../hotfix hotfix']);
    expect(bad(state, 'git switch hotfix').error).toMatch(/worktree|checked out/i);
    expect(bad(state, 'git branch -D hotfix').error).toMatch(/worktree|checked out/i);
  });

  it('cannot remove the main worktree or an unknown path', () => {
    const state = createInitialRepo();
    expect(bad(state, 'git worktree remove .').error).toMatch(/main/i);
    expect(bad(state, 'git worktree remove ../nope').error).toBeTruthy();
  });

  it('keeps worktree head ids in sync when the branch moves', () => {
    const state = okAll(createInitialRepo(), ['git branch hotfix', 'git worktree add ../hotfix hotfix', 'touch a.txt', 'git add a.txt', 'git commit -m "a"']);
    expect(state.worktrees[0]?.headCommitId).toBe(state.branches.main);
    expect(state.worktrees[1]?.headCommitId).toBe(state.branches.hotfix);
  });
});
