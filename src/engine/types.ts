/**
 * Shared engine contract. Every type here is plain JSON-serialisable data so a
 * GitRepoState can be stored, diffed and replayed freely by the UI.
 *
 * Conventions worth knowing:
 *  - `remoteBranches` keys are FULL names, e.g. `origin/main`.
 *  - `reflog` is newest first: `reflog[0].commitId` is the current HEAD and
 *    `HEAD@{N}` resolves to `reflog[N].commitId`.
 *  - `stagingArea` only holds staged *changes* relative to HEAD (path -> content).
 *  - Commits are never deleted; unreachable ones get `orphaned: true`.
 *  - Remote-only commits live in `commits` and in `remoteOnlyCommitIds` until fetched.
 */

export type FileStatus = 'clean' | 'modified' | 'untracked' | 'staged' | 'conflicted';

export type ConflictFile = {
  path: string;
  oursLabel: string;
  theirsLabel: string;
  oursContent: string;
  theirsContent: string;
  baseContent?: string;
};

export type CommitNode = {
  id: string;
  parentIds: string[];
  message: string;
  author: string;
  timestamp: number;
  files: Record<string, string>;
  orphaned?: boolean;
  isBuggy?: boolean;
};

export type HeadState = { type: 'branch'; ref: string } | { type: 'detached'; commitId: string };

export type ReflogEntry = { index: number; commitId: string; action: string; message: string };

export type BisectState = {
  active: boolean;
  badCommitId?: string;
  goodCommitIds: string[];
  currentCommitId?: string;
  candidates: string[];
  culpritCommitId?: string;
};

export type WorktreeEntry = { path: string; branch: string; headCommitId: string; isMain?: boolean };

export type StashEntry = { id: string; message: string; branch: string; files: Record<string, string> };

export type GitRepoState = {
  commits: Record<string, CommitNode>;
  commitOrder: string[];
  remoteOnlyCommitIds: string[];
  branches: Record<string, string>;
  remoteBranches: Record<string, string>;
  tags: Record<string, { commitId: string; message?: string }>;
  head: HeadState;
  workingTree: Record<string, { content: string; status: FileStatus }>;
  stagingArea: Record<string, string>;
  conflicts: Record<string, ConflictFile>;
  stash: StashEntry[];
  reflog: ReflogEntry[];
  bisect: BisectState;
  worktrees: WorktreeEntry[];
  mergeInProgress?: { sourceBranch: string; sourceCommitId: string };
  commandHistory: string[];
};

export type VisualEventType =
  | 'commit'
  | 'branch'
  | 'checkout'
  | 'merge'
  | 'rebase'
  | 'reset'
  | 'revert'
  | 'cherry-pick'
  | 'stash'
  | 'fetch'
  | 'push'
  | 'conflict'
  | 'bisect'
  | 'worktree'
  | 'tag'
  | 'stage'
  | 'info'
  | 'error';

export type VisualEvent = {
  type: VisualEventType;
  summary: string;
  affectedCommitIds?: string[];
  affectedRef?: string;
};

export type CommandResult = {
  state: GitRepoState;
  output: string[];
  error?: string;
  event: VisualEvent;
};

export type DagNodePos = {
  id: string;
  x: number;
  y: number;
  lane: number;
  laneColor: string;
  commit: CommitNode;
  refs: string[];
  tags: string[];
  isHead: boolean;
  isOrphaned: boolean;
  isRemoteOnly: boolean;
  bisectStatus?: 'good' | 'bad' | 'candidate' | 'current' | 'culprit';
};

export type DagEdge = {
  from: string;
  to: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  dashed?: boolean;
};

/** Edges run from parent (`from`, older, left) to child (`to`, newer, right). */
export type DagLayout = {
  nodes: DagNodePos[];
  edges: DagEdge[];
  width: number;
  height: number;
};

export type InteractiveRebaseAction = 'pick' | 'reword' | 'squash' | 'fixup' | 'drop';

export type InteractiveRebaseStep = {
  commitId: string;
  action: InteractiveRebaseAction;
  newMessage?: string;
};

export type PresetName =
  | 'clean'
  | 'diverged-remote'
  | 'bisect-mystery'
  | 'stacked-prs'
  | 'conflict-arena'
  | 'release-train';
