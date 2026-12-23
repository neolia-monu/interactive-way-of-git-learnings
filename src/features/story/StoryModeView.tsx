import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Eye,
  Flag,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { Badge, Button, Callout, Card, CommitGraph, GitTerminal, cx } from '../../components';
import type { TerminalOutputLine, Tone } from '../../components';
import { InlineCodeText } from '../../components/ui/InlineCodeText';
import { executeGitCommand, resolveConflict } from '../../engine';
import type { GitRepoState, VisualEvent } from '../../engine';
import { DEVELOPER_PALETTE, STORIES, getStoryBySlug } from '../../data/stories';
import type {
  ActiveActor,
  CiStatus,
  DeveloperId,
  StoryChapter,
  StoryDeveloperState,
  StoryStep,
} from '../../data/stories';

export interface StoryModeViewProps {
  completedStoryIds: string[];
  onCompleteStory: (id: string) => void;
  initialStorySlug?: string;
}

const DEV_TONES: Record<DeveloperId | 'remote', Tone> = {
  maya: 'cobalt',
  leo: 'ochre',
  priya: 'plum',
  remote: 'main',
};

const DEV_COLOR_VARS: Record<DeveloperId | 'remote', string> = {
  maya: 'var(--color-git-cobalt)',
  leo: 'var(--color-git-ochre)',
  priya: 'var(--color-git-plum)',
  remote: 'var(--color-git-main)',
};

const DEV_RING_CLASSES: Record<DeveloperId, string> = {
  maya: 'ring-git-cobalt/40',
  leo: 'ring-git-ochre/40',
  priya: 'ring-git-plum/40',
};

const CI_META: Record<CiStatus, { label: string; tone: Tone }> = {
  idle: { label: 'CI Idle', tone: 'neutral' },
  running: { label: 'CI Waiting', tone: 'cobalt' },
  passing: { label: 'CI Passing', tone: 'main' },
  failing: { label: 'CI Failing', tone: 'danger' },
  conflict: { label: 'Merge Conflict', tone: 'danger' },
};

const DIFFICULTY_TONES: Record<StoryChapter['difficulty'], Tone> = {
  Core: 'main',
  Intermediate: 'cobalt',
  Advanced: 'ochre',
  'Google-Scale': 'plum',
};

function cloneRepo(state: GitRepoState): GitRepoState {
  return JSON.parse(JSON.stringify(state)) as GitRepoState;
}

function getActorLabel(activeDev: ActiveActor): { label: string; tone: Tone } {
  if (activeDev === 'all') return { label: 'All Developers', tone: 'neutral' };
  if (activeDev === 'remote') return { label: 'Remote origin / CI', tone: 'main' };
  return { label: DEVELOPER_PALETTE[activeDev].name, tone: DEV_TONES[activeDev] };
}

function summarizeFiles(state: GitRepoState): {
  clean: number;
  modified: number;
  staged: number;
  untracked: number;
  conflicted: number;
  dirtyNames: string[];
} {
  let clean = 0;
  let modified = 0;
  let staged = 0;
  let untracked = 0;
  let conflicted = 0;
  const dirtyNames: string[] = [];

  for (const [path, file] of Object.entries(state.workingTree).sort(([a], [b]) => a.localeCompare(b))) {
    if (file.status === 'clean') clean += 1;
    else {
      dirtyNames.push(path);
      if (file.status === 'modified') modified += 1;
      else if (file.status === 'staged') staged += 1;
      else if (file.status === 'untracked') untracked += 1;
      else if (file.status === 'conflicted') conflicted += 1;
    }
  }

  return { clean, modified, staged, untracked, conflicted, dirtyNames };
}

interface DeveloperCardProps {
  dev: StoryDeveloperState;
  liveState: GitRepoState;
  isActive: boolean;
  isCheckpointTarget: boolean;
  checkpointSolved: boolean;
  lastRunCommand?: string;
}

function DeveloperCard({
  dev,
  liveState,
  isActive,
  isCheckpointTarget,
  checkpointSolved,
  lastRunCommand,
}: DeveloperCardProps) {
  const files = useMemo(() => summarizeFiles(liveState), [liveState]);
  const branchLabel =
    liveState.head.type === 'branch' ? liveState.head.ref : `detached ${liveState.head.commitId.slice(0, 7)}`;
  const displayedCmd = lastRunCommand ?? dev.lastCommand;

  return (
    <Card
      padding="none"
      className={cx(
        'flex min-w-0 flex-col overflow-hidden transition-all',
        isActive ? cx('ring-2 ring-offset-2 ring-offset-canvas', DEV_RING_CLASSES[dev.id]) : 'opacity-95',
      )}
    >
      <div
        data-testid={`dev-card-${dev.id}`}
        className="flex min-w-0 flex-1 flex-col"
        style={{
          borderTop: `4px solid ${DEV_COLOR_VARS[dev.id]}`,
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line/80 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: DEV_COLOR_VARS[dev.id] }}
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-ink">{dev.name}</h3>
              {isCheckpointTarget ? (
                <Badge tone={checkpointSolved ? 'main' : DEV_TONES[dev.id]}>
                  {checkpointSolved ? 'Solved' : 'Your Turn'}
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-muted">{dev.role}</p>
          </div>
          <Badge tone={DEV_TONES[dev.id]}>{branchLabel}</Badge>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 border-b border-line/60 bg-stone/40 px-3.5 py-1.5 text-[11px]">
          <span className="font-medium text-slate">{dev.statusLabel}</span>
          {displayedCmd ? (
            <code className="ml-auto min-w-0 max-w-full truncate rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink">
              $ {displayedCmd}
            </code>
          ) : null}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto p-3 [scrollbar-width:thin]">
          <CommitGraph state={liveState} compact />
        </div>

        <div className="min-w-0 border-t border-line/70 bg-stone/30 px-3.5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {files.conflicted > 0 ? <Badge tone="danger">{files.conflicted} conflicted</Badge> : null}
            {files.staged > 0 ? <Badge tone="main">{files.staged} staged</Badge> : null}
            {files.modified > 0 ? <Badge tone="ochre">{files.modified} modified</Badge> : null}
            {files.untracked > 0 ? <Badge tone="neutral">{files.untracked} untracked</Badge> : null}
            {files.dirtyNames.length === 0 ? (
              <span className="text-muted">Working tree clean ({files.clean} tracked)</span>
            ) : (
              <span className="min-w-0 break-words font-mono text-[10px] text-slate">{files.dirtyNames.join(', ')}</span>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

interface RemoteCiCardProps {
  step: StoryStep;
  isActive: boolean;
}

function RemoteCiCard({ step, isActive }: RemoteCiCardProps) {
  const ci = CI_META[step.ciStatus];
  return (
    <Card
      padding="none"
      tone={step.ciStatus === 'failing' || step.ciStatus === 'conflict' ? 'danger' : 'main'}
      className={cx(
        'flex min-w-0 flex-col overflow-hidden transition-all',
        isActive ? 'ring-2 ring-git-main/40 ring-offset-2 ring-offset-canvas' : undefined,
      )}
    >
      <div
        data-testid="remote-ci-card"
        className="flex min-w-0 flex-1 flex-col"
        style={{ borderTop: '4px solid var(--color-git-main)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line/80 px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-git-main" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-ink">Remote origin &amp; CI</h3>
            </div>
            <p className="mt-0.5 text-[11px] text-muted">Shared source of truth &amp; check gate</p>
          </div>
          <Badge tone={ci.tone}>{ci.label}</Badge>
        </div>

        <div
          className={cx(
            'border-b border-line/60 px-3.5 py-1.5 text-[11px] font-medium',
            step.ciStatus === 'failing' || step.ciStatus === 'conflict'
              ? 'bg-git-danger-soft text-git-danger'
              : step.ciStatus === 'passing'
                ? 'bg-git-main-soft text-git-main'
                : 'bg-stone/40 text-slate',
          )}
        >
          {step.ciNote}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto p-3 [scrollbar-width:thin]">
          <CommitGraph state={step.remoteState} compact />
        </div>
      </div>
    </Card>
  );
}

export function StoryModeView({ completedStoryIds, onCompleteStory, initialStorySlug }: StoryModeViewProps) {
  const defaultStory = getStoryBySlug(initialStorySlug ?? '') ?? STORIES[0]!;
  const [selectedSlug, setSelectedSlug] = useState<string>(defaultStory.slug);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showHint, setShowHint] = useState<boolean>(false);

  const [sandboxState, setSandboxState] = useState<GitRepoState | null>(null);
  const [outputLines, setOutputLines] = useState<TerminalOutputLine[]>([]);
  const [lastEvent, setLastEvent] = useState<VisualEvent | null>(null);
  const [solvedStepIds, setSolvedStepIds] = useState<Record<string, boolean>>({});
  const [lastRunCommand, setLastRunCommand] = useState<string | undefined>(undefined);
  const nextLineIdRef = useRef<number>(1);
  const completedRef = useRef<Set<string>>(new Set(completedStoryIds));

  useEffect(() => {
    for (const id of completedStoryIds) completedRef.current.add(id);
  }, [completedStoryIds]);

  const story = getStoryBySlug(selectedSlug) ?? STORIES[0]!;
  const safeStepIndex = Math.min(stepIndex, story.steps.length - 1);
  const step = story.steps[safeStepIndex]!;
  const checkpoint = step.checkpoint;
  const isFinalStep = safeStepIndex === story.steps.length - 1;
  const isCheckpointSolved = Boolean(solvedStepIds[step.id]);

  // Reset sandbox whenever story or step changes.
  useEffect(() => {
    setShowHint(false);
    setLastEvent(null);
    setLastRunCommand(undefined);
    if (checkpoint) {
      const targetDev = step.developers.find((d) => d.id === checkpoint.developerId);
      setSandboxState(targetDev ? cloneRepo(targetDev.state) : null);
      setOutputLines([
        {
          id: nextLineIdRef.current++,
          type: 'info',
          text: `Checkpoint active for ${DEVELOPER_PALETTE[checkpoint.developerId].name}. Run commands below to solve it.`,
        },
      ]);
    } else {
      setSandboxState(null);
      setOutputLines([]);
    }
  }, [story.slug, step.id, checkpoint, step.developers]);

  // Notify parent when chapter completes on the final step (if no unsolved checkpoint blocks it).
  useEffect(() => {
    if (!isFinalStep) return;
    if (checkpoint && !isCheckpointSolved) return;
    if (!completedRef.current.has(story.slug)) {
      completedRef.current.add(story.slug);
      onCompleteStory(story.slug);
    }
  }, [isFinalStep, checkpoint, isCheckpointSolved, story.slug, onCompleteStory]);

  // Playback timer: advances gently, pausing at unsolved checkpoints or the end.
  useEffect(() => {
    if (!isPlaying) return;
    if (isFinalStep || (checkpoint && !isCheckpointSolved)) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        const next = Math.min(prev + 1, story.steps.length - 1);
        if (next === prev) setIsPlaying(false);
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPlaying, isFinalStep, checkpoint, isCheckpointSolved, story.steps.length]);

  const appendLines = useCallback((entries: Array<{ type: TerminalOutputLine['type']; text: string }>) => {
    setOutputLines((prev) => [
      ...prev,
      ...entries.map((entry) => ({
        id: nextLineIdRef.current++,
        type: entry.type,
        text: entry.text,
      })),
    ]);
  }, []);

  const handleSelectStory = (slug: string) => {
    setSelectedSlug(slug);
    setStepIndex(0);
    setIsPlaying(false);
  };

  const handleResetStory = () => {
    setStepIndex(0);
    setIsPlaying(false);
    setShowHint(false);
    if (checkpoint) {
      const targetDev = step.developers.find((d) => d.id === checkpoint.developerId);
      if (targetDev) setSandboxState(cloneRepo(targetDev.state));
    }
  };

  const handleResetCheckpoint = () => {
    if (!checkpoint) return;
    const targetDev = step.developers.find((d) => d.id === checkpoint.developerId);
    if (!targetDev) return;
    setSandboxState(cloneRepo(targetDev.state));
    setLastEvent(null);
    setLastRunCommand(undefined);
    setSolvedStepIds((prev) => {
      const next = { ...prev };
      delete next[step.id];
      return next;
    });
    setOutputLines([
      {
        id: nextLineIdRef.current++,
        type: 'info',
        text: 'Checkpoint reset to initial snapshot.',
      },
    ]);
  };

  const applyResult = (rawLabel: string, result: ReturnType<typeof executeGitCommand>) => {
    setSandboxState(result.state);
    setLastEvent(result.event);
    setLastRunCommand(rawLabel);

    const lines: Array<{ type: TerminalOutputLine['type']; text: string }> = [
      { type: 'command', text: rawLabel },
    ];
    for (const line of result.output) {
      lines.push({ type: 'output', text: line });
    }
    if (result.error) {
      lines.push({ type: 'error', text: result.error });
    }
    if (checkpoint && checkpoint.checkSolved(result.state)) {
      setSolvedStepIds((prev) => ({ ...prev, [step.id]: true }));
      lines.push({ type: 'info', text: `✓ ${checkpoint.successMessage.replace(/`/g, '')}` });
    }
    appendLines(lines);
  };

  const handleCommand = (cmd: string) => {
    if (!sandboxState) return;
    applyResult(cmd, executeGitCommand(sandboxState, cmd));
  };

  const handleResolveConflict = (path: string, choice: 'ours' | 'theirs' | 'both') => {
    if (!sandboxState) return;
    applyResult(`git resolve ${path} --${choice}`, resolveConflict(sandboxState, path, choice));
  };

  const actor = getActorLabel(step.activeDev);
  const currentStoryIndex = STORIES.findIndex((s) => s.slug === story.slug);
  const nextStory = currentStoryIndex >= 0 && currentStoryIndex < STORIES.length - 1 ? STORIES[currentStoryIndex + 1] : null;
  const isThreeDev = step.developers.length === 3;
  const isStoryCompleted = completedStoryIds.includes(story.slug) || completedRef.current.has(story.slug);

  return (
    <div className="space-y-5">
      {/* Page heading */}
      <header className="space-y-1">
        <p className="text-[11px] font-semibold tracking-[0.08em] uppercase text-muted">
          Multi-Developer Scenarios
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Story Mode</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate">
          Step through realistic team collaboration workflows — race conditions, conflicts, merge
          queues, and release trains — with live checkpoints.
        </p>
      </header>

      {/* Chapter selector bar */}
      <div
        className="flex flex-wrap items-stretch gap-2.5"
        role="group"
        aria-label="Story chapters"
      >
        {STORIES.map((chapter) => {
          const selected = chapter.slug === story.slug;
          const completed = completedStoryIds.includes(chapter.slug);
          return (
            <button
              key={chapter.slug}
              type="button"
              aria-pressed={selected}
              onClick={() => handleSelectStory(chapter.slug)}
              className={cx(
                'flex min-w-[200px] flex-1 cursor-pointer flex-col justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40',
                selected
                  ? 'border-ink bg-surface shadow-sm'
                  : 'border-line bg-stone/40 hover:border-slate/40 hover:bg-surface',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-ink">{chapter.title}</span>
                {completed ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-git-main" aria-hidden="true" />
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Badge tone={DIFFICULTY_TONES[chapter.difficulty]}>{chapter.difficulty}</Badge>
                  <span className="text-[10px] text-muted">{chapter.estimatedMinutes}m</span>
                  {completed ? <span className="text-[10px] font-medium text-git-main">Completed</span> : null}
                </div>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {chapter.developers.map((d) => (
                    <span
                      key={d.id}
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: DEV_COLOR_VARS[d.id] }}
                      title={d.name}
                    />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Chapter header + playback controls */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={DIFFICULTY_TONES[story.difficulty]}>{story.difficulty}</Badge>
              <Badge tone="neutral">{story.developers.length} engineers</Badge>
              {isStoryCompleted ? <Badge tone="main">Chapter Completed</Badge> : null}
            </div>
            <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-ink">{story.title}</h2>
            <p className="mt-0.5 text-sm text-slate">{story.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              aria-label="Previous step"
              disabled={safeStepIndex === 0}
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((prev) => Math.max(0, prev - 1));
              }}
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </Button>
            <Button
              size="sm"
              variant={isPlaying ? 'secondary' : 'primary'}
              aria-label={isPlaying ? 'Pause story' : 'Play story'}
              onClick={() => setIsPlaying((prev) => !prev)}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Play
                </>
              )}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              aria-label="Next step"
              disabled={isFinalStep}
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((prev) => Math.min(story.steps.length - 1, prev + 1));
              }}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Reset story"
              onClick={handleResetStory}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>

        {/* Step progress dots */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Story step progress">
            {story.steps.map((s, idx) => {
              const isCurrent = idx === safeStepIndex;
              const isPast = idx < safeStepIndex;
              const hasCp = Boolean(s.checkpoint);
              const cpDone = Boolean(solvedStepIds[s.id]);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex(idx);
                  }}
                  className={cx(
                    'flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40',
                    isCurrent
                      ? 'border-ink bg-ink text-surface'
                      : hasCp && cpDone
                        ? 'border-git-main/40 bg-git-main-soft text-git-main'
                        : hasCp
                          ? 'border-git-ochre/40 bg-git-ochre-soft text-git-ochre'
                          : isPast
                            ? 'border-line bg-stone text-ink'
                            : 'border-line bg-surface text-muted hover:text-ink',
                  )}
                >
                  {hasCp ? <Flag className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                  <span>{idx + 1}</span>
                </button>
              );
            })}
          </div>
          <span className="text-xs font-medium text-muted">
            Step {safeStepIndex + 1} of {story.steps.length}
          </span>
        </div>
      </Card>

      {/* Narration + What to Watch Out For */}
      <Card padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={actor.tone}>{actor.label}</Badge>
          {checkpoint ? (
            <Badge tone={isCheckpointSolved ? 'main' : 'ochre'}>
              {isCheckpointSolved ? 'Checkpoint Solved' : 'Interactive Checkpoint'}
            </Badge>
          ) : null}
          <h3 className="text-base font-semibold text-ink">{step.title}</h3>
        </div>
        <p className="text-sm leading-relaxed text-slate">
          <InlineCodeText text={step.narration} />
        </p>
        <Callout
          title="What to Watch Out For"
          tone={step.ciStatus === 'failing' || step.ciStatus === 'conflict' ? 'danger' : 'ochre'}
          icon={
            step.ciStatus === 'failing' || step.ciStatus === 'conflict' ? (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )
          }
        >
          <InlineCodeText text={step.whatToWatch} />
        </Callout>
      </Card>

      {/* Split-pane Developer Cards + Central Remote / CI Gate */}
      {isThreeDev ? (
        <div className="space-y-4">
          <RemoteCiCard step={step} isActive={step.activeDev === 'remote' || step.activeDev === 'all'} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {step.developers.map((dev) => {
              const isTarget = checkpoint?.developerId === dev.id;
              return (
                <DeveloperCard
                  key={dev.id}
                  dev={dev}
                  liveState={isTarget && sandboxState ? sandboxState : dev.state}
                  isActive={step.activeDev === dev.id || step.activeDev === 'all'}
                  isCheckpointTarget={isTarget}
                  checkpointSolved={isTarget && isCheckpointSolved}
                  lastRunCommand={isTarget ? lastRunCommand : undefined}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {step.developers[0] ? (
            <DeveloperCard
              dev={step.developers[0]}
              liveState={
                checkpoint?.developerId === step.developers[0].id && sandboxState
                  ? sandboxState
                  : step.developers[0].state
              }
              isActive={step.activeDev === step.developers[0].id || step.activeDev === 'all'}
              isCheckpointTarget={checkpoint?.developerId === step.developers[0].id}
              checkpointSolved={checkpoint?.developerId === step.developers[0].id && isCheckpointSolved}
              lastRunCommand={checkpoint?.developerId === step.developers[0].id ? lastRunCommand : undefined}
            />
          ) : null}
          <RemoteCiCard step={step} isActive={step.activeDev === 'remote' || step.activeDev === 'all'} />
          {step.developers[1] ? (
            <DeveloperCard
              dev={step.developers[1]}
              liveState={
                checkpoint?.developerId === step.developers[1].id && sandboxState
                  ? sandboxState
                  : step.developers[1].state
              }
              isActive={step.activeDev === step.developers[1].id || step.activeDev === 'all'}
              isCheckpointTarget={checkpoint?.developerId === step.developers[1].id}
              checkpointSolved={checkpoint?.developerId === step.developers[1].id && isCheckpointSolved}
              lastRunCommand={checkpoint?.developerId === step.developers[1].id ? lastRunCommand : undefined}
            />
          ) : null}
        </div>
      )}

      {/* Embedded interactive checkpoint terminal */}
      {checkpoint && sandboxState ? (
        <Card padding="md" tone={isCheckpointSolved ? 'main' : DEV_TONES[checkpoint.developerId]} className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-ink" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">
                  Interactive Checkpoint — {DEVELOPER_PALETTE[checkpoint.developerId].name}&apos;s Terminal
                </h3>
                {isCheckpointSolved ? <Badge tone="main">Solved</Badge> : null}
              </div>
              <p className="mt-1 text-sm text-slate">
                <InlineCodeText text={checkpoint.prompt} />
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowHint((prev) => !prev)}>
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {showHint ? 'Hide hint' : 'Show hint'}
              </Button>
              <Button size="sm" variant="ghost" onClick={handleResetCheckpoint}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset checkpoint
              </Button>
            </div>
          </div>

          {showHint ? (
            <Callout title="Hint" tone="cobalt">
              <InlineCodeText text={checkpoint.hint} />
            </Callout>
          ) : null}

          {isCheckpointSolved ? (
            <Callout
              title="Checkpoint Solved"
              tone="main"
              icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            >
              <InlineCodeText text={checkpoint.successMessage} />
            </Callout>
          ) : null}

          <GitTerminal
            state={sandboxState}
            onCommand={handleCommand}
            onResolveConflict={handleResolveConflict}
            outputLines={outputLines}
            lastEvent={lastEvent}
            suggestions={checkpoint.suggestedCommands}
            placeholder={`Run git command as ${DEVELOPER_PALETTE[checkpoint.developerId].name}...`}
          />
        </Card>
      ) : null}

      {/* Chapter completion CTA */}
      {isFinalStep && (!checkpoint || isCheckpointSolved) && nextStory ? (
        <Card padding="md" tone="main" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-git-main" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-ink">Chapter complete!</p>
              <p className="text-xs text-slate">Up next: {nextStory.title}</p>
            </div>
          </div>
          <Button variant="primary" tone="main" onClick={() => handleSelectStory(nextStory.slug)}>
            Next Chapter
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
