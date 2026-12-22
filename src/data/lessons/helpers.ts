import type { GitRepoState } from '../../engine';

export function ancestorIds(state: GitRepoState, startId: string | undefined): Set<string> {
  const seen = new Set<string>();
  if (!startId) return seen;
  const stack = [startId];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (seen.has(current)) continue;
    const node = state.commits[current];
    if (!node) continue;
    seen.add(current);
    for (const parentId of node.parentIds) stack.push(parentId);
  }
  return seen;
}

export function isAncestor(
  state: GitRepoState,
  candidateAncestorId: string | undefined,
  descendantId: string | undefined,
): boolean {
  if (!candidateAncestorId || !descendantId) return false;
  return ancestorIds(state, descendantId).has(candidateAncestorId);
}

export function commitsOnRef(state: GitRepoState, refTipId: string | undefined): string[] {
  const seen = ancestorIds(state, refTipId);
  return state.commitOrder.filter((id) => seen.has(id));
}

export function commitsBetween(
  state: GitRepoState,
  baseId: string | undefined,
  tipId: string | undefined,
): string[] {
  if (!baseId || !tipId) return [];
  const excluded = ancestorIds(state, baseId);
  const included = ancestorIds(state, tipId);
  return state.commitOrder.filter((id) => included.has(id) && !excluded.has(id));
}

export function hasDirtyFiles(state: GitRepoState): boolean {
  if (Object.keys(state.stagingArea).length > 0) return true;
  if (Object.keys(state.conflicts).length > 0) return true;
  return Object.values(state.workingTree).some((file) => file.status !== 'clean');
}

export function commitMessageMatches(
  state: GitRepoState,
  refTipId: string | undefined,
  predicate: (message: string) => boolean,
): boolean {
  return commitsOnRef(state, refTipId).some((id) => {
    const message = state.commits[id]?.message ?? '';
    return predicate(message);
  });
}

export function branchTipFiles(
  state: GitRepoState,
  branchName: string,
): Record<string, string> {
  const tipId = state.branches[branchName];
  return (tipId ? state.commits[tipId]?.files : undefined) ?? {};
}
