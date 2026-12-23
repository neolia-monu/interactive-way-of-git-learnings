import { describe, expect, it } from 'vitest';
import { createInitialRepo, executeGitCommand } from '../index';
import { buildGitObjectDatabase } from '../internals';
import type { GitRepoState } from '../types';
import { byMessage, head, ok, okAll } from './helpers';

function makeSyntheticState(overrides: Partial<GitRepoState> = {}): GitRepoState {
  return {
    commits: {
      aaaa111: {
        id: 'aaaa111',
        parentIds: [],
        message: 'first',
        author: 'Ada',
        timestamp: 1000,
        files: {
          'README.md': '# Hello\n',
          'copy.md': '# Hello\n',
        },
      },
      bbbb222: {
        id: 'bbbb222',
        parentIds: ['aaaa111'],
        message: 'empty change',
        author: 'Ada',
        timestamp: 2000,
        files: {
          'README.md': '# Hello\n',
          'copy.md': '# Hello\n',
        },
      },
    },
    commitOrder: ['aaaa111', 'bbbb222'],
    remoteOnlyCommitIds: [],
    branches: { main: 'bbbb222' },
    remoteBranches: { 'origin/main': 'aaaa111' },
    tags: { v1: { commitId: 'aaaa111', message: 'First release' } },
    head: { type: 'branch', ref: 'main' },
    workingTree: {},
    stagingArea: {},
    conflicts: {},
    stash: [],
    reflog: [{ index: 0, commitId: 'bbbb222', action: 'commit', message: 'empty change' }],
    bisect: { active: false, goodCommitIds: [], candidates: [] },
    worktrees: [],
    commandHistory: [],
    ...overrides,
  };
}

describe('buildGitObjectDatabase', () => {
  it('produces deterministic 7-char and 12-char content-addressed hashes across runs', () => {
    const state = createInitialRepo('clean');
    const first = buildGitObjectDatabase(state);
    const second = buildGitObjectDatabase(state);

    expect(first).toEqual(second);
    expect(first.blobs.length).toBeGreaterThan(0);
    expect(first.trees.length).toBeGreaterThan(0);
    expect(first.commits.length).toBe(state.commitOrder.length);

    for (const blob of first.blobs) {
      expect(blob.sha).toMatch(/^[0-9a-f]{7}$/);
      expect(blob.fullSha).toMatch(/^[0-9a-f]{12}$/);
      expect(blob.fullSha.startsWith(blob.sha)).toBe(true);
    }
    for (const tree of first.trees) {
      expect(tree.sha).toMatch(/^[0-9a-f]{7}$/);
      expect(tree.fullSha).toMatch(/^[0-9a-f]{12}$/);
      expect(tree.fullSha.startsWith(tree.sha)).toBe(true);
    }
    for (const commit of first.commits) {
      expect(commit.sha).toBe(commit.sha.toLowerCase());
      expect(commit.fullSha).toMatch(/^[0-9a-f]{12}$/);
    }
  });

  it('deduplicates identical blob content across commits and different paths', () => {
    const state = makeSyntheticState();
    const db = buildGitObjectDatabase(state);

    expect(db.blobs).toHaveLength(1);
    const blob = db.blobs[0]!;
    expect(blob.content).toBe('# Hello\n');
    expect(blob.sizeBytes).toBe(8);
    expect(blob.paths).toEqual(['README.md', 'copy.md']);
    expect(blob.commitIds).toEqual(['aaaa111', 'bbbb222']);
    expect(blob.reuseCount).toBe(4);
    expect(db.stats.totalBlobs).toBe(1);
    expect(db.stats.deduplicatedBlobRefs).toBe(3);
  });

  it('computes exact UTF-8 byte sizes for multibyte blob content', () => {
    const content = 'café 🚀\n';
    const state = makeSyntheticState({
      commits: {
        aaaa111: {
          id: 'aaaa111',
          parentIds: [],
          message: 'unicode',
          author: 'Ada',
          timestamp: 1000,
          files: { 'utf8.txt': content },
        },
      },
      commitOrder: ['aaaa111'],
      branches: { main: 'aaaa111' },
      remoteBranches: {},
      tags: {},
      reflog: [{ index: 0, commitId: 'aaaa111', action: 'commit', message: 'unicode' }],
    });

    const db = buildGitObjectDatabase(state);
    expect(db.blobs).toHaveLength(1);
    expect(db.blobs[0]!.sizeBytes).toBe(new TextEncoder().encode(content).byteLength);
    expect(db.blobs[0]!.sizeBytes).toBeGreaterThan(content.length);
  });

  it('produces identical tree hashes for identical snapshots across commits', () => {
    const state = makeSyntheticState();
    const db = buildGitObjectDatabase(state);

    expect(db.trees).toHaveLength(1);
    const tree = db.trees[0]!;
    expect(tree.entries.map((e) => e.path)).toEqual(['README.md', 'copy.md']);
    expect(tree.entries.every((e) => e.mode === '100644' && e.type === 'blob')).toBe(true);
    expect(tree.entries[0]!.sha).toBe(tree.entries[1]!.sha);
    expect(tree.commitIds).toEqual(['aaaa111', 'bbbb222']);

    const c1 = db.commits.find((c) => c.sha === 'aaaa111')!;
    const c2 = db.commits.find((c) => c.sha === 'bbbb222')!;
    expect(c1.treeSha).toBe(tree.sha);
    expect(c2.treeSha).toBe(tree.sha);
  });

  it('marks orphaned commits, exclusive trees, and exclusive blobs as dangling while preserving reflog status after git reset --hard', () => {
    let state = createInitialRepo('clean');
    state = okAll(state, [
      'touch secret.txt',
      'edit secret.txt "top secret payload"',
      'git add secret.txt',
      'git commit -m "Add secret"',
    ]);
    const lostCommit = byMessage(state, 'Add secret');
    const resetResult = executeGitCommand(state, 'git reset --hard HEAD~1');
    expect(resetResult.error).toBeUndefined();
    state = resetResult.state;

    const db = buildGitObjectDatabase(state);

    const danglingCommit = db.commits.find((c) => c.sha === lostCommit.id);
    expect(danglingCommit).toBeDefined();
    expect(danglingCommit!.isDangling).toBe(true);
    expect(danglingCommit!.inReflog).toBe(true);

    const secretBlob = db.blobs.find((b) => b.content === 'top secret payload');
    expect(secretBlob).toBeDefined();
    expect(secretBlob!.isDangling).toBe(true);

    const lostTree = db.trees.find((t) => t.sha === danglingCommit!.treeSha);
    expect(lostTree).toBeDefined();
    expect(lostTree!.isDangling).toBe(true);

    // Shared README/app blobs still referenced by reachable commits are NOT dangling
    const reachableBlob = db.blobs.find((b) => b.paths.includes('src/app.ts'));
    expect(reachableBlob).toBeDefined();
    expect(reachableBlob!.isDangling).toBe(false);

    expect(db.stats.danglingObjects).toBe(3);
  });

  it('does not mark unfetched remote-only commits as dangling', () => {
    const state = createInitialRepo('diverged-remote');
    const db = buildGitObjectDatabase(state);

    for (const remoteId of state.remoteOnlyCommitIds) {
      const commit = db.commits.find((c) => c.sha === remoteId);
      expect(commit).toBeDefined();
      expect(commit!.isDangling).toBe(false);
    }
    expect(db.stats.danglingObjects).toBe(0);
  });

  it('formats HEAD symbolically on a branch and literally when detached, and lists refs sorted', () => {
    let state = createInitialRepo('clean');
    const initialTip = head(state);
    state = ok(state, 'git tag -a v1.0 -m "Initial release"');

    const branchDb = buildGitObjectDatabase(state);
    expect(branchDb.refs.headRaw).toBe('ref: refs/heads/main');
    expect(branchDb.refs.headTarget).toBe('main');
    expect(branchDb.refs.heads).toEqual([{ name: 'main', sha: initialTip }]);
    expect(branchDb.refs.remotes).toEqual([{ name: 'origin/main', sha: initialTip }]);
    expect(branchDb.refs.tags).toEqual([{ name: 'v1.0', sha: initialTip, message: 'Initial release' }]);

    const detachedState = ok(state, 'git checkout HEAD~1');
    const detachedTip = head(detachedState);
    const detachedDb = buildGitObjectDatabase(detachedState);
    expect(detachedDb.refs.headRaw).toBe(detachedTip);
    expect(detachedDb.refs.headTarget).toBe(detachedTip);
  });

  it('counts shared blob reuse accurately in real clean preset history', () => {
    const state = createInitialRepo('clean');
    const db = buildGitObjectDatabase(state);

    // c1: README v1
    // c2: README v1 (reused!), src/app.ts v1
    // c3: README v2, src/app.ts v1 (reused!)
    expect(db.stats.totalCommits).toBe(3);
    expect(db.stats.totalTrees).toBe(3);
    expect(db.stats.totalBlobs).toBe(3);
    expect(db.stats.deduplicatedBlobRefs).toBe(2);

    const appBlob = db.blobs.find((b) => b.paths.includes('src/app.ts'))!;
    expect(appBlob.reuseCount).toBe(2);
    expect(appBlob.commitIds).toHaveLength(2);
  });
});
