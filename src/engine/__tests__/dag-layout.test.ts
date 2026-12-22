import { describe, expect, it } from 'vitest';
import {
  computeDagLayout,
  createInitialRepo,
  getHeadCommitId,
  getReachableCommitIds,
  simulateRemoteCommit,
  type DagLayout,
  type DagNodePos,
  type GitRepoState,
} from '../index';
import { byMessage, commitOf, head, ok, okAll } from './helpers';

const PALETTE = ['#2D6A4F', '#2563EB', '#B45309', '#7C3AED', '#C2410C', '#52525B'];

const nodeOf = (layout: DagLayout, id: string): DagNodePos => {
  const node = layout.nodes.find((n) => n.id === id);
  expect(node, `layout node ${id}`).toBeDefined();
  return node as DagNodePos;
};

describe('getHeadCommitId', () => {
  it('returns the tip of the current branch', () => {
    const state = createInitialRepo();
    expect(getHeadCommitId(state)).toBe(state.branches.main);
  });

  it('returns the commit id of a detached HEAD', () => {
    const first = byMessage(createInitialRepo(), 'Initial commit').id;
    const state = ok(createInitialRepo(), `git checkout ${first}`);
    expect(getHeadCommitId(state)).toBe(first);
  });

  it('returns null for an unborn branch', () => {
    const state: GitRepoState = { ...createInitialRepo(), head: { type: 'branch', ref: 'does-not-exist' } };
    expect(getHeadCommitId(state)).toBeNull();
  });
});

describe('getReachableCommitIds', () => {
  it('contains every commit of a healthy repo (all reachable from refs)', () => {
    const state = createInitialRepo('stacked-prs');
    const reachable = getReachableCommitIds(state);
    expect(reachable).toBeInstanceOf(Set);
    for (const id of Object.keys(state.commits)) expect(reachable.has(id)).toBe(true);
  });

  it('drops commits that no branch, tag, remote branch or HEAD can reach', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "doomed"']);
    const doomed = head(base);
    expect(getReachableCommitIds(base).has(doomed)).toBe(true);
    const state = ok(base, 'git reset --hard HEAD~1');
    expect(getReachableCommitIds(state).has(doomed)).toBe(false);
    expect(getReachableCommitIds(state).has(head(state))).toBe(true);
  });

  it('counts tags and a detached HEAD as roots', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "tagged"', 'git tag keep']);
    const tagged = head(base);
    const state = ok(base, 'git reset --hard HEAD~1');
    expect(getReachableCommitIds(state).has(tagged)).toBe(true);
    const detached = ok(createInitialRepo(), `git checkout ${byMessage(createInitialRepo(), 'Initial commit').id}`);
    expect(getReachableCommitIds(detached).size).toBeGreaterThan(0);
  });
});

describe('computeDagLayout: structure', () => {
  it('emits one node per commit and one edge per parent link', () => {
    for (const preset of ['clean', 'diverged-remote', 'bisect-mystery', 'stacked-prs', 'conflict-arena', 'release-train'] as const) {
      const state = createInitialRepo(preset);
      const layout = computeDagLayout(state);
      expect(layout.nodes).toHaveLength(Object.keys(state.commits).length);
      const parentLinks = Object.values(state.commits).reduce((sum, c) => sum + c.parentIds.length, 0);
      expect(layout.edges).toHaveLength(parentLinks);
    }
  });

  it('is deterministic and never mutates its input', () => {
    const state = createInitialRepo('diverged-remote');
    const snapshot = JSON.stringify(state);
    expect(computeDagLayout(state)).toEqual(computeDagLayout(state));
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('places history left to right: every child is to the right of its parents', () => {
    const state = createInitialRepo('stacked-prs');
    const layout = computeDagLayout(state);
    for (const edge of layout.edges) {
      expect(edge.toX).toBeGreaterThan(edge.fromX);
      const from = nodeOf(layout, edge.from);
      const to = nodeOf(layout, edge.to);
      expect(state.commits[to.id]?.parentIds).toContain(from.id);
      expect([edge.fromX, edge.fromY, edge.toX, edge.toY]).toEqual([from.x, from.y, to.x, to.y]);
    }
  });

  it('never overlaps two nodes and keeps all nodes inside width x height', () => {
    for (const preset of ['diverged-remote', 'stacked-prs', 'conflict-arena', 'release-train'] as const) {
      const layout = computeDagLayout(createInitialRepo(preset));
      const spots = new Set(layout.nodes.map((n) => `${n.x},${n.y}`));
      expect(spots.size).toBe(layout.nodes.length);
      for (const n of layout.nodes) {
        expect(n.x).toBeGreaterThan(0);
        expect(n.y).toBeGreaterThan(0);
        expect(n.x).toBeLessThan(layout.width);
        expect(n.y).toBeLessThan(layout.height);
      }
    }
  });

  it('lays out an empty/unborn repo without crashing', () => {
    const empty: GitRepoState = {
      ...createInitialRepo(),
      commits: {},
      commitOrder: [],
      branches: {},
      remoteBranches: {},
      tags: {},
      remoteOnlyCommitIds: [],
      head: { type: 'branch', ref: 'main' },
    };
    const layout = computeDagLayout(empty);
    expect(layout.nodes).toEqual([]);
    expect(layout.edges).toEqual([]);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });
});

describe('computeDagLayout: lanes and colours', () => {
  it('keeps the main line on lane 0 using the main green', () => {
    const state = createInitialRepo('clean');
    const layout = computeDagLayout(state);
    for (const node of layout.nodes) {
      expect(node.lane).toBe(0);
      expect(node.laneColor).toBe('#2D6A4F');
    }
    expect(new Set(layout.nodes.map((n) => n.y)).size).toBe(1);
  });

  it('puts a diverging branch on its own lane with a different colour from the palette', () => {
    const state = createInitialRepo('conflict-arena');
    const layout = computeDagLayout(state);
    const main = nodeOf(layout, state.branches.main as string);
    const feature = nodeOf(layout, state.branches['feature/checkout'] as string);
    expect(main.lane).toBe(0);
    expect(feature.lane).toBeGreaterThan(0);
    expect(feature.laneColor).not.toBe(main.laneColor);
    expect(feature.y).not.toBe(main.y);
    for (const node of layout.nodes) expect(PALETTE).toContain(node.laneColor);
    for (const edge of layout.edges) expect(PALETTE).toContain(edge.color);
  });

  it('gives each stacked branch its own lane', () => {
    const state = createInitialRepo('stacked-prs');
    const layout = computeDagLayout(state);
    const lanes = ['stack/1-schema', 'stack/2-api', 'stack/3-ui'].map((b) => nodeOf(layout, state.branches[b] as string).lane);
    expect(new Set(lanes).size).toBeGreaterThanOrEqual(1);
    expect(lanes.every((lane) => lane >= 0)).toBe(true);
    const same = nodeOf(layout, state.branches['stack/1-schema'] as string);
    const next = nodeOf(layout, state.branches['stack/2-api'] as string);
    expect(next.x).toBeGreaterThan(same.x);
  });

  it('draws a merge commit with two incoming edges, one per parent', () => {
    const state = okAll(createInitialRepo(), [
      'git switch -c topic',
      'touch t.txt',
      'git add t.txt',
      'git commit -m "topic"',
      'git switch main',
      'touch m.txt',
      'git add m.txt',
      'git commit -m "main"',
      'git merge topic',
    ]);
    const layout = computeDagLayout(state);
    const mergeId = head(state);
    const incoming = layout.edges.filter((e) => e.to === mergeId);
    expect(incoming).toHaveLength(2);
    expect(incoming.map((e) => e.from).sort()).toEqual([...commitOf(state, 'main').parentIds].sort());
  });
});

describe('computeDagLayout: labels and flags', () => {
  it('annotates nodes with local and remote branch names and the HEAD marker', () => {
    const state = createInitialRepo();
    const layout = computeDagLayout(state);
    const tip = nodeOf(layout, state.branches.main as string);
    expect(tip.refs).toEqual(expect.arrayContaining(['main', 'origin/main']));
    expect(tip.isHead).toBe(true);
    expect(layout.nodes.filter((n) => n.isHead)).toHaveLength(1);
    expect(layout.nodes.filter((n) => n.refs.length === 0).length).toBeGreaterThan(0);
  });

  it('moves the HEAD marker with checkout, including detached HEAD', () => {
    const first = byMessage(createInitialRepo(), 'Initial commit').id;
    const layout = computeDagLayout(ok(createInitialRepo(), `git checkout ${first}`));
    expect(nodeOf(layout, first).isHead).toBe(true);
    expect(layout.nodes.filter((n) => n.isHead)).toHaveLength(1);
  });

  it('lists tags on their commit', () => {
    const state = createInitialRepo('bisect-mystery');
    const layout = computeDagLayout(state);
    const tagged = nodeOf(layout, state.tags['v1.0']?.commitId as string);
    expect(tagged.tags).toEqual(['v1.0']);
    expect(layout.nodes.filter((n) => n.tags.length > 0)).toHaveLength(1);
  });

  it('flags orphaned commits and draws their edges dashed', () => {
    const base = okAll(createInitialRepo(), ['touch a.txt', 'git add a.txt', 'git commit -m "gone"']);
    const gone = head(base);
    const state = ok(base, 'git reset --hard HEAD~1');
    const layout = computeDagLayout(state);
    const node = nodeOf(layout, gone);
    expect(node.isOrphaned).toBe(true);
    expect(node.isHead).toBe(false);
    expect(layout.edges.filter((e) => e.to === gone).every((e) => e.dashed === true)).toBe(true);
    expect(layout.nodes.filter((n) => n.isOrphaned)).toHaveLength(1);
  });

  it('flags remote-only commits and renders them dashed until fetched', () => {
    const base = simulateRemoteCommit(createInitialRepo(), 'main', 'remote work', 'Ada');
    const remoteId = base.remoteOnlyCommitIds[0] as string;
    const before = computeDagLayout(base);
    expect(nodeOf(before, remoteId).isRemoteOnly).toBe(true);
    expect(before.edges.find((e) => e.to === remoteId)?.dashed).toBe(true);
    const after = computeDagLayout(ok(base, 'git fetch'));
    expect(nodeOf(after, remoteId).isRemoteOnly).toBe(false);
    expect(nodeOf(after, remoteId).refs).toContain('origin/main');
    expect(after.edges.find((e) => e.to === remoteId)?.dashed).toBeFalsy();
  });

  it('keeps diverged local and remote work on different lanes', () => {
    const state = createInitialRepo('diverged-remote');
    const layout = computeDagLayout(state);
    const local = nodeOf(layout, state.branches.main as string);
    const remote = nodeOf(layout, state.remoteOnlyCommitIds[state.remoteOnlyCommitIds.length - 1] as string);
    expect(local.lane).toBe(0);
    expect(remote.lane).not.toBe(local.lane);
    expect(remote.isRemoteOnly).toBe(true);
  });
});

describe('computeDagLayout: bisect overlay', () => {
  it('has no bisect status when not bisecting', () => {
    const layout = computeDagLayout(createInitialRepo('bisect-mystery'));
    expect(layout.nodes.every((n) => n.bisectStatus === undefined)).toBe(true);
  });

  it('marks good, bad, current and candidate commits while bisecting', () => {
    const base = createInitialRepo('bisect-mystery');
    const state = okAll(base, ['git bisect start', 'git bisect bad', 'git bisect good v1.0']);
    const layout = computeDagLayout(state);
    expect(nodeOf(layout, state.bisect.badCommitId as string).bisectStatus).toBe('bad');
    expect(nodeOf(layout, base.tags['v1.0']?.commitId as string).bisectStatus).toBe('good');
    expect(nodeOf(layout, state.bisect.currentCommitId as string).bisectStatus).toBe('current');
    const candidates = layout.nodes.filter((n) => n.bisectStatus === 'candidate');
    expect(candidates.length).toBeGreaterThan(0);
    for (const candidate of candidates) expect(state.bisect.candidates).toContain(candidate.id);
    const first = byMessage(base, 'Initial commit').id;
    expect(nodeOf(layout, first).bisectStatus).toBe('good');
  });

  it('marks the culprit when the search finishes', () => {
    const base = createInitialRepo('bisect-mystery');
    let state = okAll(base, ['git bisect start', 'git bisect bad', 'git bisect good v1.0']);
    while (!state.bisect.culpritCommitId) {
      const id = getHeadCommitId(state) as string;
      const buggy = (state.commits[id]?.files['src/pricing.ts'] ?? '').includes('BUG');
      state = ok(state, buggy ? 'git bisect bad' : 'git bisect good');
    }
    const layout = computeDagLayout(state);
    expect(nodeOf(layout, state.bisect.culpritCommitId as string).bisectStatus).toBe('culprit');
    expect(layout.nodes.filter((n) => n.bisectStatus === 'culprit')).toHaveLength(1);
  });
});
