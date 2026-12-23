import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderTree,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Layers,
  Tag,
} from 'lucide-react';
import { buildGitObjectDatabase, type CommitObject, type GitObjectDatabase } from '../../engine/internals';
import type { GitRepoState } from '../../engine/types';
import { Badge, Button, Card, cx } from '../ui/Primitives';

export type GitXRayTab = 'all' | 'commits' | 'trees' | 'blobs' | 'refs';

export type GitXRayPanelProps = {
  state: GitRepoState;
  selectedCommitId?: string | null;
  onSelectCommit?: (id: string | null) => void;
  className?: string;
};

const TABS: Array<{ id: GitXRayTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'commits', label: 'Commits' },
  { id: 'trees', label: 'Trees' },
  { id: 'blobs', label: 'Blobs' },
  { id: 'refs', label: 'Refs' },
];

function isInReflog(commitIds: string[], reflogCommitIds: Set<string>): boolean {
  return commitIds.some((id) => reflogCommitIds.has(id));
}

function DanglingBadge({ inReflog }: { inReflog: boolean }) {
  return (
    <Badge tone={inReflog ? 'ochre' : 'danger'} className="font-mono text-[10px]">
      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
      {inReflog ? 'Dangling · reflog' : 'Dangling'}
    </Badge>
  );
}

function StatTile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'cobalt' | 'ochre' | 'main';
}) {
  const valueClass =
    tone === 'cobalt'
      ? 'text-git-cobalt'
      : tone === 'ochre'
        ? 'text-git-ochre'
        : tone === 'main'
          ? 'text-git-main'
          : 'text-ink';
  return (
    <div className="rounded-lg border border-line bg-stone/60 px-3 py-2">
      <p className="text-[11px] font-medium tracking-wide uppercase text-muted">{label}</p>
      <p className={cx('mt-0.5 font-mono text-lg font-semibold tabular-nums', valueClass)}>{value}</p>
    </div>
  );
}

export function GitXRayPanel({
  state,
  selectedCommitId,
  onSelectCommit,
  className,
}: GitXRayPanelProps) {
  const [activeTab, setActiveTab] = useState<GitXRayTab>('all');
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [expandedBlobs, setExpandedBlobs] = useState<Record<string, boolean>>({});

  const db: GitObjectDatabase = useMemo(() => buildGitObjectDatabase(state), [state]);

  const effectiveSelectedId = selectedCommitId !== undefined ? selectedCommitId : internalSelectedId;

  const reflogCommitIds = useMemo(
    () => new Set(db.commits.filter((c) => c.inReflog).map((c) => c.sha)),
    [db.commits],
  );

  const selectedCommit: CommitObject | null = useMemo(
    () => (effectiveSelectedId ? (db.commits.find((c) => c.sha === effectiveSelectedId) ?? null) : null),
    [db.commits, effectiveSelectedId],
  );

  const highlightedTreeSha = selectedCommit?.treeSha ?? null;

  const highlightedBlobShas = useMemo(() => {
    const set = new Set<string>();
    if (!highlightedTreeSha) return set;
    const tree = db.trees.find((t) => t.sha === highlightedTreeSha);
    if (!tree) return set;
    for (const entry of tree.entries) set.add(entry.sha);
    return set;
  }, [db.trees, highlightedTreeSha]);

  const handleSelectCommit = (commitId: string) => {
    const nextId = effectiveSelectedId === commitId ? null : commitId;
    if (selectedCommitId === undefined) setInternalSelectedId(nextId);
    onSelectCommit?.(nextId);
  };

  const handleClearSelection = () => {
    if (selectedCommitId === undefined) setInternalSelectedId(null);
    onSelectCommit?.(null);
  };

  const toggleBlobPreview = (sha: string) => {
    setExpandedBlobs((prev) => ({ ...prev, [sha]: !prev[sha] }));
  };

  const showRefs = activeTab === 'all' || activeTab === 'refs';
  const showCommits = activeTab === 'all' || activeTab === 'commits';
  const showTrees = activeTab === 'all' || activeTab === 'trees';
  const showBlobs = activeTab === 'all' || activeTab === 'blobs';

  const isDetachedHead = state.head.type === 'detached';

  return (
    <Card padding="none" className={cx('overflow-hidden', className)}>
      <div className="border-b border-line bg-stone/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-git-cobalt" aria-hidden="true" />
            <h3 className="text-sm font-semibold tracking-tight text-ink">Git Internals X-Ray</h3>
            <Badge tone="neutral" className="font-mono text-[10px]">
              .git/objects
            </Badge>
          </div>

          <div
            role="tablist"
            aria-label="Git internals view"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface p-0.5"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cx(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40',
                    selected ? 'bg-ink text-surface' : 'text-slate hover:bg-stone hover:text-ink',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          role="region"
          aria-label="Object database summary"
          className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5"
        >
          <StatTile label="Blobs" value={db.stats.totalBlobs} />
          <StatTile label="Trees" value={db.stats.totalTrees} />
          <StatTile label="Commits" value={db.stats.totalCommits} />
          <StatTile
            label="Reused Refs"
            value={db.stats.deduplicatedBlobRefs}
            tone={db.stats.deduplicatedBlobRefs > 0 ? 'cobalt' : 'neutral'}
          />
          <StatTile
            label="Dangling"
            value={db.stats.danglingObjects}
            tone={db.stats.danglingObjects > 0 ? 'ochre' : 'neutral'}
          />
        </div>

        {selectedCommit ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-git-cobalt/30 bg-git-cobalt-soft px-3 py-2 text-xs text-ink">
            <div className="flex flex-wrap items-center gap-1.5 font-mono">
              <span className="font-sans font-medium text-git-cobalt">Inspecting chain:</span>
              <span>commit {selectedCommit.sha}</span>
              <span className="text-muted">→</span>
              <span>tree {selectedCommit.treeSha}</span>
              <span className="text-muted">→</span>
              <span>
                {highlightedBlobShas.size} {highlightedBlobShas.size === 1 ? 'blob' : 'blobs'}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleClearSelection}>
              Clear
            </Button>
          </div>
        ) : null}
      </div>

      <div role="tabpanel" className="space-y-5 p-4">
        {showRefs ? (
          <section aria-label="References and HEAD" className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase text-muted">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refs &amp; HEAD</span>
            </div>

            <div className="rounded-lg border border-line bg-stone/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-ink">.git/HEAD</span>
                  <Badge tone={isDetachedHead ? 'ochre' : 'main'}>
                    {isDetachedHead ? 'detached' : 'symbolic'}
                  </Badge>
                </div>
                <code className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink">
                  {db.refs.headRaw}
                </code>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-line bg-surface p-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <GitBranch className="h-3 w-3 text-git-main" aria-hidden="true" />
                  Heads
                </p>
                {db.refs.heads.length === 0 ? (
                  <p className="text-xs text-muted">None</p>
                ) : (
                  <ul className="space-y-1">
                    {db.refs.heads.map((ref) => (
                      <li key={ref.name} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-mono text-ink">refs/heads/{ref.name}</span>
                        <span className="shrink-0 font-mono text-git-main">{ref.sha}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-line bg-surface p-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <Globe className="h-3 w-3 text-git-cobalt" aria-hidden="true" />
                  Remotes
                </p>
                {db.refs.remotes.length === 0 ? (
                  <p className="text-xs text-muted">None</p>
                ) : (
                  <ul className="space-y-1">
                    {db.refs.remotes.map((ref) => (
                      <li key={ref.name} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-mono text-ink">refs/remotes/{ref.name}</span>
                        <span className="shrink-0 font-mono text-git-cobalt">{ref.sha}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg border border-line bg-surface p-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <Tag className="h-3 w-3 text-git-plum" aria-hidden="true" />
                  Tags
                </p>
                {db.refs.tags.length === 0 ? (
                  <p className="text-xs text-muted">None</p>
                ) : (
                  <ul className="space-y-1">
                    {db.refs.tags.map((ref) => (
                      <li key={ref.name} className="space-y-0.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-ink">refs/tags/{ref.name}</span>
                          <span className="shrink-0 font-mono text-git-plum">{ref.sha}</span>
                        </div>
                        {ref.message ? (
                          <p className="truncate text-[11px] text-muted">{ref.message}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {showCommits ? (
          <section aria-label="Commit objects" className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase text-muted">
              <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Commits ({db.commits.length})</span>
            </div>

            {db.commits.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                No commit objects in database yet.
              </p>
            ) : (
              <div className="space-y-2">
                {db.commits.map((commit) => {
                  const isSelected = effectiveSelectedId === commit.sha;
                  return (
                    <button
                      key={commit.sha}
                      type="button"
                      aria-pressed={isSelected}
                      data-testid={`xray-commit-${commit.sha}`}
                      onClick={() => handleSelectCommit(commit.sha)}
                      className={cx(
                        'w-full cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40',
                        isSelected
                          ? 'border-git-cobalt bg-git-cobalt-soft'
                          : commit.isDangling
                            ? 'border-git-ochre/40 bg-git-ochre-soft/40 hover:bg-git-ochre-soft/70'
                            : 'border-line bg-surface hover:bg-stone/70',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink">{commit.sha}</span>
                          <span className="text-xs font-medium text-ink">{commit.message}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral" className="font-mono text-[10px]">
                            tree {commit.treeSha}
                          </Badge>
                          {commit.isDangling ? <DanglingBadge inReflog={commit.inReflog} /> : null}
                        </div>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
                        <span>author: {commit.author}</span>
                        <span className="font-mono">
                          parent{commit.parentIds.length === 1 ? '' : 's'}:{' '}
                          {commit.parentIds.length > 0 ? commit.parentIds.join(', ') : '(root)'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {showTrees ? (
          <section aria-label="Tree objects" className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase text-muted">
              <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Trees ({db.trees.length})</span>
            </div>

            {db.trees.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                No tree objects in database yet.
              </p>
            ) : (
              <div className="space-y-2">
                {db.trees.map((tree) => {
                  const isHighlighted = highlightedTreeSha === tree.sha;
                  const treeInReflog = isInReflog(tree.commitIds, reflogCommitIds);
                  return (
                    <div
                      key={tree.sha}
                      data-testid={`xray-tree-${tree.sha}`}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={cx(
                        'rounded-lg border px-3 py-2.5 transition-colors',
                        isHighlighted
                          ? 'border-git-cobalt bg-git-cobalt-soft/60 ring-1 ring-git-cobalt/40'
                          : tree.isDangling
                            ? 'border-git-ochre/40 bg-git-ochre-soft/40'
                            : 'border-line bg-surface',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink">{tree.sha}</span>
                          <span className="text-[11px] text-muted">
                            {tree.entries.length} {tree.entries.length === 1 ? 'entry' : 'entries'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tree.commitIds.length > 1 ? (
                            <Badge tone="cobalt" className="font-mono text-[10px]">
                              Shared ×{tree.commitIds.length}
                            </Badge>
                          ) : null}
                          {tree.isDangling ? <DanglingBadge inReflog={treeInReflog} /> : null}
                        </div>
                      </div>
                      <ul className="mt-2 space-y-1 border-t border-line/70 pt-2">
                        {tree.entries.map((entry) => (
                          <li
                            key={`${tree.sha}-${entry.path}`}
                            className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate"
                          >
                            <span>
                              {entry.mode} {entry.type}{' '}
                              <span
                                className={cx(
                                  highlightedBlobShas.has(entry.sha) && 'font-semibold text-git-cobalt',
                                )}
                              >
                                {entry.sha}
                              </span>
                            </span>
                            <span className="text-ink">{entry.path}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {showBlobs ? (
          <section aria-label="Blob objects" className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase text-muted">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Blobs ({db.blobs.length})</span>
            </div>

            {db.blobs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-xs text-muted">
                No blob objects in database yet.
              </p>
            ) : (
              <div className="space-y-2">
                {db.blobs.map((blob) => {
                  const isHighlighted = highlightedBlobShas.has(blob.sha);
                  const isExpanded = Boolean(expandedBlobs[blob.sha]);
                  const blobInReflog = isInReflog(blob.commitIds, reflogCommitIds);
                  return (
                    <div
                      key={blob.sha}
                      data-testid={`xray-blob-${blob.sha}`}
                      data-highlighted={isHighlighted ? 'true' : 'false'}
                      className={cx(
                        'rounded-lg border px-3 py-2.5 transition-colors',
                        isHighlighted
                          ? 'border-git-cobalt bg-git-cobalt-soft/60 ring-1 ring-git-cobalt/40'
                          : blob.isDangling
                            ? 'border-git-ochre/40 bg-git-ochre-soft/40'
                            : 'border-line bg-surface',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Preview blob ${blob.sha}`}
                            aria-expanded={isExpanded}
                            onClick={() => toggleBlobPreview(blob.sha)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 font-mono text-xs font-semibold text-ink hover:bg-stone focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                            )}
                            {blob.sha}
                          </button>
                          <span className="font-mono text-[11px] text-muted">{blob.sizeBytes} B</span>
                          <span className="truncate font-mono text-[11px] text-slate">
                            {blob.paths.join(', ')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {blob.reuseCount > 1 ? (
                            <Badge tone="cobalt" className="font-mono text-[10px]">
                              Reused ×{blob.reuseCount}
                            </Badge>
                          ) : null}
                          {blob.isDangling ? <DanglingBadge inReflog={blobInReflog} /> : null}
                        </div>
                      </div>

                      {isExpanded ? (
                        <pre
                          data-testid={`xray-blob-preview-${blob.sha}`}
                          className="mt-2 overflow-x-auto rounded-md border border-line bg-stone p-2.5 font-mono text-[11px] leading-relaxed text-ink"
                        >
                          {blob.content || '(empty file)'}
                        </pre>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </Card>
  );
}
