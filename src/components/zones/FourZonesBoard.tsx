import { useMemo } from 'react';
import { ArrowRight, Cloud, FolderOpen, GitBranch, PackageCheck } from 'lucide-react';
import { getHeadCommitId } from '../../engine';
import type { FileStatus, GitRepoState } from '../../engine';
import { Badge, Card, cx } from '../ui/Primitives';
import type { Tone } from '../ui/Primitives';

export type FourZonesBoardProps = {
  state: GitRepoState;
  compact?: boolean;
  className?: string;
};

const STATUS_TONE: Record<FileStatus, Tone> = {
  clean: 'neutral',
  untracked: 'plum',
  modified: 'ochre',
  staged: 'main',
  conflicted: 'danger',
};

function collectAncestors(state: GitRepoState, startId: string | undefined): Set<string> {
  const visited = new Set<string>();
  if (!startId) return visited;
  const stack = [startId];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (visited.has(id)) continue;
    const node = state.commits[id];
    if (!node) continue;
    visited.add(id);
    for (const pid of node.parentIds) {
      if (!visited.has(pid)) stack.push(pid);
    }
  }
  return visited;
}

function getBranchComparison(state: GitRepoState) {
  const branchName = state.head.type === 'branch' ? state.head.ref : 'main';
  const localTip = state.head.type === 'branch' ? state.branches[branchName] : getHeadCommitId(state) ?? undefined;
  const remoteKey = `origin/${branchName}` in state.remoteBranches ? `origin/${branchName}` : 'origin/main';
  const remoteTip = state.remoteBranches[remoteKey];

  const localAncestors = collectAncestors(state, localTip);
  const remoteAncestors = collectAncestors(state, remoteTip);

  let ahead = 0;
  for (const id of localAncestors) {
    if (!remoteAncestors.has(id)) ahead += 1;
  }
  let behind = 0;
  for (const id of remoteAncestors) {
    if (!localAncestors.has(id)) behind += 1;
  }

  return {
    branchName,
    remoteKey,
    localTip,
    remoteTip,
    ahead,
    behind,
    remoteOnlyCount: state.remoteOnlyCommitIds.length,
  };
}

export function FourZonesBoard({ state, compact = false, className }: FourZonesBoardProps) {
  const workingEntries = useMemo(() => {
    const rank: Record<FileStatus, number> = { conflicted: 0, modified: 1, untracked: 2, staged: 3, clean: 4 };
    return Object.entries(state.workingTree).sort(
      ([aPath, aFile], [bPath, bFile]) => rank[aFile.status] - rank[bFile.status] || aPath.localeCompare(bPath),
    );
  }, [state.workingTree]);

  const stagedEntries = useMemo(
    () => Object.entries(state.stagingArea).sort(([a], [b]) => a.localeCompare(b)),
    [state.stagingArea],
  );

  const headCommitId = getHeadCommitId(state);
  const headCommit = headCommitId ? state.commits[headCommitId] : undefined;
  const headLabel = state.head.type === 'branch' ? state.head.ref : headCommitId ? headCommitId.slice(0, 7) : 'none';
  const comparison = useMemo(() => getBranchComparison(state), [state]);
  const localCommitCount = useMemo(
    () => state.commitOrder.filter((id) => !state.remoteOnlyCommitIds.includes(id) && !state.commits[id]?.orphaned).length,
    [state.commitOrder, state.remoteOnlyCommitIds, state.commits],
  );

  const isSynced = comparison.remoteTip !== undefined && comparison.ahead === 0 && comparison.behind === 0 && comparison.remoteOnlyCount === 0;

  return (
    <div
      data-compact={compact ? 'true' : undefined}
      className={cx(
        'grid items-stretch gap-2',
        compact ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]' : 'grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]',
        className,
      )}
    >
      {/* Zone 1: Working Tree */}
      <Card
        padding={compact ? 'sm' : 'md'}
        tone={Object.keys(state.conflicts).length > 0 ? 'danger' : 'neutral'}
        className="min-w-0"
      >
        <section aria-label="Working Tree" className="flex h-full flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-git-ochre" aria-hidden="true" />
              <h3 className={cx('font-semibold text-ink', compact ? 'text-xs' : 'text-sm')}>Working Tree</h3>
            </div>
            <span className="font-mono text-[11px] text-muted">{workingEntries.length}</span>
          </div>
          <ul className="space-y-1.5 text-xs">
            {workingEntries.length === 0 ? (
              <li className="text-muted">Empty workspace</li>
            ) : (
              workingEntries.map(([path, file]) => (
                <li
                  key={path}
                  className={cx(
                    'flex items-center justify-between gap-2 rounded-md border px-2 py-1',
                    file.status === 'conflicted'
                      ? 'border-git-danger/30 bg-git-danger-soft/50'
                      : file.status === 'clean'
                        ? 'border-transparent bg-stone/40'
                        : 'border-line bg-canvas',
                  )}
                >
                  <code className="min-w-0 truncate font-mono text-[11px] text-ink">{path}</code>
                  <Badge tone={STATUS_TONE[file.status]}>{file.status}</Badge>
                </li>
              ))
            )}
          </ul>
        </section>
      </Card>

      <div className="hidden items-center justify-center text-muted md:flex" aria-hidden="true">
        <ArrowRight className="h-4 w-4" />
      </div>

      {/* Zone 2: Staging Area */}
      <Card padding={compact ? 'sm' : 'md'} tone={stagedEntries.length > 0 ? 'main' : 'neutral'} className="min-w-0">
        <section aria-label="Staging Area" className="flex h-full flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PackageCheck className="h-3.5 w-3.5 shrink-0 text-git-main" aria-hidden="true" />
              <h3 className={cx('font-semibold text-ink', compact ? 'text-xs' : 'text-sm')}>Staging Area</h3>
            </div>
            <span className="font-mono text-[11px] text-muted">{stagedEntries.length}</span>
          </div>
          <ul className="space-y-1.5 text-xs">
            {stagedEntries.length === 0 ? (
              <li className="text-muted">Nothing staged</li>
            ) : (
              stagedEntries.map(([path]) => (
                <li key={path} className="flex items-center justify-between gap-2 rounded-md border border-git-main/25 bg-git-main-soft/50 px-2 py-1">
                  <code className="min-w-0 truncate font-mono text-[11px] text-ink">{path}</code>
                  <Badge tone="main">staged</Badge>
                </li>
              ))
            )}
          </ul>
        </section>
      </Card>

      <div className="hidden items-center justify-center text-muted md:flex" aria-hidden="true">
        <ArrowRight className="h-4 w-4" />
      </div>

      {/* Zone 3: Local Repo */}
      <Card padding={compact ? 'sm' : 'md'} className="min-w-0">
        <section aria-label="Local Repo" className="flex h-full flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 shrink-0 text-git-main" aria-hidden="true" />
              <h3 className={cx('font-semibold text-ink', compact ? 'text-xs' : 'text-sm')}>Local Repo</h3>
            </div>
            <span className="font-mono text-[11px] text-muted">{localCommitCount}</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={state.head.type === 'branch' ? 'main' : 'ochre'}>
                {state.head.type === 'branch' ? headLabel : `detached @ ${headLabel}`}
              </Badge>
              {headCommitId ? (
                <code className="font-mono text-[11px] text-slate">{headCommitId.slice(0, 7)}</code>
              ) : null}
            </div>
            {headCommit ? (
              <p className="truncate text-slate" title={headCommit.message}>
                {headCommit.message}
              </p>
            ) : (
              <p className="text-muted">No commits yet</p>
            )}
          </div>
        </section>
      </Card>

      <div className="hidden items-center justify-center text-muted md:flex" aria-hidden="true">
        <ArrowRight className="h-4 w-4" />
      </div>

      {/* Zone 4: Remote origin */}
      <Card padding={compact ? 'sm' : 'md'} tone={comparison.remoteOnlyCount > 0 || comparison.behind > 0 ? 'cobalt' : 'neutral'} className="min-w-0">
        <section aria-label="Remote origin" className="flex h-full flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5 shrink-0 text-git-cobalt" aria-hidden="true" />
              <h3 className={cx('font-semibold text-ink', compact ? 'text-xs' : 'text-sm')}>Remote origin</h3>
            </div>
            {comparison.remoteTip ? (
              <code className="font-mono text-[11px] text-git-cobalt">{comparison.remoteTip.slice(0, 7)}</code>
            ) : null}
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-mono text-[11px] text-slate">{comparison.remoteKey}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {isSynced ? <Badge tone="main">Synced</Badge> : null}
              {comparison.ahead > 0 ? <Badge tone="ochre">{comparison.ahead} ahead</Badge> : null}
              {comparison.behind > 0 ? <Badge tone="cobalt">{comparison.behind} behind</Badge> : null}
              {comparison.remoteOnlyCount > 0 ? (
                <Badge tone="cobalt">{comparison.remoteOnlyCount} unfetched remote</Badge>
              ) : null}
              {!comparison.remoteTip ? <Badge tone="neutral">No remote tracking</Badge> : null}
            </div>
          </div>
        </section>
      </Card>
    </div>
  );
}
