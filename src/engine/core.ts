/**
 * Shared primitives used by every command handler. All functions here mutate the
 * *draft* state they are given; `executeGitCommand` always hands handlers a deep
 * clone, so callers' states are never touched.
 */
import { joinLines, lcsPairs, mergeText, splitLines } from './text';
import type {
  CommitNode,
  ConflictFile,
  GitRepoState,
  HeadState,
  VisualEvent,
  VisualEventType,
} from './types';

export const USER = 'You';
const BASE_TIMESTAMP = Date.UTC(2026, 0, 5, 9, 0, 0);
const HOUR = 3_600_000;

export class GitError extends Error {
  readonly eventType: VisualEventType;
  constructor(message: string, eventType: VisualEventType = 'error') {
    super(message);
    this.eventType = eventType;
  }
}

export function fail(message: string, eventType: VisualEventType = 'error'): never {
  throw new GitError(message, eventType);
}

export type HandlerResult = { output: string[]; event: VisualEvent };

export function done(
  output: string[],
  type: VisualEventType,
  summary: string,
  extra: { affectedCommitIds?: string[]; affectedRef?: string } = {},
): HandlerResult {
  const event: VisualEvent = { type, summary };
  if (extra.affectedCommitIds) event.affectedCommitIds = extra.affectedCommitIds;
  if (extra.affectedRef) event.affectedRef = extra.affectedRef;
  return { output, event };
}

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/* ------------------------------------------------------------------ hashing */

function cyrb53(input: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

export function hash7(input: string): string {
  return cyrb53(input).toString(16).padStart(14, '0').slice(-7);
}

export const shortId = (id: string): string => id.slice(0, 7);

export function createCommit(
  state: GitRepoState,
  input: {
    parentIds: string[];
    message: string;
    author?: string;
    files: Record<string, string>;
    isBuggy?: boolean;
  },
): CommitNode {
  const author = input.author ?? USER;
  const index = state.commitOrder.length;
  const seed = `${index}|${input.message}|${input.parentIds.join(',')}|${author}`;
  let salt = 0;
  let id = hash7(seed);
  while (state.commits[id]) {
    salt += 1;
    id = hash7(`${seed}|${salt}`);
  }
  const node: CommitNode = {
    id,
    parentIds: [...input.parentIds],
    message: input.message,
    author,
    timestamp: BASE_TIMESTAMP + index * HOUR,
    files: { ...input.files },
  };
  if (input.isBuggy) node.isBuggy = true;
  state.commits[id] = node;
  state.commitOrder.push(id);
  return node;
}

/* -------------------------------------------------------------------- graph */

export function headCommitId(state: GitRepoState): string | null {
  if (state.head.type === 'detached') return state.head.commitId;
  return state.branches[state.head.ref] ?? null;
}

export function currentBranchName(state: GitRepoState): string | null {
  return state.head.type === 'branch' ? state.head.ref : null;
}

export function requireHead(state: GitRepoState): string {
  return headCommitId(state) ?? fail('fatal: your current branch does not have any commits yet');
}

/** Commit plus every ancestor (all parents). */
export function ancestors(state: GitRepoState, id: string): Set<string> {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (seen.has(current)) continue;
    const node = state.commits[current];
    if (!node) continue;
    seen.add(current);
    for (const parent of node.parentIds) stack.push(parent);
  }
  return seen;
}

export function orderIndex(state: GitRepoState): Map<string, number> {
  return new Map(state.commitOrder.map((id, i) => [id, i]));
}

export function sortByOrder(state: GitRepoState, ids: Iterable<string>): string[] {
  const index = orderIndex(state);
  return [...ids].sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
}

export function mergeBase(state: GitRepoState, a: string, b: string): string | null {
  const left = ancestors(state, a);
  const common = [...ancestors(state, b)].filter((id) => left.has(id));
  if (common.length === 0) return null;
  const sorted = sortByOrder(state, common);
  return sorted[sorted.length - 1] ?? null;
}

/** Commits reachable from `tip` but not from `exclude`, oldest first. */
export function commitRange(state: GitRepoState, exclude: string, tip: string): string[] {
  const hidden = ancestors(state, exclude);
  return sortByOrder(
    state,
    [...ancestors(state, tip)].filter((id) => !hidden.has(id)),
  );
}

/** Remote-only commits that sit on top of the tracking ref of `remoteName`, oldest first. */
export function remoteChain(state: GitRepoState, remoteName: string): string[] {
  const tracking = state.remoteBranches[remoteName];
  if (!tracking || state.remoteOnlyCommitIds.length === 0) return [];
  const remoteOnly = new Set(state.remoteOnlyCommitIds);
  const known = new Set<string>([tracking]);
  const chain: string[] = [];
  for (const id of state.commitOrder) {
    if (!remoteOnly.has(id)) continue;
    const node = state.commits[id];
    if (node?.parentIds.some((p) => known.has(p))) {
      known.add(id);
      chain.push(id);
    }
  }
  return chain;
}

/** The real tip of a remote branch (may be ahead of the local tracking ref). */
export function remoteTip(state: GitRepoState, remoteName: string): string | undefined {
  const tracking = state.remoteBranches[remoteName];
  if (!tracking) return undefined;
  const chain = remoteChain(state, remoteName);
  return chain[chain.length - 1] ?? tracking;
}

/* ---------------------------------------------------------------- reference */

function resolveBase(state: GitRepoState, name: string): string | null {
  if (name === 'HEAD') return headCommitId(state);
  const reflogMatch = /^HEAD@\{(\d+)\}$/.exec(name);
  if (reflogMatch) return state.reflog[Number(reflogMatch[1])]?.commitId ?? null;
  const branch = state.branches[name];
  if (branch) return branch;
  const remote = state.remoteBranches[name];
  if (remote) return remote;
  const tag = state.tags[name];
  if (tag) return tag.commitId;
  if (state.commits[name]) return name;
  if (/^[0-9a-f]{4,}$/i.test(name)) {
    const matches = state.commitOrder.filter((id) => id.startsWith(name.toLowerCase()));
    if (matches.length === 1) return matches[0] as string;
  }
  return null;
}

/** Resolves names, ids (or unique prefixes), HEAD, HEAD@{N}, and `~N` / `^N` suffixes. */
export function tryResolveRef(state: GitRepoState, spec: string): string | null {
  if (!spec) return null;
  let base = spec;
  let suffix = '';
  const suffixMatch = /^([^~^]+)((?:[~^]\d*)+)$/.exec(spec);
  if (suffixMatch) {
    base = suffixMatch[1] as string;
    suffix = suffixMatch[2] as string;
  }
  let id = resolveBase(state, base);
  if (!id) return null;
  for (const op of suffix.matchAll(/([~^])(\d*)/g)) {
    const kind = op[1];
    const n = op[2] === '' ? 1 : Number(op[2]);
    if (kind === '~') {
      for (let i = 0; i < n; i += 1) {
        const parent: string | undefined = state.commits[id as string]?.parentIds[0];
        if (!parent) return null;
        id = parent;
      }
    } else if (n > 0) {
      const parent: string | undefined = state.commits[id as string]?.parentIds[n - 1];
      if (!parent) return null;
      id = parent;
    }
  }
  return state.commits[id] ? id : null;
}

export function resolveRef(state: GitRepoState, spec: string): string {
  return (
    tryResolveRef(state, spec) ??
    fail(`fatal: ambiguous argument '${spec}': unknown revision or path not in the working tree.`)
  );
}

export function describeRef(state: GitRepoState, id: string): string {
  const node = state.commits[id];
  return `${shortId(id)} ${node?.message.split('\n')[0] ?? ''}`.trim();
}

/* -------------------------------------------------------------- bookkeeping */

export function pushReflog(state: GitRepoState, action: string, message: string): void {
  const commitId = headCommitId(state);
  if (!commitId) return;
  state.reflog.unshift({ index: 0, commitId, action, message });
  if (state.reflog.length > 300) state.reflog.length = 300;
  state.reflog.forEach((entry, i) => {
    entry.index = i;
  });
}

export function setHeadCommit(state: GitRepoState, commitId: string): void {
  if (state.head.type === 'branch') state.branches[state.head.ref] = commitId;
  else state.head = { type: 'detached', commitId };
}

export function headLabel(state: GitRepoState): string {
  return state.head.type === 'branch' ? state.head.ref : `detached HEAD`;
}

export function headFiles(state: GitRepoState): Record<string, string> {
  const id = headCommitId(state);
  return (id ? state.commits[id]?.files : undefined) ?? {};
}

/** Tracked content as the index sees it: HEAD overlaid with staged changes. */
export function indexFiles(state: GitRepoState): Record<string, string> {
  return { ...headFiles(state), ...state.stagingArea };
}

export function recomputeStatuses(state: GitRepoState): void {
  const head = headFiles(state);
  for (const [path, file] of Object.entries(state.workingTree)) {
    const staged = state.stagingArea[path];
    if (state.conflicts[path]) file.status = 'conflicted';
    else if (staged !== undefined) file.status = file.content === staged ? 'staged' : 'modified';
    else if (head[path] === undefined) file.status = 'untracked';
    else file.status = file.content === head[path] ? 'clean' : 'modified';
  }
}

export function reachableRoots(state: GitRepoState): string[] {
  const roots = [
    ...Object.values(state.branches),
    ...Object.values(state.remoteBranches),
    ...Object.values(state.tags).map((t) => t.commitId),
    ...state.remoteOnlyCommitIds,
  ];
  const head = headCommitId(state);
  if (head) roots.push(head);
  return roots;
}

export function reachableSet(state: GitRepoState): Set<string> {
  const reachable = new Set<string>();
  for (const root of reachableRoots(state)) {
    for (const id of ancestors(state, root)) reachable.add(id);
  }
  return reachable;
}

/** Normalises derived data after every command (orphans, worktrees, statuses, reflog indices). */
export function finalize(state: GitRepoState): void {
  const reachable = reachableSet(state);
  for (const node of Object.values(state.commits)) {
    const shouldBeOrphan = !reachable.has(node.id);
    if (shouldBeOrphan && !node.orphaned) node.orphaned = true;
    if (!shouldBeOrphan && node.orphaned) delete node.orphaned;
  }
  const head = headCommitId(state);
  for (const wt of state.worktrees) {
    if (wt.isMain) {
      wt.branch = state.head.type === 'branch' ? state.head.ref : '(detached HEAD)';
      wt.headCommitId = head ?? '';
    } else {
      wt.headCommitId = state.branches[wt.branch] ?? wt.headCommitId;
    }
  }
  state.reflog.forEach((entry, i) => {
    entry.index = i;
  });
  state.stash.forEach((entry, i) => {
    entry.id = `stash@{${i}}`;
  });
  recomputeStatuses(state);
}

export function hasTrackedChanges(state: GitRepoState): boolean {
  if (Object.keys(state.stagingArea).length > 0 || Object.keys(state.conflicts).length > 0) return true;
  const head = headFiles(state);
  return Object.entries(state.workingTree).some(([path, file]) => head[path] !== undefined && file.content !== head[path]);
}

export function requireCleanTree(state: GitRepoState, verb: string): void {
  if (Object.keys(state.conflicts).length > 0) {
    fail(`error: ${verb[0]?.toUpperCase()}${verb.slice(1)} is not possible because you have unmerged files.`);
  }
  if (hasTrackedChanges(state)) {
    if (verb === 'rebase') {
      fail(
        Object.keys(state.stagingArea).length > 0
          ? 'error: cannot rebase: Your index contains uncommitted changes.'
          : 'error: cannot rebase: You have unstaged changes.',
      );
    }
    fail(
      `error: Your local changes would be overwritten by ${verb}.\nPlease commit your changes or stash them before you ${verb}.`,
    );
  }
}

/** Replaces the working tree by `targetId`'s snapshot, carrying uncommitted work that does not collide. */
export function checkoutTree(state: GitRepoState, targetId: string): void {
  if (Object.keys(state.conflicts).length > 0) {
    fail('error: you need to resolve your current index first');
  }
  const oldFiles = headFiles(state);
  const target = state.commits[targetId]?.files ?? {};
  const carried: Record<string, string> = {};
  const colliding: string[] = [];
  for (const [path, file] of Object.entries(state.workingTree)) {
    const staged = state.stagingArea[path];
    const base = oldFiles[path];
    if (staged === undefined && base !== undefined && file.content === base) continue;
    if (staged === undefined && base === undefined) {
      if (target[path] !== undefined && target[path] !== file.content) colliding.push(path);
    } else if (target[path] !== base) {
      colliding.push(path);
    }
    carried[path] = file.content;
  }
  if (colliding.length > 0) {
    fail(
      `error: Your local changes to the following files would be overwritten by checkout:\n\t${colliding.join('\n\t')}\nPlease commit your changes or stash them before you switch branches.`,
    );
  }
  const next: GitRepoState['workingTree'] = {};
  for (const [path, content] of Object.entries(target)) next[path] = { content, status: 'clean' };
  for (const [path, content] of Object.entries(carried)) next[path] = { content, status: 'clean' };
  state.workingTree = next;
  for (const [path, content] of Object.entries(state.stagingArea)) {
    if (target[path] === content && carried[path] === content) delete state.stagingArea[path];
  }
}

/** Resets index and working tree to `targetId`, keeping files git has never tracked. */
export function hardResetTree(state: GitRepoState, targetId: string): void {
  const target = state.commits[targetId]?.files ?? {};
  const tracked = indexFiles(state);
  const next: GitRepoState['workingTree'] = {};
  for (const [path, content] of Object.entries(target)) next[path] = { content, status: 'clean' };
  for (const [path, file] of Object.entries(state.workingTree)) {
    const untracked = tracked[path] === undefined && !state.conflicts[path];
    if (untracked && target[path] === undefined) next[path] = { content: file.content, status: 'untracked' };
  }
  state.workingTree = next;
  state.stagingArea = {};
  state.conflicts = {};
  delete state.mergeInProgress;
}

/* ------------------------------------------------------------ merge engine */

export type FileMap = Record<string, string>;

export type MergeOutcome = {
  /** Merged tree for every non-conflicting path (deleted paths are absent). */
  merged: FileMap;
  conflicts: ConflictFile[];
};

export function mergeFiles(
  base: FileMap,
  ours: FileMap,
  theirs: FileMap,
  labels: { ours: string; theirs: string },
): MergeOutcome {
  const merged: FileMap = {};
  const conflicts: ConflictFile[] = [];
  const paths = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
  for (const path of [...paths].sort()) {
    const b = base[path];
    const o = ours[path];
    const t = theirs[path];
    let result: string | undefined;
    let conflicted = false;
    if (o === t) result = o;
    else if (o === b) result = t;
    else if (t === b) result = o;
    else if (o !== undefined && t !== undefined) {
      const text = mergeText(b ?? '', o, t);
      if (text === null) conflicted = true;
      else result = text;
    } else conflicted = true;
    if (conflicted) {
      const conflict: ConflictFile = {
        path,
        oursLabel: labels.ours,
        theirsLabel: labels.theirs,
        oursContent: o ?? '',
        theirsContent: t ?? '',
      };
      if (b !== undefined) conflict.baseContent = b;
      conflicts.push(conflict);
    } else if (result !== undefined) {
      merged[path] = result;
    }
  }
  return { merged, conflicts };
}

export function conflictMarkers(conflict: ConflictFile): string {
  const nl = (text: string) => (text === '' || text.endsWith('\n') ? text : `${text}\n`);
  return `<<<<<<< HEAD\n${nl(conflict.oursContent)}=======\n${nl(conflict.theirsContent)}>>>>>>> ${conflict.theirsLabel}\n`;
}

export function joinBoth(ours: string, theirs: string): string {
  const lines = [...splitLines(ours), ...splitLines(theirs)];
  return joinLines(lines, true);
}

/** Writes a partially merged result into index + working tree and records the conflicts. */
export function enterConflictState(
  state: GitRepoState,
  outcome: MergeOutcome,
  mergeInProgress?: { sourceBranch: string; sourceCommitId: string },
): void {
  const head = headFiles(state);
  for (const [path, content] of Object.entries(outcome.merged)) {
    if (head[path] === content && state.stagingArea[path] === undefined) continue;
    if (head[path] !== content) state.stagingArea[path] = content;
    state.workingTree[path] = { content, status: 'staged' };
  }
  for (const conflict of outcome.conflicts) {
    state.conflicts[conflict.path] = conflict;
    state.workingTree[conflict.path] = { content: conflictMarkers(conflict), status: 'conflicted' };
  }
  if (mergeInProgress) state.mergeInProgress = mergeInProgress;
}

export function sameFiles(a: FileMap, b: FileMap): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if (a[key] !== b[key]) return false;
  return true;
}

export function changedPaths(before: FileMap, after: FileMap): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => before[key] !== after[key]).sort();
}

export function lineAlign(a: string[], b: string[]): Array<[number, number]> {
  return lcsPairs(a, b);
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 16).replace('T', ' ');
}

export type { HeadState };
