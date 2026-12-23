/**
 * Pure deterministic content-addressed Git object database builder for X-Ray Mode.
 * Computes SHA-1-style 7-char and 12-char hex object IDs directly from object
 * contents so identical blobs and trees always deduplicate to the same hash.
 * Zero randomness, zero wall-clock time.
 */
import { getReachableCommitIds } from './layout';
import type { GitRepoState } from './types';

export type BlobObject = {
  sha: string;
  fullSha: string;
  sizeBytes: number;
  content: string;
  paths: string[];
  commitIds: string[];
  reuseCount: number;
  isDangling: boolean;
};

export type TreeEntry = {
  mode: '100644';
  type: 'blob';
  sha: string;
  path: string;
};

export type TreeObject = {
  sha: string;
  fullSha: string;
  entries: TreeEntry[];
  commitIds: string[];
  isDangling: boolean;
};

export type CommitObject = {
  sha: string;
  fullSha: string;
  treeSha: string;
  parentIds: string[];
  author: string;
  message: string;
  isDangling: boolean;
  inReflog: boolean;
};

export type RefPointers = {
  headRaw: string;
  headTarget: string;
  heads: Array<{ name: string; sha: string }>;
  remotes: Array<{ name: string; sha: string }>;
  tags: Array<{ name: string; sha: string; message?: string }>;
};

export type GitObjectStats = {
  totalBlobs: number;
  totalTrees: number;
  totalCommits: number;
  deduplicatedBlobRefs: number;
  danglingObjects: number;
};

export type GitObjectDatabase = {
  blobs: BlobObject[];
  trees: TreeObject[];
  commits: CommitObject[];
  refs: RefPointers;
  stats: GitObjectStats;
};

const utf8Encoder = new TextEncoder();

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

/** Pure deterministic 12-char lowercase hex hash (first 7 chars form the short SHA). */
function hashObject12(payload: string): string {
  const high = cyrb53(payload, 0).toString(16).padStart(14, '0');
  const low = cyrb53(payload, 0x9e3779b9).toString(16).padStart(14, '0');
  return `${high.slice(-6)}${low.slice(-6)}`;
}

function makeCommitFullSha(commitId: string, payload: string): string {
  const base = commitId.toLowerCase();
  if (base.length >= 12) return base.slice(0, 12);
  const suffix = hashObject12(payload).slice(0, 12 - base.length);
  return `${base}${suffix}`;
}

function collectReachableWithRemote(state: GitRepoState): Set<string> {
  const reachable = getReachableCommitIds(state);
  const stack = [...state.remoteOnlyCommitIds];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (reachable.has(current)) continue;
    const node = state.commits[current];
    if (!node) continue;
    reachable.add(current);
    for (const parentId of node.parentIds) {
      stack.push(parentId);
    }
  }
  return reachable;
}

type BlobAccumulator = {
  sha: string;
  fullSha: string;
  sizeBytes: number;
  content: string;
  paths: Set<string>;
  commitIds: Set<string>;
  reuseCount: number;
};

type TreeAccumulator = {
  sha: string;
  fullSha: string;
  entries: TreeEntry[];
  commitIds: Set<string>;
};

export function buildGitObjectDatabase(state: GitRepoState): GitObjectDatabase {
  const reachable = collectReachableWithRemote(state);
  const reflogCommitIds = new Set(state.reflog.map((entry) => entry.commitId));

  const blobMap = new Map<string, BlobAccumulator>();
  const treeMap = new Map<string, TreeAccumulator>();
  const danglingCommitIds = new Set<string>();
  const rawCommits: CommitObject[] = [];

  for (const commitId of state.commitOrder) {
    const commit = state.commits[commitId];
    if (!commit) continue;

    const sortedPaths = Object.keys(commit.files).sort();
    const entries: TreeEntry[] = [];

    for (const path of sortedPaths) {
      const content = commit.files[path] ?? '';
      const sizeBytes = utf8Encoder.encode(content).byteLength;
      const fullSha = hashObject12(`blob ${sizeBytes}\0${content}`);
      const sha = fullSha.slice(0, 7);

      let blob = blobMap.get(fullSha);
      if (!blob) {
        blob = {
          sha,
          fullSha,
          sizeBytes,
          content,
          paths: new Set<string>(),
          commitIds: new Set<string>(),
          reuseCount: 0,
        };
        blobMap.set(fullSha, blob);
      }
      blob.paths.add(path);
      blob.commitIds.add(commitId);
      blob.reuseCount += 1;

      entries.push({ mode: '100644', type: 'blob', sha, path });
    }

    const treePayload = `tree\0${entries.map((entry) => `${entry.mode} ${entry.type} ${entry.sha}\t${entry.path}`).join('\n')}`;
    const treeFullSha = hashObject12(treePayload);
    const treeSha = treeFullSha.slice(0, 7);

    let tree = treeMap.get(treeFullSha);
    if (!tree) {
      tree = {
        sha: treeSha,
        fullSha: treeFullSha,
        entries,
        commitIds: new Set<string>(),
      };
      treeMap.set(treeFullSha, tree);
    }
    tree.commitIds.add(commitId);

    const isDangling = Boolean(commit.orphaned) || !reachable.has(commitId);
    if (isDangling) danglingCommitIds.add(commitId);

    const commitPayload = `commit\0tree ${treeFullSha}\nparents ${commit.parentIds.join(',')}\nauthor ${commit.author}\n\n${commit.message}`;
    rawCommits.push({
      sha: commit.id,
      fullSha: makeCommitFullSha(commit.id, commitPayload),
      treeSha,
      parentIds: [...commit.parentIds],
      author: commit.author,
      message: commit.message,
      isDangling,
      inReflog: reflogCommitIds.has(commitId),
    });
  }

  const blobs: BlobObject[] = [...blobMap.values()]
    .map((blob) => {
      const commitIds = [...blob.commitIds];
      return {
        sha: blob.sha,
        fullSha: blob.fullSha,
        sizeBytes: blob.sizeBytes,
        content: blob.content,
        paths: [...blob.paths].sort(),
        commitIds,
        reuseCount: blob.reuseCount,
        isDangling: commitIds.length > 0 && commitIds.every((id) => danglingCommitIds.has(id)),
      };
    })
    .sort((a, b) => a.sha.localeCompare(b.sha));

  const trees: TreeObject[] = [...treeMap.values()]
    .map((tree) => {
      const commitIds = [...tree.commitIds];
      return {
        sha: tree.sha,
        fullSha: tree.fullSha,
        entries: tree.entries,
        commitIds,
        isDangling: commitIds.length > 0 && commitIds.every((id) => danglingCommitIds.has(id)),
      };
    })
    .sort((a, b) => a.sha.localeCompare(b.sha));

  const commits = rawCommits.reverse();

  const headRaw = state.head.type === 'branch' ? `ref: refs/heads/${state.head.ref}` : state.head.commitId;
  const headTarget = state.head.type === 'branch' ? state.head.ref : state.head.commitId;

  const heads = Object.entries(state.branches)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, sha]) => ({ name, sha }));

  const remotes = Object.entries(state.remoteBranches)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, sha]) => ({ name, sha }));

  const tags = Object.entries(state.tags)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, tag]) => {
      const entry: { name: string; sha: string; message?: string } = { name, sha: tag.commitId };
      if (tag.message !== undefined) entry.message = tag.message;
      return entry;
    });

  const deduplicatedBlobRefs = blobs.reduce((sum, blob) => sum + Math.max(0, blob.reuseCount - 1), 0);
  const danglingObjects =
    commits.filter((c) => c.isDangling).length +
    trees.filter((t) => t.isDangling).length +
    blobs.filter((b) => b.isDangling).length;

  return {
    blobs,
    trees,
    commits,
    refs: {
      headRaw,
      headTarget,
      heads,
      remotes,
      tags,
    },
    stats: {
      totalBlobs: blobs.length,
      totalTrees: trees.length,
      totalCommits: commits.length,
      deduplicatedBlobRefs,
      danglingObjects,
    },
  };
}
