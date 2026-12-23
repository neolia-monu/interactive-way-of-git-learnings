import { useMemo, useState } from 'react';
import { GitCommitHorizontal, GitFork, Tag, X } from 'lucide-react';
import { computeDagLayout } from '../../engine';
import type { DagNodePos, GitRepoState } from '../../engine';
import { Badge, Button, Card, cx } from '../ui/Primitives';
import type { Tone } from '../ui/Primitives';
import { toThemeColor } from '../../lib/theme';

export { toThemeColor };

export type CommitGraphProps = {
  state: GitRepoState;
  title?: string;
  compact?: boolean;
  highlightCommitIds?: string[];
  selectedCommitId?: string | null;
  onSelectCommit?: (id: string | null) => void;
  className?: string;
};

type PillStyle = {
  fill: string;
  stroke: string;
  text: string;
  dash?: string;
};

const BISECT_STYLES: Record<NonNullable<DagNodePos['bisectStatus']>, { tone: Tone; pill: PillStyle; label: string }> = {
  good: {
    tone: 'main',
    pill: { fill: 'var(--color-git-main-soft)', stroke: 'var(--color-git-main)', text: 'var(--color-git-main)' },
    label: 'good',
  },
  bad: {
    tone: 'danger',
    pill: { fill: 'var(--color-git-danger-soft)', stroke: 'var(--color-git-danger)', text: 'var(--color-git-danger)' },
    label: 'bad',
  },
  candidate: {
    tone: 'ochre',
    pill: { fill: 'var(--color-git-ochre-soft)', stroke: 'var(--color-git-ochre)', text: 'var(--color-git-ochre)' },
    label: 'candidate',
  },
  current: {
    tone: 'cobalt',
    pill: { fill: 'var(--color-git-cobalt-soft)', stroke: 'var(--color-git-cobalt)', text: 'var(--color-git-cobalt)' },
    label: 'testing',
  },
  culprit: {
    tone: 'danger',
    pill: { fill: 'var(--color-git-danger-soft)', stroke: 'var(--color-git-danger)', text: 'var(--color-git-danger)' },
    label: 'culprit',
  },
};

function estimatePillWidth(label: string, charWidth = 6.2, pad = 14): number {
  return Math.max(36, Math.round(label.length * charWidth + pad));
}

function getRefPillStyle(refName: string, isHead: boolean): PillStyle {
  if (isHead && refName === 'HEAD') {
    return { fill: 'var(--color-ink)', stroke: 'var(--color-ink)', text: 'var(--color-surface)' };
  }
  if (refName.startsWith('origin/')) {
    return { fill: 'var(--color-git-cobalt-soft)', stroke: 'var(--color-git-cobalt)', text: 'var(--color-git-cobalt)', dash: '3 2' };
  }
  if (refName === 'main') {
    return { fill: 'var(--color-git-main-soft)', stroke: 'var(--color-git-main)', text: 'var(--color-git-main)' };
  }
  return { fill: 'var(--color-surface)', stroke: 'var(--color-slate)', text: 'var(--color-ink)' };
}

function getChangedFiles(state: GitRepoState, node: DagNodePos): Array<{ path: string; status: 'added' | 'modified' | 'snapshot' }> {
  const parentId = node.commit.parentIds[0];
  const parentFiles = parentId ? state.commits[parentId]?.files : undefined;
  const entries = Object.entries(node.commit.files).sort(([a], [b]) => a.localeCompare(b));
  if (!parentFiles) {
    return entries.map(([path]) => ({ path, status: 'added' }));
  }
  const changed = entries
    .filter(([path, content]) => parentFiles[path] !== content)
    .map(([path]) => ({ path, status: path in parentFiles ? ('modified' as const) : ('added' as const) }));
  if (changed.length > 0) return changed;
  return entries.map(([path]) => ({ path, status: 'snapshot' }));
}

export function CommitGraph({
  state,
  title,
  compact = false,
  highlightCommitIds,
  selectedCommitId,
  onSelectCommit,
  className,
}: CommitGraphProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const isControlled = selectedCommitId !== undefined;
  const activeSelectedId = isControlled ? selectedCommitId : internalSelectedId;

  const layout = useMemo(() => computeDagLayout(state), [state]);
  const highlightSet = useMemo(() => new Set(highlightCommitIds ?? []), [highlightCommitIds]);

  const handleSelect = (id: string | null) => {
    if (!isControlled) {
      setInternalSelectedId(id);
    }
    onSelectCommit?.(id);
  };

  const toggleNode = (id: string) => {
    handleSelect(activeSelectedId === id ? null : id);
  };

  const selectedNode = useMemo(
    () => (activeSelectedId ? layout.nodes.find((n) => n.id === activeSelectedId) ?? null : null),
    [activeSelectedId, layout.nodes],
  );

  const maxLane = layout.nodes.reduce((max, n) => Math.max(max, n.lane), 0);
  // Give generous breathing room above/below nodes for stacked pills and badges.
  const maxTopPills = layout.nodes.reduce(
    (max, n) => {
      const placeBelow = n.lane > 0 && n.lane === maxLane;
      return placeBelow ? max : Math.max(max, (n.isHead ? 1 : 0) + n.refs.length + n.tags.length);
    },
    0,
  );
  const maxBottomStack = layout.nodes.reduce(
    (max, n) => {
      const placeBelow = n.lane > 0 && n.lane === maxLane;
      const refCount = placeBelow ? (n.isHead ? 1 : 0) + n.refs.length + n.tags.length : 0;
      const statusCount = (n.bisectStatus ? 1 : 0) + (n.isRemoteOnly ? 1 : 0) + (n.isOrphaned ? 1 : 0);
      return Math.max(max, refCount * 18 + statusCount * 16);
    },
    0,
  );
  const padTop = Math.max(compact ? 40 : 52, maxTopPills * 18 + 10);
  const padBottom = Math.max(compact ? 24 : 32, maxBottomStack + 22);
  const padX = 28;
  const svgWidth = layout.width + padX * 2;
  const svgHeight = layout.height + padTop + padBottom;
  const nodeRadius = compact ? 10 : 12;

  return (
    <Card padding="none" className={cx('overflow-hidden', className)}>
      <div className={cx('flex items-center justify-between gap-2 border-b border-line bg-stone/40', compact ? 'px-3 py-2' : 'px-4 py-2.5')}>
        <div className="flex min-w-0 items-center gap-2">
          <GitFork className="h-4 w-4 shrink-0 text-git-main" aria-hidden="true" />
          <h3 className={cx('truncate font-semibold tracking-tight text-ink', compact ? 'text-xs' : 'text-sm')}>
            {title ?? 'Commit DAG'}
          </h3>
          <span className="font-mono text-[11px] text-muted">{layout.nodes.length} commits</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-git-main" aria-hidden="true" />
            main
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border border-dashed border-git-cobalt bg-git-cobalt-soft" aria-hidden="true" />
            remote
          </span>
          <span className="hidden sm:inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border border-dashed border-muted bg-stone" aria-hidden="true" />
            orphaned
          </span>
        </div>
      </div>

      {layout.nodes.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-muted">No commits in this repository yet.</div>
      ) : (
        <div className="overflow-x-auto bg-canvas/50">
          <svg
            width={svgWidth}
            height={svgHeight}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            role="img"
            aria-label={title ? `${title} commit graph` : 'Commit history graph'}
            className="block min-w-full"
          >
            <g transform={`translate(${padX}, ${padTop})`}>
              {/* Subtle horizontal lane guide rails */}
              {Array.from(new Set(layout.nodes.map((n) => n.y))).map((y) => (
                <line
                  key={`lane-${y}`}
                  x1={0}
                  y1={y}
                  x2={layout.width}
                  y2={y}
                  stroke="var(--color-line)"
                  strokeWidth={1}
                  strokeDasharray="2 6"
                  opacity={0.65}
                />
              ))}

              {/* Edges: cubic Bezier from parent (left) to child (right) */}
              {layout.edges.map((edge) => {
                const dx = Math.max(36, (edge.toX - edge.fromX) * 0.5);
                const d = `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${edge.toX - dx} ${edge.toY}, ${edge.toX} ${edge.toY}`;
                return (
                  <path
                    key={`${edge.from}->${edge.to}`}
                    data-edge={`${edge.from}->${edge.to}`}
                    d={d}
                    fill="none"
                    stroke={toThemeColor(edge.color)}
                    strokeWidth={compact ? 1.75 : 2}
                    strokeOpacity={edge.dashed ? 0.6 : 0.85}
                    strokeDasharray={edge.dashed ? '5 4' : undefined}
                    strokeLinecap="round"
                    className="transition-all duration-300"
                  />
                );
              })}

              {/* Commit nodes */}
              {layout.nodes.map((node) => {
                const shortId = node.id.slice(0, 7);
                const isSelected = activeSelectedId === node.id;
                const isHighlighted = highlightSet.has(node.id);
                const bisectMeta = node.bisectStatus ? BISECT_STYLES[node.bisectStatus] : null;
                const ringStroke =
                  bisectMeta?.label === 'bad' || bisectMeta?.label === 'culprit'
                    ? 'var(--color-git-danger)'
                    : bisectMeta?.label === 'good'
                      ? 'var(--color-git-main)'
                      : bisectMeta?.label === 'testing'
                        ? 'var(--color-git-cobalt)'
                        : node.isHead
                          ? 'var(--color-ink)'
                          : toThemeColor(node.laneColor);

                const topPills: Array<{ key: string; label: string; style: PillStyle }> = [];
                if (node.isHead) {
                  topPills.push({ key: 'HEAD', label: 'HEAD', style: getRefPillStyle('HEAD', true) });
                }
                for (const ref of node.refs) {
                  topPills.push({ key: `ref-${ref}`, label: ref, style: getRefPillStyle(ref, false) });
                }
                for (const tag of node.tags) {
                  topPills.push({
                    key: `tag-${tag}`,
                    label: tag,
                    style: { fill: 'var(--color-git-plum-soft)', stroke: 'var(--color-git-plum)', text: 'var(--color-git-plum)' },
                  });
                }

                const statusPills: Array<{ key: string; label: string; style: PillStyle }> = [];
                if (bisectMeta) {
                  statusPills.push({ key: 'bisect', label: bisectMeta.label, style: bisectMeta.pill });
                }
                if (node.isRemoteOnly) {
                  statusPills.push({
                    key: 'remote',
                    label: 'remote',
                    style: { fill: 'var(--color-git-cobalt-soft)', stroke: 'var(--color-git-cobalt)', text: 'var(--color-git-cobalt)', dash: '3 2' },
                  });
                }
                if (node.isOrphaned) {
                  statusPills.push({
                    key: 'orphaned',
                    label: 'orphaned',
                    style: { fill: 'var(--color-stone)', stroke: 'var(--color-muted)', text: 'var(--color-muted)', dash: '3 2' },
                  });
                }

                const placeRefPillsBelow = node.lane > 0 && node.lane === maxLane;
                const nodeOpacity = node.isOrphaned ? 0.62 : 1;
                const ariaParts = [shortId, node.commit.message];
                if (node.isHead) ariaParts.push('HEAD');
                if (node.refs.length > 0) ariaParts.push(`refs: ${node.refs.join(', ')}`);
                if (node.isOrphaned) ariaParts.push('orphaned');
                if (node.isRemoteOnly) ariaParts.push('remote-only');
                if (node.bisectStatus) ariaParts.push(`bisect ${node.bisectStatus}`);

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    role="button"
                    tabIndex={0}
                    aria-label={ariaParts.join(' — ')}
                    aria-pressed={isSelected}
                    data-commit-id={node.id}
                    data-head={node.isHead ? 'true' : undefined}
                    data-orphaned={node.isOrphaned ? 'true' : undefined}
                    data-remote-only={node.isRemoteOnly ? 'true' : undefined}
                    data-bisect-status={node.bisectStatus}
                    data-highlighted={isHighlighted ? 'true' : undefined}
                    style={{ opacity: nodeOpacity }}
                    className="cursor-pointer outline-none focus-visible:opacity-100"
                    onClick={() => toggleNode(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleNode(node.id);
                      }
                    }}
                  >
                    {/* Highlight / selected / HEAD outer rings */}
                    {(isHighlighted || isSelected) && (
                      <circle
                        r={nodeRadius + 7}
                        fill={isSelected ? 'var(--color-git-cobalt-soft)' : 'none'}
                        fillOpacity={isSelected ? 0.7 : 0}
                        stroke={isSelected ? 'var(--color-git-cobalt)' : 'var(--color-git-ochre)'}
                        strokeWidth={isSelected ? 2 : 1.75}
                        strokeDasharray={isHighlighted && !isSelected ? '3 2' : undefined}
                      />
                    )}
                    {node.isHead && (
                      <circle r={nodeRadius + 4} fill="none" stroke="var(--color-ink)" strokeWidth={1.75} opacity={0.85} />
                    )}
                    {node.isRemoteOnly && !node.isHead && (
                      <circle
                        r={nodeRadius + 4}
                        fill="var(--color-git-cobalt-soft)"
                        fillOpacity={0.5}
                        stroke="var(--color-git-cobalt)"
                        strokeWidth={1.25}
                        strokeDasharray="3 2"
                      />
                    )}

                    {/* Main commit circle */}
                    <circle
                      r={nodeRadius}
                      fill={node.isOrphaned ? 'var(--color-canvas)' : node.isRemoteOnly ? 'var(--color-git-cobalt-soft)' : 'var(--color-surface)'}
                      stroke={ringStroke}
                      strokeWidth={node.isHead ? 3 : 2.5}
                      strokeDasharray={node.isOrphaned ? '4 3' : undefined}
                      className="transition-transform duration-150"
                    />
                    <circle
                      r={compact ? 4 : 4.5}
                      fill={node.isOrphaned ? 'var(--color-muted)' : ringStroke}
                      opacity={node.isOrphaned ? 0.7 : 1}
                    />

                    {/* Stacked branch / tag / HEAD pills (below hash on bottom lane to avoid colliding with lane above) */}
                    {topPills.map((pill, idx) => {
                      const w = estimatePillWidth(pill.label, 6, 12);
                      const yOffset = placeRefPillsBelow
                        ? nodeRadius + 30 + idx * 18
                        : -(nodeRadius + 22 + idx * 18);
                      return (
                        <g key={pill.key} transform={`translate(0, ${yOffset})`}>
                          <rect
                            x={-w / 2}
                            y={-8}
                            width={w}
                            height={16}
                            rx={8}
                            fill={pill.style.fill}
                            stroke={pill.style.stroke}
                            strokeWidth={1}
                            strokeDasharray={pill.style.dash}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={pill.style.text}
                            fontSize={10}
                            fontWeight={600}
                            fontFamily="var(--font-mono)"
                          >
                            {pill.label}
                          </text>
                        </g>
                      );
                    })}

                    {/* Short hash below node */}
                    <text
                      y={nodeRadius + 14}
                      textAnchor="middle"
                      fill="var(--color-slate)"
                      fontSize={10}
                      fontFamily="var(--font-mono)"
                    >
                      {shortId}
                    </text>

                    {/* Status badges below short hash */}
                    {statusPills.map((pill, idx) => {
                      const w = estimatePillWidth(pill.label, 5.8, 12);
                      const refOffset = placeRefPillsBelow ? topPills.length * 18 : 0;
                      const yOffset = nodeRadius + 28 + refOffset + idx * 16;
                      return (
                        <g key={pill.key} transform={`translate(0, ${yOffset})`}>
                          <rect
                            x={-w / 2}
                            y={-7}
                            width={w}
                            height={14}
                            rx={7}
                            fill={pill.style.fill}
                            stroke={pill.style.stroke}
                            strokeWidth={1}
                            strokeDasharray={pill.style.dash}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={pill.style.text}
                            fontSize={9}
                            fontWeight={600}
                          >
                            {pill.label}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}

      {/* Compact inline commit detail popover/bar */}
      {selectedNode ? (
        <div
          role="region"
          aria-label="Commit details"
          className="border-t border-line bg-surface px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-slate" aria-hidden="true" />
                <code className="rounded bg-stone px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                  {selectedNode.id.slice(0, 7)}
                </code>
                <span className="font-semibold text-ink">{selectedNode.commit.message}</span>
                {selectedNode.isHead ? <Badge tone="neutral">HEAD</Badge> : null}
                {selectedNode.isOrphaned ? <Badge tone="neutral">orphaned</Badge> : null}
                {selectedNode.isRemoteOnly ? <Badge tone="cobalt">remote-only</Badge> : null}
                {selectedNode.bisectStatus ? (
                  <Badge tone={BISECT_STYLES[selectedNode.bisectStatus].tone}>
                    bisect: {BISECT_STYLES[selectedNode.bisectStatus].label}
                  </Badge>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate">
                <span>Author: {selectedNode.commit.author}</span>
                <span>
                  Parents:{' '}
                  {selectedNode.commit.parentIds.length === 0 ? (
                    <span className="text-muted">Root commit</span>
                  ) : (
                    selectedNode.commit.parentIds.map((pid, idx) => (
                      <span key={pid}>
                        {idx > 0 ? ', ' : ''}
                        <code className="font-mono text-ink">{pid.slice(0, 7)}</code>
                      </span>
                    ))
                  )}
                </span>
              </div>

              {(selectedNode.refs.length > 0 || selectedNode.tags.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {selectedNode.refs.map((ref) => (
                    <Badge key={ref} tone={ref.startsWith('origin/') ? 'cobalt' : ref === 'main' ? 'main' : 'neutral'}>
                      {ref}
                    </Badge>
                  ))}
                  {selectedNode.tags.map((tag) => (
                    <Badge key={tag} tone="plum">
                      <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-muted">Files:</span>
                {getChangedFiles(state, selectedNode).map((file) => (
                  <code
                    key={file.path}
                    className={cx(
                      'rounded border px-1.5 py-0.5 font-mono text-[11px]',
                      file.status === 'added'
                        ? 'border-git-main/25 bg-git-main-soft text-git-main'
                        : file.status === 'modified'
                          ? 'border-git-ochre/25 bg-git-ochre-soft text-git-ochre'
                          : 'border-line bg-stone text-slate',
                    )}
                  >
                    {file.path}
                  </code>
                ))}
              </div>
            </div>

            <Button
              size="sm"
              variant="ghost"
              aria-label="Close commit details"
              onClick={() => handleSelect(null)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
