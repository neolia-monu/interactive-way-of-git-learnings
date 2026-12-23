import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { Badge, Button, Callout, Card, CommitGraph, GitTerminal, cx } from '../../components';
import type { TerminalOutputLine, Tone } from '../../components';
import { InlineCodeText } from '../../components/ui/InlineCodeText';
import { INCIDENT_DRILLS, buildDrillInitialState } from '../../data/drills';
import type { IncidentDrill } from '../../data/drills';
import { executeGitCommand, resolveConflict } from '../../engine';
import type { GitRepoState, VisualEvent } from '../../engine';

export type IncidentDrillsViewProps = {
  completedDrillIds?: string[];
  onCompleteDrill?: (id: string) => void;
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatSlaCompact(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function severityTone(severity: IncidentDrill['severity']): Tone {
  return severity === 'P0' ? 'danger' : 'ochre';
}

export function IncidentDrillsView({
  completedDrillIds = [],
  onCompleteDrill,
}: IncidentDrillsViewProps) {
  const [activeDrillId, setActiveDrillId] = useState<string>(INCIDENT_DRILLS[0]!.id);
  const activeDrill = useMemo(
    () => INCIDENT_DRILLS.find((d) => d.id === activeDrillId) ?? INCIDENT_DRILLS[0]!,
    [activeDrillId],
  );

  const [repoState, setRepoState] = useState<GitRepoState>(() => buildDrillInitialState(activeDrill));
  const [outputLines, setOutputLines] = useState<TerminalOutputLine[]>([]);
  const [lastEvent, setLastEvent] = useState<VisualEvent | null>(null);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [hintsShown, setHintsShown] = useState(0);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isResolved, setIsResolved] = useState(false);
  const [resolvedSeconds, setResolvedSeconds] = useState<number | null>(null);
  const [sessionCompletedIds, setSessionCompletedIds] = useState<string[]>([]);

  const nextLineId = useRef(1);
  const completedRef = useRef(false);

  const completedSet = useMemo(() => {
    const next = new Set(completedDrillIds);
    for (const id of sessionCompletedIds) next.add(id);
    return next;
  }, [completedDrillIds, sessionCompletedIds]);

  useEffect(() => {
    if (!isRunning || isResolved) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, isResolved]);

  const appendLines = useCallback((entries: Array<Omit<TerminalOutputLine, 'id'>>) => {
    if (entries.length === 0) return;
    setOutputLines((prev) => [
      ...prev,
      ...entries.map((entry) => ({ ...entry, id: nextLineId.current++ })),
    ]);
  }, []);

  const resetDrill = useCallback((drill: IncidentDrill) => {
    setActiveDrillId(drill.id);
    setRepoState(buildDrillInitialState(drill));
    setOutputLines([]);
    setLastEvent(null);
    setSelectedCommitId(null);
    setHintsShown(0);
    setElapsedSeconds(0);
    setIsRunning(false);
    setIsResolved(false);
    setResolvedSeconds(null);
    completedRef.current = false;
  }, []);

  const markResolvedIfPassing = useCallback(
    (nextState: GitRepoState) => {
      if (completedRef.current) return;
      if (activeDrill.checkResolved(nextState)) {
        completedRef.current = true;
        setIsResolved(true);
        setIsRunning(false);
        setResolvedSeconds(elapsedSeconds);
        setSessionCompletedIds((prev) =>
          prev.includes(activeDrill.id) ? prev : [...prev, activeDrill.id],
        );
        onCompleteDrill?.(activeDrill.id);
      }
    },
    [activeDrill, elapsedSeconds, onCompleteDrill],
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
        markResolvedIfPassing(result.state);
      }
    },
    [appendLines, markResolvedIfPassing, repoState],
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
      if (!result.error) {
        markResolvedIfPassing(result.state);
      }
    },
    [appendLines, markResolvedIfPassing, repoState],
  );

  const handleRevealHint = () => {
    setHintsShown((prev) => Math.min(activeDrill.hints.length, prev + 1));
  };

  const remainingSeconds = Math.max(0, activeDrill.slaSeconds - elapsedSeconds);
  const isNearSla = !isResolved && (remainingSeconds <= 30 || elapsedSeconds >= Math.floor(activeDrill.slaSeconds * 0.75));
  const finalElapsed = resolvedSeconds ?? elapsedSeconds;
  const metSla = finalElapsed <= activeDrill.slaSeconds;

  const activeIndex = INCIDENT_DRILLS.findIndex((d) => d.id === activeDrill.id);
  const nextDrill = INCIDENT_DRILLS[(activeIndex + 1) % INCIDENT_DRILLS.length];

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 lg:px-6">
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="danger">
                <Siren className="h-3 w-3" aria-hidden="true" />
                On-Call Simulator
              </Badge>
              <span className="font-mono text-xs text-muted">
                {completedSet.size} / {INCIDENT_DRILLS.length} resolved
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Incident Fire-Drills</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate">
              Practice calm, high-stakes production recovery against a gentle SLA timer — safe
              reverts, unpushed secret cleanup, binary-search bisecting, and fix-forward release
              hotfixes.
            </p>
          </div>
        </div>

        <section
          aria-label="Select an incident drill"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {INCIDENT_DRILLS.map((drill) => {
            const isSelected = drill.id === activeDrill.id;
            const isDone = completedSet.has(drill.id);
            return (
              <button
                key={drill.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => resetDrill(drill)}
                className={cx(
                  'flex cursor-pointer flex-col gap-2 rounded-xl border p-3.5 text-left transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40',
                  isSelected
                    ? 'border-git-cobalt bg-git-cobalt-soft/45'
                    : 'border-line bg-surface hover:bg-stone/70',
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={severityTone(drill.severity)}>{drill.severity}</Badge>
                    <span className="font-mono text-[11px] text-muted">
                      SLA {formatSlaCompact(drill.slaSeconds)}
                    </span>
                  </div>
                  {isDone ? (
                    <span
                      data-testid="drill-completed-check"
                      aria-label="Completed"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-git-main-soft text-git-main"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  ) : null}
                </div>
                <span className="text-sm font-semibold leading-snug text-ink">{drill.title}</span>
                <span className="font-mono text-[11px] text-slate">{drill.service}</span>
              </button>
            );
          })}
        </section>
      </Card>

      {/* Incident Pager Banner */}
      <section
        aria-label="Incident pager banner"
        className={cx(
          'rounded-xl border p-4 transition-colors',
          isResolved
            ? 'border-git-main/30 bg-git-main-soft/60'
            : isNearSla
              ? 'border-git-ochre/35 bg-git-ochre-soft/70'
              : 'border-line bg-surface',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={isResolved ? 'main' : severityTone(activeDrill.severity)}>
                {isResolved ? 'Resolved' : activeDrill.severity}
              </Badge>
              <Badge tone="neutral">{activeDrill.service}</Badge>
              <span className="font-mono text-xs text-muted">
                Target SLA {formatSlaCompact(activeDrill.slaSeconds)}
              </span>
            </div>
            <p className="flex items-start gap-2 text-sm font-semibold text-ink">
              {isResolved ? (
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-git-main" aria-hidden="true" />
              ) : (
                <AlertTriangle
                  className={cx(
                    'mt-0.5 h-4 w-4 shrink-0',
                    isNearSla ? 'text-git-ochre' : 'text-git-danger',
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{activeDrill.pagerAlert}</span>
            </p>
            <p className="max-w-3xl text-sm leading-relaxed text-slate">
              <InlineCodeText text={activeDrill.briefing} />
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2.5">
            <div
              className={cx(
                'flex items-center gap-3 rounded-lg border px-3 py-2 font-mono text-xs',
                isResolved
                  ? 'border-git-main/30 bg-surface text-git-main'
                  : isNearSla
                    ? 'border-git-ochre/40 bg-surface text-git-ochre'
                    : 'border-line bg-stone/60 text-ink',
              )}
            >
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <div className="flex items-center gap-2.5">
                <div className="text-right">
                  <span className="block text-[10px] font-sans uppercase tracking-wide text-muted">
                    Elapsed
                  </span>
                  <span data-testid="drill-timer-elapsed" className="text-sm font-semibold">
                    {formatClock(elapsedSeconds)}
                  </span>
                </div>
                <span className="h-6 w-px bg-line" aria-hidden="true" />
                <div className="text-right">
                  <span className="block text-[10px] font-sans uppercase tracking-wide text-muted">
                    SLA Left
                  </span>
                  <span data-testid="drill-timer-remaining" className="text-sm font-semibold">
                    {formatClock(remainingSeconds)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={isRunning ? 'secondary' : 'primary'}
                size="sm"
                tone={isRunning ? undefined : 'cobalt'}
                disabled={isRunning || isResolved}
                onClick={() => setIsRunning(true)}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Start
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!isRunning || isResolved}
                onClick={() => setIsRunning(false)}
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </Button>
              <Button variant="ghost" size="sm" onClick={() => resetDrill(activeDrill)}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Post-Incident Debrief Card */}
      {isResolved ? (
        <section aria-label="Post-Incident Debrief">
          <Card tone="main" padding="lg" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="main">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Incident Mitigated
                  </Badge>
                  <Badge tone={metSla ? 'main' : 'ochre'}>
                    {metSla ? 'Met SLA' : 'Over SLA'}
                  </Badge>
                  <span className="font-mono text-xs text-slate">
                    {formatClock(finalElapsed)} / {formatClock(activeDrill.slaSeconds)}
                  </span>
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-ink">
                  Post-Incident Debrief — {activeDrill.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => resetDrill(activeDrill)}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Replay Drill
                </Button>
                {nextDrill && nextDrill.id !== activeDrill.id ? (
                  <Button
                    variant="primary"
                    tone="main"
                    size="sm"
                    onClick={() => resetDrill(nextDrill)}
                  >
                    Next Drill
                  </Button>
                ) : null}
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate">
              <InlineCodeText text={activeDrill.debriefSummary} />
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-lg border border-line bg-stone/50 p-3.5">
                <p className="mb-2 text-xs font-semibold tracking-wide uppercase text-ink">
                  Safest Command Runbook
                </p>
                <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate">
                  {activeDrill.runbookSteps.map((step) => (
                    <li key={step}>
                      <InlineCodeText text={step} />
                    </li>
                  ))}
                </ol>
              </div>

              <Callout
                tone="cobalt"
                title="Big Tech Postmortem Lesson"
                icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              >
                <InlineCodeText text={activeDrill.bigTechLesson} />
              </Callout>
            </div>
          </Card>
        </section>
      ) : null}

      <CommitGraph
        state={repoState}
        title={`Incident Repo — ${activeDrill.service}`}
        selectedCommitId={selectedCommitId}
        onSelectCommit={setSelectedCommitId}
      />

      <GitTerminal
        state={repoState}
        onCommand={handleCommand}
        onResolveConflict={handleResolveConflict}
        outputLines={outputLines}
        lastEvent={lastEvent}
        suggestions={activeDrill.suggestedCommands}
        placeholder="Run git commands to mitigate the incident..."
      />

      {/* Progressive Hints */}
      <Card padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Lightbulb className="h-4 w-4 text-git-ochre" aria-hidden="true" />
            On-Call Runbook Hints
            <span className="font-mono text-xs font-normal text-muted">
              {hintsShown} / {activeDrill.hints.length}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={hintsShown >= activeDrill.hints.length}
            onClick={handleRevealHint}
          >
            {hintsShown === 0
              ? 'Show hint'
              : hintsShown < activeDrill.hints.length
                ? 'Next hint'
                : 'All hints shown'}
          </Button>
        </div>

        {hintsShown > 0 ? (
          <ol
            data-testid="drill-hints-list"
            className="list-decimal space-y-2 rounded-lg border border-git-ochre/25 bg-git-ochre-soft/50 py-3 pl-7 pr-4 text-xs leading-relaxed text-slate"
          >
            {activeDrill.hints.slice(0, hintsShown).map((hint) => (
              <li key={hint}>
                <InlineCodeText text={hint} />
              </li>
            ))}
          </ol>
        ) : null}
      </Card>
    </div>
  );
}
