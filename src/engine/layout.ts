/** Deterministic DAG layout and graph query helpers for SVG rendering. */
import { ancestors, headCommitId, reachableSet } from './core';
import type { DagEdge, DagLayout, DagNodePos, GitRepoState } from './types';

export const LANE_COLORS = ['#2D6A4F', '#2563EB', '#B45309', '#7C3AED', '#C2410C', '#52525B'] as const;

const PAD_X = 64;
const PAD_Y = 56;
const STEP_X = 112;
const STEP_Y = 72;

export function getHeadCommitId(state: GitRepoState): string | null {
  return headCommitId(state);
}

/** Commits reachable from any local branch, remote branch, tag or HEAD. */
export function getReachableCommitIds(state: GitRepoState): Set<string> {
  const reachable = new Set<string>();
  const roots = [
    ...Object.values(state.branches),
    ...Object.values(state.remoteBranches),
    ...Object.values(state.tags).map((t) => t.commitId),
  ];
  const head = headCommitId(state);
  if (head) roots.push(head);
  for (const root of roots) {
    for (const id of ancestors(state, root)) reachable.add(id);
  }
  return reachable;
}

function bisectStatusMap(state: GitRepoState): Map<string, DagNodePos['bisectStatus']> {
  const map = new Map<string, DagNodePos['bisectStatus']>();
  if (!state.bisect.active) return map;
  const goodSet = new Set<string>();
  for (const good of state.bisect.goodCommitIds) {
    for (const id of ancestors(state, good)) goodSet.add(id);
  }
  for (const id of state.bisect.candidates) map.set(id, 'candidate');
  for (const id of goodSet) map.set(id, 'good');
  if (state.bisect.badCommitId) map.set(state.bisect.badCommitId, 'bad');
  if (state.bisect.currentCommitId) map.set(state.bisect.currentCommitId, 'current');
  if (state.bisect.culpritCommitId) map.set(state.bisect.culpritCommitId, 'culprit');
  return map;
}

export function computeDagLayout(state: GitRepoState): DagLayout {
  const ids = state.commitOrder.filter((id) => state.commits[id] !== undefined);
  if (ids.length === 0) {
    return { nodes: [], edges: [], width: PAD_X * 2, height: PAD_Y * 2 };
  }

  const headId = headCommitId(state);
  const remoteOnly = new Set(state.remoteOnlyCommitIds);
  const reachable = reachableSet(state);
  const bisectStatus = bisectStatusMap(state);

  // Depth (column) grows left-to-right: every child sits strictly right of all parents.
  const orderIdx = new Map(ids.map((id, i) => [id, i]));
  const depth = new Map<string, number>();
  const getDepth = (id: string): number => {
    const cached = depth.get(id);
    if (cached !== undefined) return cached;
    const node = state.commits[id];
    if (!node || node.parentIds.length === 0) {
      depth.set(id, 0);
      return 0;
    }
    let maxParent = -1;
    for (const pid of node.parentIds) {
      if (state.commits[pid]) maxParent = Math.max(maxParent, getDepth(pid));
    }
    const d = maxParent + 1;
    depth.set(id, d);
    return d;
  };
  for (const id of ids) getDepth(id);

  // Lane assignment: lane 0 is reserved for `main` (first-parent chain).
  const laneById = new Map<string, number>();
  const mainTip = state.branches.main ?? state.remoteBranches['origin/main'];
  if (mainTip) {
    let cursor: string | undefined = mainTip;
    const visited = new Set<string>();
    while (cursor && state.commits[cursor] && !visited.has(cursor)) {
      visited.add(cursor);
      laneById.set(cursor, 0);
      cursor = state.commits[cursor]?.parentIds[0];
    }
  }

  // Assign remaining commits deterministically by branch/remote-only/orphan groups,
  // reusing a lane only when no commit overlaps at the same column.
  const occupied = new Map<string, string>(); // `${lane},${col}` -> id
  for (const [id, lane] of laneById) {
    occupied.set(`${lane},${depth.get(id) ?? 0}`, id);
  }

  let nextLane = 1;
  const assignChain = (tip: string, preferredLane?: number): void => {
    const chain: string[] = [];
    let cursor: string | undefined = tip;
    const seen = new Set<string>();
    while (cursor && state.commits[cursor] && !laneById.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      chain.push(cursor);
      cursor = state.commits[cursor]?.parentIds[0];
    }
    if (chain.length === 0) return;

    let chosen = preferredLane;
    if (chosen === undefined) {
      for (let lane = 1; lane < nextLane; lane += 1) {
        if (chain.every((id) => !occupied.has(`${lane},${depth.get(id) ?? 0}`))) {
          chosen = lane;
          break;
        }
      }
      if (chosen === undefined) {
        chosen = nextLane;
        nextLane += 1;
      }
    }
    for (const id of chain) {
      let lane = chosen;
      while (occupied.has(`${lane},${depth.get(id) ?? 0}`)) lane += 1;
      laneById.set(id, lane);
      occupied.set(`${lane},${depth.get(id) ?? 0}`, id);
      if (lane >= nextLane) nextLane = lane + 1;
    }
  };

  // Remote-only commits first get their own lane so they visually diverge from local main.
  const remoteTips = [...state.remoteOnlyCommitIds].reverse();
  if (remoteTips.length > 0) {
    const laneForRemote = nextLane;
    nextLane += 1;
    for (const tip of remoteTips) assignChain(tip, laneForRemote);
  }

  // Named local branches (sorted for determinism), then remote branches, then remaining commits.
  for (const name of Object.keys(state.branches).sort()) {
    if (name === 'main') continue;
    const tip = state.branches[name];
    if (tip) assignChain(tip);
  }
  for (const name of Object.keys(state.remoteBranches).sort()) {
    const tip = state.remoteBranches[name];
    if (tip) assignChain(tip);
  }
  for (const name of Object.keys(state.tags).sort()) {
    const tip = state.tags[name]?.commitId;
    if (tip) assignChain(tip);
  }
  // Remaining commits (orphans or unreferenced), newest first so orphan chains stay together.
  const remaining = [...ids].sort((a, b) => (orderIdx.get(b) ?? 0) - (orderIdx.get(a) ?? 0));
  for (const id of remaining) {
    if (!laneById.has(id)) assignChain(id);
  }

  // Prevent column collisions if any occurred and ensure deterministic grid coordinates.
  const takenCoords = new Set<string>();
  const colById = new Map<string, number>();
  for (const id of ids) {
    const lane = laneById.get(id) ?? 0;
    let col = depth.get(id) ?? 0;
    while (takenCoords.has(`${lane},${col}`)) col += 1;
    takenCoords.add(`${lane},${col}`);
    colById.set(id, col);
  }

  // Build ref and tag labels per commit.
  const refsById = new Map<string, string[]>();
  for (const [name, id] of Object.entries(state.branches).sort()) {
    refsById.set(id, [...(refsById.get(id) ?? []), name]);
  }
  for (const [name, id] of Object.entries(state.remoteBranches).sort()) {
    refsById.set(id, [...(refsById.get(id) ?? []), name]);
  }
  const tagsById = new Map<string, string[]>();
  for (const [name, tag] of Object.entries(state.tags).sort()) {
    tagsById.set(tag.commitId, [...(tagsById.get(tag.commitId) ?? []), name]);
  }

  let maxCol = 0;
  let maxLane = 0;
  const nodes: DagNodePos[] = [];
  const nodeById = new Map<string, DagNodePos>();

  for (const id of ids) {
    const commit = state.commits[id];
    if (!commit) continue;
    const lane = laneById.get(id) ?? 0;
    const col = colById.get(id) ?? 0;
    maxCol = Math.max(maxCol, col);
    maxLane = Math.max(maxLane, lane);
    const x = PAD_X + col * STEP_X;
    const y = PAD_Y + lane * STEP_Y;
    const isRemoteOnly = remoteOnly.has(id);
    const isOrphaned = Boolean(commit.orphaned) || !reachable.has(id);
    const laneColor = LANE_COLORS[lane % LANE_COLORS.length] as string;
    const pos: DagNodePos = {
      id,
      x,
      y,
      lane,
      laneColor,
      commit,
      refs: refsById.get(id) ?? [],
      tags: tagsById.get(id) ?? [],
      isHead: headId === id,
      isOrphaned,
      isRemoteOnly,
    };
    const bStatus = bisectStatus.get(id);
    if (bStatus) pos.bisectStatus = bStatus;
    nodes.push(pos);
    nodeById.set(id, pos);
  }

  const edges: DagEdge[] = [];
  for (const node of nodes) {
    for (const parentId of node.commit.parentIds) {
      const parent = nodeById.get(parentId);
      if (!parent) continue;
      const dashed = node.isOrphaned || node.isRemoteOnly;
      const edge: DagEdge = {
        from: parent.id,
        to: node.id,
        fromX: parent.x,
        fromY: parent.y,
        toX: node.x,
        toY: node.y,
        color: node.laneColor,
      };
      if (dashed) edge.dashed = true;
      edges.push(edge);
    }
  }

  return {
    nodes,
    edges,
    width: PAD_X * 2 + maxCol * STEP_X,
    height: PAD_Y * 2 + maxLane * STEP_Y,
  };
}
