import type {
  BranchLane,
  LaneId,
  StrategyDefinition,
  StrategySimulationState,
  SwimlaneCommit,
  SwimlaneEdge,
  SwimlaneTag,
} from '../../data/strategies';
import { toThemeColor } from '../../lib/theme';

export interface SwimlaneDiagramProps {
  strategy: StrategyDefinition;
  state: StrategySimulationState;
  compact?: boolean;
}

const LANE_HEIGHT = 64;
const TOP_PADDING = 32;
const BOTTOM_PADDING = 24;
const LEFT_LABEL_WIDTH = 112;
const RIGHT_PADDING = 48;
const STEP_X = 76;

function buildEdgePath(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  kind: SwimlaneEdge['kind'],
): string {
  if (kind === 'cherry-pick') {
    const curveOffset = fromX === toX ? 28 : 16;
    const midY = (fromY + toY) / 2;
    return `M ${fromX} ${fromY} C ${fromX + curveOffset} ${midY}, ${toX + curveOffset} ${midY}, ${toX} ${toY}`;
  }

  if (fromY === toY) {
    return `M ${fromX} ${fromY} L ${toX} ${toY}`;
  }

  const dx = Math.max((toX - fromX) * 0.52, 24);
  return `M ${fromX} ${fromY} C ${fromX + dx} ${fromY}, ${toX - dx} ${toY}, ${toX} ${toY}`;
}

function getTagStyle(kind: SwimlaneTag['kind']): { bg: string; border: string; text: string } {
  switch (kind) {
    case 'patch':
      return { bg: 'var(--color-git-danger-soft)', border: 'var(--color-git-danger)', text: 'var(--color-git-danger)' };
    case 'flag':
      return { bg: 'var(--color-git-cobalt-soft)', border: 'var(--color-git-cobalt)', text: 'var(--color-git-cobalt)' };
    case 'release':
    default:
      return { bg: 'var(--color-git-plum-soft)', border: 'var(--color-git-plum)', text: 'var(--color-git-plum)' };
  }
}

function getCommitStroke(commit: SwimlaneCommit, lane: BranchLane): string {
  if (commit.kind === 'hotfix') return 'var(--color-git-danger)';
  if (commit.kind === 'cherry-pick') return 'var(--color-git-danger)';
  return toThemeColor(lane.color);
}

export function SwimlaneDiagram({ strategy, state, compact = false }: SwimlaneDiagramProps) {
  const laneIndexById = new Map<LaneId, number>();
  const laneById = new Map<LaneId, BranchLane>();
  strategy.lanes.forEach((lane, idx) => {
    laneIndexById.set(lane.id, idx);
    laneById.set(lane.id, lane);
  });

  const commitMap = new Map<string, SwimlaneCommit>();
  let maxX = 0;
  for (const commit of state.commits) {
    commitMap.set(commit.id, commit);
    if (commit.x > maxX) maxX = commit.x;
  }

  const laneSpacing = compact ? 54 : LANE_HEIGHT;
  const stepX = compact ? 64 : STEP_X;
  const leftWidth = compact ? 96 : LEFT_LABEL_WIDTH;
  const svgHeight = TOP_PADDING + strategy.lanes.length * laneSpacing + BOTTOM_PADDING;
  const svgWidth = Math.max(compact ? 420 : 620, leftWidth + (maxX + 1) * stepX + RIGHT_PADDING);

  const getY = (laneId: LaneId): number => {
    const idx = laneIndexById.get(laneId) ?? 0;
    return TOP_PADDING + idx * laneSpacing + laneSpacing / 2;
  };

  const getX = (x: number): number => leftWidth + 28 + x * stepX;

  const tagsByCommit = new Map<string, SwimlaneTag[]>();
  for (const tag of state.tags) {
    const existing = tagsByCommit.get(tag.commitId) ?? [];
    existing.push(tag);
    tagsByCommit.set(tag.commitId, existing);
  }

  const markerId = `cherry-arrow-${strategy.id}-${compact ? 'c' : 'f'}`;
  const isActionHotfix = state.lastEvent.action === 'hotfix';
  const badgeColor = isActionHotfix
    ? 'bg-git-danger-soft text-git-danger border-git-danger/25'
    : state.lastEvent.action === 'cut_release'
      ? 'bg-git-plum-soft text-git-plum border-git-plum/25'
      : state.lastEvent.action === 'ship_feature'
        ? 'bg-git-cobalt-soft text-git-cobalt border-git-cobalt/25'
        : 'bg-stone text-slate border-line';

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-git-main" aria-hidden="true" />
          <span className="text-sm font-semibold text-ink">{strategy.name}</span>
          {state.activeReleaseLabel && (
            <span className="rounded-full border border-git-plum/25 bg-git-plum-soft px-2 py-0.5 font-mono text-[11px] font-medium text-git-plum">
              {state.activeReleaseLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-git-main" aria-hidden="true" />
            commit / merge
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0 w-4 border-t-2 border-dashed border-git-danger"
              aria-hidden="true"
            />
            cherry-pick
          </span>
        </div>
      </div>

      <div className="overflow-x-auto bg-surface">
        <svg
          role="img"
          aria-label={`${strategy.name} swimlane diagram`}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          width={svgWidth}
          height={svgHeight}
          className="block min-w-full"
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-git-danger)" />
            </marker>
          </defs>

          {/* Horizontal swimlane bands and labels */}
          {strategy.lanes.map((lane, idx) => {
            const bandY = TOP_PADDING + idx * laneSpacing;
            const centerY = bandY + laneSpacing / 2;
            const laneColor = toThemeColor(lane.color);
            const laneSoftColor = toThemeColor(lane.softColor);
            return (
              <g key={lane.id}>
                <rect
                  x={0}
                  y={bandY}
                  width={svgWidth}
                  height={laneSpacing}
                  fill={idx % 2 === 0 ? 'var(--color-surface)' : 'var(--color-canvas)'}
                />
                <line
                  x1={leftWidth}
                  y1={centerY}
                  x2={svgWidth - 16}
                  y2={centerY}
                  stroke="var(--color-line)"
                  strokeWidth={1}
                />
                <rect
                  x={10}
                  y={centerY - 12}
                  width={leftWidth - 20}
                  height={24}
                  rx={6}
                  fill={laneSoftColor}
                  stroke={laneColor}
                  strokeOpacity={0.35}
                  strokeWidth={1}
                />
                <text
                  x={leftWidth / 2}
                  y={centerY + 4}
                  textAnchor="middle"
                  fill={laneColor}
                  style={{ fontFamily: 'var(--font-mono)', fontSize: compact ? '10px' : '11px', fontWeight: 600 }}
                >
                  {lane.label}
                </text>
              </g>
            );
          })}

          {/* Edges */}
          {state.edges.map((edge) => {
            const from = commitMap.get(edge.fromId);
            const to = commitMap.get(edge.toId);
            if (!from || !to) return null;

            const isCherryPick = edge.kind === 'cherry-pick';
            const d = buildEdgePath(getX(from.x), getY(from.lane), getX(to.x), getY(to.lane), edge.kind);

            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke={toThemeColor(edge.color)}
                strokeWidth={isCherryPick ? 2 : edge.kind === 'commit' ? 2.25 : 1.75}
                strokeDasharray={isCherryPick ? '5 4' : undefined}
                strokeLinecap="round"
                markerEnd={isCherryPick ? `url(#${markerId})` : undefined}
                opacity={isCherryPick ? 0.95 : 0.85}
              />
            );
          })}

          {/* Commits & Tag Ribbons */}
          {state.commits.map((commit) => {
            const lane = laneById.get(commit.lane);
            if (!lane) return null;

            const cx = getX(commit.x);
            const cy = getY(commit.lane);
            const stroke = getCommitStroke(commit, lane);
            const isMainHead = commit.id === state.mainHeadId;
            const isActiveRel = commit.id === state.activeReleaseCommitId;
            const fill =
              commit.kind === 'hotfix' || commit.kind === 'cherry-pick'
                ? 'var(--color-git-danger-soft)'
                : commit.kind === 'merge' || commit.kind === 'release'
                  ? stroke
                  : 'var(--color-surface)';
            const tags = tagsByCommit.get(commit.id) ?? [];

            return (
              <g key={commit.id}>
                {(isMainHead || isActiveRel) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={12}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity={0.28}
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={7.5}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={2.25}
                >
                  <title>{`${commit.label}${commit.branchLabel ? ` (${commit.branchLabel})` : ''}`}</title>
                </circle>

                <text
                  x={cx}
                  y={cy + 20}
                  textAnchor="middle"
                  fill="var(--color-slate)"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 500 }}
                >
                  {commit.label}
                </text>

                {tags.map((tag, tagIdx) => {
                  const style = getTagStyle(tag.kind);
                  const pillWidth = Math.max(44, tag.label.length * 6.4 + 12);
                  const pillY = cy - 28 - tagIdx * 18;
                  return (
                    <g key={tag.id}>
                      <rect
                        x={cx - pillWidth / 2}
                        y={pillY}
                        width={pillWidth}
                        height={16}
                        rx={4}
                        fill={style.bg}
                        stroke={style.border}
                        strokeOpacity={0.5}
                        strokeWidth={1}
                      />
                      <text
                        x={cx}
                        y={pillY + 11.2}
                        textAnchor="middle"
                        fill={style.text}
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', fontWeight: 600 }}
                      >
                        {tag.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Concise last simulated action event log */}
      <div
        role="region"
        aria-label={`Last simulated action for ${strategy.name}`}
        className="border-t border-line bg-canvas px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          {state.lastEvent.badge && (
            <span
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${badgeColor}`}
            >
              {state.lastEvent.badge}
            </span>
          )}
          <span className="text-sm font-medium text-ink">{state.lastEvent.title}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate">{state.lastEvent.detail}</p>
      </div>
    </div>
  );
}
