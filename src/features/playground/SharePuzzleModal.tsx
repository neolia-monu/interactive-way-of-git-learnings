import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Link2, Play, Puzzle, X } from 'lucide-react';
import { Badge, Button, Callout, cx } from '../../components';
import type { PresetName } from '../../engine';
import { MAX_SNAPSHOT_URL_CHARS, buildShareUrl, describePuzzleGoal } from '../../lib/snapshot';
import type { PuzzleGoal, PuzzleSharePayload, SnapshotSharePayload } from '../../lib/snapshot';

export type SharePuzzleModalProps = {
  isOpen: boolean;
  preset: PresetName;
  commandHistory: string[];
  onClose: () => void;
  onLoadPuzzle: (puzzle: PuzzleSharePayload) => void;
};

type ActiveTab = 'snapshot' | 'puzzle';
type GoalType = PuzzleGoal['type'];
type CopyState = 'idle' | 'copied' | 'fallback';

const PRESET_CHOICES: Array<{ id: PresetName; label: string }> = [
  { id: 'clean', label: 'Clean Starter' },
  { id: 'diverged-remote', label: 'Diverged Remote' },
  { id: 'bisect-mystery', label: 'Bisect Mystery' },
  { id: 'stacked-prs', label: 'Stacked PRs' },
  { id: 'conflict-arena', label: 'Conflict Arena' },
  { id: 'release-train', label: 'Release Train' },
];

const GOAL_OPTIONS: Array<{ type: GoalType; label: string }> = [
  { type: 'branch-exists', label: 'Branch exists' },
  { type: 'head-branch', label: 'HEAD is on branch' },
  { type: 'tag-exists', label: 'Tag exists' },
  { type: 'commit-count-min', label: 'Minimum commit count' },
  { type: 'clean-working-tree', label: 'Clean working tree' },
];

function getBaseOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://gitatlas.local';
}

function getPresetLabel(preset: PresetName): string {
  return PRESET_CHOICES.find((choice) => choice.id === preset)?.label ?? preset;
}

function getLengthBadgeTone(length: number, hasError: boolean): 'main' | 'ochre' | 'danger' | 'neutral' {
  if (hasError || length > MAX_SNAPSHOT_URL_CHARS) return 'danger';
  if (length > MAX_SNAPSHOT_URL_CHARS * 0.8) return 'ochre';
  return 'main';
}

async function copyToClipboard(text: string): Promise<CopyState> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      return 'fallback';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'fallback';
  }
}

export function SharePuzzleModal({
  isOpen,
  preset,
  commandHistory,
  onClose,
  onLoadPuzzle,
}: SharePuzzleModalProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('snapshot');
  const [snapshotCopyState, setSnapshotCopyState] = useState<CopyState>('idle');
  const [puzzleCopyState, setPuzzleCopyState] = useState<CopyState>('idle');

  const [puzzleTitle, setPuzzleTitle] = useState('');
  const [puzzleObjective, setPuzzleObjective] = useState('');
  const [puzzlePreset, setPuzzlePreset] = useState<PresetName>(preset);
  const [setupCommandsText, setSetupCommandsText] = useState('');
  const [goalType, setGoalType] = useState<GoalType>('branch-exists');
  const [goalBranch, setGoalBranch] = useState('');
  const [goalTag, setGoalTag] = useState('');
  const [goalMinCommits, setGoalMinCommits] = useState('4');

  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPuzzlePreset(preset);
    setSnapshotCopyState('idle');
    setPuzzleCopyState('idle');
  }, [isOpen, preset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const baseOrigin = getBaseOrigin();

  const snapshotPayload = useMemo<SnapshotSharePayload>(
    () => ({
      v: 1,
      mode: 'snapshot',
      preset,
      commands: commandHistory,
    }),
    [preset, commandHistory],
  );

  const snapshotUrlResult = useMemo(
    () => buildShareUrl(baseOrigin, snapshotPayload),
    [baseOrigin, snapshotPayload],
  );

  const puzzleBuild = useMemo(() => {
    const errors: string[] = [];
    const trimmedTitle = puzzleTitle.trim();
    const trimmedObjective = puzzleObjective.trim();

    if (!trimmedTitle) {
      errors.push('Enter a puzzle title.');
    }
    if (!trimmedObjective) {
      errors.push('Enter an objective describing how to solve the puzzle.');
    }

    let goal: PuzzleGoal = { type: 'clean-working-tree' };
    if (goalType === 'branch-exists') {
      const trimmed = goalBranch.trim();
      if (!trimmed) errors.push('Enter a target branch name.');
      goal = { type: 'branch-exists', branch: trimmed };
    } else if (goalType === 'head-branch') {
      const trimmed = goalBranch.trim();
      if (!trimmed) errors.push('Enter the branch HEAD must point to.');
      goal = { type: 'head-branch', branch: trimmed };
    } else if (goalType === 'tag-exists') {
      const trimmed = goalTag.trim();
      if (!trimmed) errors.push('Enter a target tag name.');
      goal = { type: 'tag-exists', tag: trimmed };
    } else if (goalType === 'commit-count-min') {
      const parsed = Number(goalMinCommits);
      if (!Number.isInteger(parsed) || parsed < 1) {
        errors.push('Minimum commits must be a whole number of at least 1.');
      }
      goal = { type: 'commit-count-min', min: parsed };
    }

    const setupCommands = setupCommandsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (errors.length > 0) {
      return { ok: false as const, errors, puzzle: null, urlResult: null };
    }

    const puzzle: PuzzleSharePayload = {
      v: 1,
      mode: 'puzzle',
      title: trimmedTitle,
      objective: trimmedObjective,
      preset: puzzlePreset,
      setupCommands,
      goal,
    };

    const urlResult = buildShareUrl(baseOrigin, puzzle);
    if (!urlResult.ok) {
      return { ok: false as const, errors: [urlResult.error], puzzle, urlResult };
    }

    return { ok: true as const, errors: [] as string[], puzzle, urlResult };
  }, [
    baseOrigin,
    goalBranch,
    goalMinCommits,
    goalTag,
    goalType,
    puzzleObjective,
    puzzlePreset,
    puzzleTitle,
    setupCommandsText,
  ]);

  if (!isOpen) return null;

  const scheduleCopyReset = (setter: (value: CopyState) => void) => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => setter('idle'), 2400);
  };

  const handleCopySnapshot = async () => {
    if (!snapshotUrlResult.ok) return;
    const result = await copyToClipboard(snapshotUrlResult.url);
    setSnapshotCopyState(result);
    if (result === 'copied') {
      scheduleCopyReset(setSnapshotCopyState);
    }
  };

  const handleCopyPuzzle = async () => {
    if (!puzzleBuild.ok) return;
    const result = await copyToClipboard(puzzleBuild.urlResult.url);
    setPuzzleCopyState(result);
    if (result === 'copied') {
      scheduleCopyReset(setPuzzleCopyState);
    }
  };

  const handlePlayPuzzle = () => {
    if (!puzzleBuild.ok) return;
    onLoadPuzzle(puzzleBuild.puzzle);
  };

  const commandCountLabel =
    commandHistory.length === 1 ? '1 command' : `${commandHistory.length} commands`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-puzzle-modal-title"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-stone/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-git-cobalt-soft text-git-cobalt">
              <Link2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="share-puzzle-modal-title" className="text-sm font-semibold text-ink">
                Share Snapshot &amp; Team Puzzle Builder
              </h2>
              <p className="text-xs text-slate">
                Encode the entire playground state in a single self-contained URL.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" aria-label="Close modal" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Share modes"
          className="flex gap-1 border-b border-line bg-canvas px-5 pt-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'snapshot'}
            onClick={() => {
              setActiveTab('snapshot');
              setPuzzleCopyState('idle');
            }}
            className={cx(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 py-2 text-xs font-medium transition-colors',
              activeTab === 'snapshot'
                ? 'border-line bg-surface text-ink'
                : 'border-transparent text-slate hover:text-ink',
            )}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share Snapshot
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'puzzle'}
            onClick={() => {
              setActiveTab('puzzle');
              setSnapshotCopyState('idle');
            }}
            className={cx(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 py-2 text-xs font-medium transition-colors',
              activeTab === 'puzzle'
                ? 'border-line bg-surface text-ink'
                : 'border-transparent text-slate hover:text-ink',
            )}
          >
            <Puzzle className="h-3.5 w-3.5" aria-hidden="true" />
            Build Team Puzzle
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'snapshot' ? (
            <div role="tabpanel" aria-label="Share Snapshot" className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="cobalt">{getPresetLabel(preset)}</Badge>
                <Badge tone="neutral">{commandCountLabel}</Badge>
                <Badge
                  tone={getLengthBadgeTone(
                    snapshotUrlResult.ok ? snapshotUrlResult.length : MAX_SNAPSHOT_URL_CHARS + 1,
                    !snapshotUrlResult.ok,
                  )}
                >
                  {snapshotUrlResult.ok
                    ? `${snapshotUrlResult.length} / ${MAX_SNAPSHOT_URL_CHARS} chars`
                    : `Over ${MAX_SNAPSHOT_URL_CHARS} chars`}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="snapshot-share-url" className="text-xs font-medium text-slate">
                  Shareable snapshot URL
                </label>
                <input
                  id="snapshot-share-url"
                  type="text"
                  readOnly
                  value={snapshotUrlResult.ok ? snapshotUrlResult.url : ''}
                  placeholder="URL exceeds maximum safe length"
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                />
              </div>

              {!snapshotUrlResult.ok ? (
                <Callout
                  tone="danger"
                  title="Snapshot too large"
                  icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                >
                  {snapshotUrlResult.error}
                </Callout>
              ) : null}

              {snapshotCopyState === 'fallback' ? (
                <Callout tone="ochre" title="Clipboard unavailable">
                  Could not write automatically — select and copy the URL above.
                </Callout>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button variant="secondary" onClick={onClose}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  tone="cobalt"
                  disabled={!snapshotUrlResult.ok}
                  onClick={handleCopySnapshot}
                >
                  {snapshotCopyState === 'copied' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Link
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div role="tabpanel" aria-label="Build Team Puzzle" className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="puzzle-title" className="text-xs font-medium text-slate">
                    Puzzle title
                  </label>
                  <input
                    id="puzzle-title"
                    type="text"
                    value={puzzleTitle}
                    onChange={(event) => setPuzzleTitle(event.target.value)}
                    placeholder="e.g. Rescue the release branch"
                    className="w-full rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="puzzle-preset" className="text-xs font-medium text-slate">
                    Starting preset
                  </label>
                  <select
                    id="puzzle-preset"
                    value={puzzlePreset}
                    onChange={(event) => setPuzzlePreset(event.target.value as PresetName)}
                    className="w-full cursor-pointer rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                  >
                    {PRESET_CHOICES.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="puzzle-objective" className="text-xs font-medium text-slate">
                  Objective
                </label>
                <textarea
                  id="puzzle-objective"
                  rows={2}
                  value={puzzleObjective}
                  onChange={(event) => setPuzzleObjective(event.target.value)}
                  placeholder="Describe what your teammate needs to accomplish."
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="puzzle-setup-commands" className="text-xs font-medium text-slate">
                  Setup commands (one per line)
                </label>
                <textarea
                  id="puzzle-setup-commands"
                  rows={3}
                  value={setupCommandsText}
                  onChange={(event) => setSetupCommandsText(event.target.value)}
                  placeholder={'git switch -c feat/start\ntouch src/todo.ts'}
                  className="w-full rounded-lg border border-line bg-canvas px-3 py-2 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="puzzle-goal-rule" className="text-xs font-medium text-slate">
                    Goal rule
                  </label>
                  <select
                    id="puzzle-goal-rule"
                    value={goalType}
                    onChange={(event) => setGoalType(event.target.value as GoalType)}
                    className="w-full cursor-pointer rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                  >
                    {GOAL_OPTIONS.map((option) => (
                      <option key={option.type} value={option.type}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                {goalType === 'branch-exists' || goalType === 'head-branch' ? (
                  <div className="space-y-1">
                    <label htmlFor="puzzle-goal-branch" className="text-xs font-medium text-slate">
                      Branch name
                    </label>
                    <input
                      id="puzzle-goal-branch"
                      type="text"
                      value={goalBranch}
                      onChange={(event) => setGoalBranch(event.target.value)}
                      placeholder="e.g. hotfix/login"
                      className="w-full rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                    />
                  </div>
                ) : goalType === 'tag-exists' ? (
                  <div className="space-y-1">
                    <label htmlFor="puzzle-goal-tag" className="text-xs font-medium text-slate">
                      Tag name
                    </label>
                    <input
                      id="puzzle-goal-tag"
                      type="text"
                      value={goalTag}
                      onChange={(event) => setGoalTag(event.target.value)}
                      placeholder="e.g. v2.0.0"
                      className="w-full rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                    />
                  </div>
                ) : goalType === 'commit-count-min' ? (
                  <div className="space-y-1">
                    <label htmlFor="puzzle-goal-min" className="text-xs font-medium text-slate">
                      Minimum commits
                    </label>
                    <input
                      id="puzzle-goal-min"
                      type="number"
                      min={1}
                      step={1}
                      value={goalMinCommits}
                      onChange={(event) => setGoalMinCommits(event.target.value)}
                      className="w-full rounded-lg border border-line bg-canvas px-3 py-1.5 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1">
                    <p className="text-xs text-slate">
                      Solvers must leave no untracked, modified, staged, or conflicted files.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-line bg-stone/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    {puzzleBuild.ok
                      ? `Goal preview: ${describePuzzleGoal(puzzleBuild.puzzle.goal)}`
                      : 'Complete the required fields to generate a puzzle link'}
                  </span>
                  {puzzleBuild.ok ? (
                    <Badge tone={getLengthBadgeTone(puzzleBuild.urlResult.length, false)}>
                      {puzzleBuild.urlResult.length} / {MAX_SNAPSHOT_URL_CHARS} chars
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Incomplete</Badge>
                  )}
                </div>

                {puzzleBuild.ok ? (
                  <input
                    aria-label="Puzzle URL preview"
                    type="text"
                    readOnly
                    value={puzzleBuild.urlResult.url}
                    className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
                  />
                ) : (
                  <ul className="list-disc space-y-0.5 pl-4 text-xs text-git-danger">
                    {puzzleBuild.errors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>

              {puzzleCopyState === 'fallback' ? (
                <Callout tone="ochre" title="Clipboard unavailable">
                  Could not write automatically — select and copy the puzzle URL above.
                </Callout>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <Button variant="secondary" disabled={!puzzleBuild.ok} onClick={handleCopyPuzzle}>
                  {puzzleCopyState === 'copied' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Puzzle Link
                    </>
                  )}
                </Button>
                <Button
                  variant="primary"
                  tone="main"
                  disabled={!puzzleBuild.ok}
                  onClick={handlePlayPuzzle}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Play Puzzle Now
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
