import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  FolderGit2,
  Lightbulb,
  RotateCcw,
  ScanSearch,
  Target,
} from 'lucide-react';
import {
  Badge,
  Button,
  Callout,
  Card,
  CommitGraph,
  FourZonesBoard,
  GitTerminal,
  GitXRayPanel,
  InteractiveRebaseModal,
  cx,
} from '../../components';
import type { TerminalOutputLine, Tone } from '../../components';
import { InlineCodeText } from '../../components/ui/InlineCodeText';
import {
  applyInteractiveRebase,
  createInitialRepo,
  executeGitCommand,
  resolveConflict,
} from '../../engine';
import type { GitRepoState, InteractiveRebaseStep, VisualEvent } from '../../engine';
import { getLessonBySlug, LESSONS, LESSON_TRACKS } from '../../data/lessons';
import type { Lesson, LessonDifficulty } from '../../data/lessons';

export type LearnViewProps = {
  completedLessonIds: string[];
  onCompleteLesson: (id: string) => void;
  initialLessonSlug?: string;
  onOpenMonorepo?: () => void;
};

const DIFFICULTY_TONE: Record<LessonDifficulty, Tone> = {
  Beginner: 'main',
  Intermediate: 'cobalt',
  Advanced: 'plum',
  'Staff / Big Tech': 'ochre',
};

function buildLessonRepo(lesson: Lesson): GitRepoState {
  let state = createInitialRepo(lesson.preset);
  if (!lesson.setupCommands || lesson.setupCommands.length === 0) return state;
  for (const command of lesson.setupCommands) {
    const result = executeGitCommand(state, command);
    if (!result.error) state = result.state;
  }
  return state;
}

function extractInteractiveRebaseBase(rawCommand: string): string | null {
  const match = /^git\s+rebase\s+(?:-i|--interactive)\s+(\S+)/i.exec(rawCommand.trim());
  return match?.[1] ?? null;
}

export function LearnView({
  completedLessonIds,
  onCompleteLesson,
  initialLessonSlug,
  onOpenMonorepo,
}: LearnViewProps) {
  const initialLesson = useMemo(
    () => (initialLessonSlug ? getLessonBySlug(initialLessonSlug) : undefined) ?? LESSONS[0]!,
    [initialLessonSlug],
  );

  const [activeLessonId, setActiveLessonId] = useState<string>(initialLesson.id);
  const activeIndex = useMemo(
    () => Math.max(0, LESSONS.findIndex((l) => l.id === activeLessonId)),
    [activeLessonId],
  );
  const activeLesson = LESSONS[activeIndex] ?? LESSONS[0]!;
  const prevLesson = activeIndex > 0 ? LESSONS[activeIndex - 1] : undefined;
  const nextLesson = activeIndex < LESSONS.length - 1 ? LESSONS[activeIndex + 1] : undefined;

  const [repoState, setRepoState] = useState<GitRepoState>(() => buildLessonRepo(initialLesson));
  const [outputLines, setOutputLines] = useState<TerminalOutputLine[]>([]);
  const [lastEvent, setLastEvent] = useState<VisualEvent | null>(null);
  const [revealedHints, setRevealedHints] = useState<number>(0);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [isRebaseOpen, setIsRebaseOpen] = useState(false);
  const [rebaseBaseRef, setRebaseBaseRef] = useState<string>(
    initialLesson.interactiveRebaseBase ?? 'main',
  );
  const [solvedInSession, setSolvedInSession] = useState<boolean>(false);
  const [showXRay, setShowXRay] = useState<boolean>(false);

  const nextLineId = useRef(1);
  const reportedCompleted = useRef<Set<string>>(new Set());

  const completedSet = useMemo(() => new Set(completedLessonIds), [completedLessonIds]);
  const completedCount = useMemo(
    () => LESSONS.filter((l) => completedSet.has(l.id)).length,
    [completedSet],
  );

  const appendLines = useCallback(
    (entries: Array<Omit<TerminalOutputLine, 'id'>>) => {
      if (entries.length === 0) return;
      setOutputLines((prev) => [
        ...prev,
        ...entries.map((entry) => ({ ...entry, id: nextLineId.current++ })),
      ]);
    },
    [],
  );

  const loadLesson = useCallback((lesson: Lesson) => {
    setActiveLessonId(lesson.id);
    setRepoState(buildLessonRepo(lesson));
    setOutputLines([]);
    setLastEvent(null);
    setRevealedHints(0);
    setSelectedCommitId(null);
    setIsRebaseOpen(false);
    setRebaseBaseRef(lesson.interactiveRebaseBase ?? 'main');
    setSolvedInSession(false);
    reportedCompleted.current.delete(lesson.id);
  }, []);

  // Keep synced if caller changes initialLessonSlug externally
  useEffect(() => {
    if (!initialLessonSlug) return;
    const target = getLessonBySlug(initialLessonSlug);
    if (target && target.id !== activeLessonId) {
      loadLesson(target);
    }
    // Only react to explicit prop changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLessonSlug]);

  const checkAndNotifyGoal = useCallback(
    (lesson: Lesson, nextState: GitRepoState) => {
      const passed = lesson.checkGoal(nextState);
      if (passed) {
        setSolvedInSession(true);
        if (!reportedCompleted.current.has(lesson.id)) {
          reportedCompleted.current.add(lesson.id);
          onCompleteLesson(lesson.id);
        }
      }
    },
    [onCompleteLesson],
  );

  const handleCommand = useCallback(
    (rawCommand: string) => {
      const result = executeGitCommand(repoState, rawCommand);
      setRepoState(result.state);
      setLastEvent(result.event);

      const lines: Array<Omit<TerminalOutputLine, 'id'>> = [
        { type: 'command', text: rawCommand },
      ];
      if (result.error) {
        lines.push({ type: 'error', text: result.error });
      } else {
        for (const line of result.output) {
          lines.push({ type: 'output', text: line });
        }
      }
      appendLines(lines);

      if (!result.error) {
        const base = extractInteractiveRebaseBase(rawCommand);
        if (base) {
          setRebaseBaseRef(base);
          setIsRebaseOpen(true);
        }
      }

      checkAndNotifyGoal(activeLesson, result.state);
    },
    [activeLesson, appendLines, checkAndNotifyGoal, repoState],
  );

  const handleResolveConflict = useCallback(
    (filePath: string, choice: 'ours' | 'theirs' | 'both') => {
      const result = resolveConflict(repoState, filePath, choice);
      setRepoState(result.state);
      setLastEvent(result.event);
      appendLines([
        {
          type: result.error ? 'error' : 'info',
          text: result.error ?? result.output.join('\n'),
        },
      ]);
      checkAndNotifyGoal(activeLesson, result.state);
    },
    [activeLesson, appendLines, checkAndNotifyGoal, repoState],
  );

  const handleApplyInteractiveRebase = useCallback(
    (plan: InteractiveRebaseStep[]) => {
      const result = applyInteractiveRebase(repoState, rebaseBaseRef, plan);
      setRepoState(result.state);
      setLastEvent(result.event);
      setIsRebaseOpen(false);
      appendLines([
        {
          type: result.error ? 'error' : 'info',
          text: result.error ?? result.output.join('\n'),
        },
      ]);
      checkAndNotifyGoal(activeLesson, result.state);
    },
    [activeLesson, appendLines, checkAndNotifyGoal, rebaseBaseRef, repoState],
  );

  const handleReset = useCallback(() => {
    loadLesson(activeLesson);
  }, [activeLesson, loadLesson]);

  const handleRevealHint = useCallback(() => {
    setRevealedHints((prev) => Math.min(activeLesson.hints.length, prev + 1));
  }, [activeLesson.hints.length]);

  const isCompleted = completedSet.has(activeLesson.id);
  const progressPct = Math.round((completedCount / LESSONS.length) * 100);

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[290px_minmax(0,1fr)] lg:px-6">
      {/* Track-grouped curriculum sidebar */}
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Card padding="sm" className="overflow-hidden">
          <div className="border-b border-line px-2 pb-3 pt-1">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate">
                Curriculum
              </h2>
              <span className="font-mono text-xs font-medium text-git-main">
                {completedCount} / {LESSONS.length}
              </span>
            </div>
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone"
              role="progressbar"
              aria-valuenow={completedCount}
              aria-valuemin={0}
              aria-valuemax={LESSONS.length}
              aria-label="Curriculum completion"
            >
              <div
                className="h-full rounded-full bg-git-main transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <nav
            aria-label="Guided labs"
            className="mt-2 max-h-[calc(100vh-14rem)] space-y-4 overflow-y-auto px-1 pb-2"
          >
            {LESSON_TRACKS.map((track) => {
              const trackLessons = LESSONS.filter((l) => l.track === track.id);
              const trackDone = trackLessons.filter((l) => completedSet.has(l.id)).length;
              return (
                <div key={track.id} className="space-y-1">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                      {track.label}
                    </span>
                    <span className="font-mono text-[10px] text-muted">
                      {trackDone}/{trackLessons.length}
                    </span>
                  </div>
                  <ul className="space-y-0.5">
                    {trackLessons.map((lesson) => {
                      const active = lesson.id === activeLesson.id;
                      const done = completedSet.has(lesson.id);
                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            onClick={() => loadLesson(lesson)}
                            aria-current={active ? 'page' : undefined}
                            aria-label={`Lab ${lesson.number}: ${lesson.title}`}
                            className={cx(
                              'flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors',
                              'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-main/40',
                              active
                                ? 'bg-stone text-ink ring-1 ring-line'
                                : 'text-slate hover:bg-stone/60 hover:text-ink',
                            )}
                          >
                            {done ? (
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-git-main"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className={cx(
                                  'mt-0.5 h-4 w-4 shrink-0',
                                  active ? 'text-ink' : 'text-muted/60',
                                )}
                                aria-hidden="true"
                              />
                            )}
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium leading-snug">
                                <span className="mr-1 font-mono text-[10px] text-muted">
                                  {String(lesson.number).padStart(2, '0')}
                                </span>
                                {lesson.title}
                              </span>
                              <span className="mt-1 flex items-center gap-1.5">
                                <Badge tone={DIFFICULTY_TONE[lesson.difficulty]}>
                                  {lesson.difficulty}
                                </Badge>
                                <span className="text-[10px] text-muted">
                                  {lesson.estimatedMinutes}m
                                </span>
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>

          {onOpenMonorepo ? (
            <div className="mt-2 border-t border-line px-1 pt-2">
              <button
                type="button"
                onClick={onOpenMonorepo}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-line bg-stone/50 px-2.5 py-2 text-left text-xs font-medium text-ink transition-colors hover:border-git-ochre/40 hover:bg-git-ochre-soft/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-git-ochre/40"
              >
                <span className="flex items-center gap-2">
                  <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-git-ochre" aria-hidden="true" />
                  Monorepo Scaling Track
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </Card>
      </aside>

      {/* Main lab workspace */}
      <section aria-label="Lab workspace" className="min-w-0 space-y-5">
        {/* Editorial concept card */}
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Lab {String(activeLesson.number).padStart(2, '0')}</Badge>
                <Badge tone={DIFFICULTY_TONE[activeLesson.difficulty]}>
                  {activeLesson.difficulty}
                </Badge>
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeLesson.estimatedMinutes} min
                </span>
                {isCompleted ? <Badge tone="main">Completed</Badge> : null}
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-ink">
                {activeLesson.title}
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-slate">
                <InlineCodeText text={activeLesson.summary} />
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Lab
              </Button>
              {prevLesson ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => loadLesson(prevLesson)}
                  aria-label="Previous Lab"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </Button>
              ) : null}
              {nextLesson ? (
                <Button
                  variant="primary"
                  size="sm"
                  tone="main"
                  onClick={() => loadLesson(nextLesson)}
                >
                  Next Lab
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </div>

          {solvedInSession ? (
            <Callout tone="main" title="Lab Complete">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm leading-relaxed">
                  <InlineCodeText text={activeLesson.successMessage} />
                </p>
                {nextLesson ? (
                  <Button
                    variant="primary"
                    size="sm"
                    tone="main"
                    onClick={() => loadLesson(nextLesson)}
                  >
                    Continue to Lab {nextLesson.number}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </Callout>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Callout tone="cobalt" title="Mental Model">
              <p className="text-sm leading-relaxed">
                <InlineCodeText text={activeLesson.mentalModel} />
              </p>
            </Callout>
            <Callout tone="ochre" title="How Big Tech Does It">
              <div className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-git-ochre" aria-hidden="true" />
                <p className="text-sm leading-relaxed">
                  <InlineCodeText text={activeLesson.bigTechNote} />
                </p>
              </div>
            </Callout>
          </div>

          <Callout tone="main" title="Objective">
            <div className="flex items-start gap-2">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-git-main" aria-hidden="true" />
              <p className="text-sm font-medium leading-relaxed text-ink">
                <InlineCodeText text={activeLesson.objective} />
              </p>
            </div>
          </Callout>

          {/* Progressive hints */}
          <div className="rounded-lg border border-line bg-stone/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Lightbulb className="h-3.5 w-3.5 text-git-ochre" aria-hidden="true" />
                Hints ({revealedHints}/{activeLesson.hints.length})
              </div>
              {revealedHints < activeLesson.hints.length ? (
                <Button variant="secondary" size="sm" onClick={handleRevealHint}>
                  {revealedHints === 0 ? 'Show Hint' : 'Next Hint'}
                </Button>
              ) : null}
            </div>
            {revealedHints > 0 ? (
              <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate">
                {activeLesson.hints.slice(0, revealedHints).map((hint, index) => (
                  <li key={hint} className="rounded-md border border-line bg-surface px-3 py-2">
                    <span className="mr-1.5 font-semibold text-ink">Hint {index + 1}:</span>
                    <InlineCodeText text={hint} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-1.5 text-xs text-muted">
                Stuck? Reveal progressive hints one step at a time without spoiling the whole lab.
              </p>
            )}
          </div>
        </Card>

        {/* Live DAG + X-Ray toggle + Four Zones + Terminal */}
        <div className="flex items-center justify-end">
          <Button
            variant={showXRay ? 'primary' : 'secondary'}
            size="sm"
            tone={showXRay ? 'plum' : undefined}
            aria-pressed={showXRay}
            onClick={() => setShowXRay((prev) => !prev)}
          >
            <ScanSearch className="h-3.5 w-3.5" aria-hidden="true" />
            X-Ray Internals
          </Button>
        </div>

        <CommitGraph
          state={repoState}
          title="Live Commit DAG"
          selectedCommitId={selectedCommitId}
          onSelectCommit={setSelectedCommitId}
        />

        {showXRay ? (
          <GitXRayPanel
            state={repoState}
            selectedCommitId={selectedCommitId}
            onSelectCommit={setSelectedCommitId}
          />
        ) : null}

        <FourZonesBoard state={repoState} />

        <GitTerminal
          state={repoState}
          onCommand={handleCommand}
          onResolveConflict={handleResolveConflict}
          onOpenInteractiveRebase={() => {
            setRebaseBaseRef(activeLesson.interactiveRebaseBase ?? 'main');
            setIsRebaseOpen(true);
          }}
          outputLines={outputLines}
          lastEvent={lastEvent}
          suggestions={activeLesson.suggestedCommands}
          placeholder={`Try: ${activeLesson.suggestedCommands[0] ?? 'git status'}`}
        />

        <InteractiveRebaseModal
          isOpen={isRebaseOpen}
          state={repoState}
          baseRef={rebaseBaseRef}
          onApply={handleApplyInteractiveRebase}
          onClose={() => setIsRebaseOpen(false)}
        />
      </section>
    </div>
  );
}
