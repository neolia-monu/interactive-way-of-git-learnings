import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FolderGit2,
  GitBranch,
  ScanSearch,
  Search,
  Share2,
  Siren,
  Terminal,
  Users,
} from 'lucide-react';
import { Badge, Card, CommitGraph, SectionHeader, cx } from '../../components';
import type { Tone } from '../../components';
import { INCIDENT_DRILLS } from '../../data/drills';
import { LESSONS, LESSON_TRACKS } from '../../data/lessons';
import { MONOREPO_LABS } from '../../data/monorepo';
import { STORIES } from '../../data/stories';
import { STRATEGY_LIST } from '../../data/strategies';
import { createInitialRepo, executeGitCommand } from '../../engine';

export type OverviewPageProps = {
  completedLessonIds: string[];
  completedStoryIds: string[];
  completedDrillIds?: string[];
  completedMonorepoIds?: string[];
  onNavigate: (path: string, options?: { lessonSlug?: string }) => void;
  onOpenPalette?: () => void;
};

const TRACK_TOP_BORDER: Record<Tone, string> = {
  neutral: 'border-t-line',
  main: 'border-t-git-main',
  cobalt: 'border-t-git-cobalt',
  ochre: 'border-t-git-ochre',
  plum: 'border-t-git-plum',
  danger: 'border-t-git-danger',
};

const TRACK_HIGHLIGHT: Partial<Record<string, string>> = {
  advanced: 'Core Focus',
  'big-tech': 'Staff Track',
};

const ZONES = [
  { label: 'Working Tree', hint: 'Unstaged edits', tone: 'neutral' as Tone },
  { label: 'Staging Area', hint: 'git add', tone: 'cobalt' as Tone },
  { label: 'Local Repo', hint: 'git commit', tone: 'main' as Tone },
  { label: 'Remote origin', hint: 'git push', tone: 'plum' as Tone },
];

function buildPreviewRepo() {
  let state = createInitialRepo('clean');
  const steps = [
    'git switch -c feat/ui',
    'edit src/ui.ts "export const card = \'minimal\';\\n"',
    'git add src/ui.ts',
    'git commit -m "Add minimal card component"',
  ];
  for (const cmd of steps) {
    const result = executeGitCommand(state, cmd);
    if (!result.error) state = result.state;
  }
  return state;
}

export function OverviewPage({
  completedLessonIds,
  completedStoryIds,
  completedDrillIds = [],
  completedMonorepoIds = [],
  onNavigate,
  onOpenPalette,
}: OverviewPageProps) {
  const previewRepo = useMemo(() => buildPreviewRepo(), []);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);

  const completedLessonSet = useMemo(
    () => new Set(completedLessonIds),
    [completedLessonIds],
  );
  const completedStoryCount = completedStoryIds.length;

  const trackSummaries = useMemo(
    () =>
      LESSON_TRACKS.map((track) => {
        const lessons = LESSONS.filter((lesson) => lesson.track === track.id);
        const completed = lessons.filter((lesson) =>
          completedLessonSet.has(lesson.id),
        ).length;
        return {
          track,
          count: lessons.length,
          completed,
          firstSlug: lessons[0]?.slug,
        };
      }),
    [completedLessonSet],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-16 px-6 py-12 sm:py-16">
      {/* Hero */}
      <section className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
        <div className="space-y-6">
          <Badge tone="main" size="md">
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            Visual Git Lab
          </Badge>

          <div className="space-y-4">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl lg:text-[2.65rem]">
              GitAtlas — Understand Git by watching every commit move.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate">
              A calm, interactive Git studio built around a real in-browser DAG
              engine. Practice day-to-day habits, master{' '}
              <code className="rounded bg-stone px-1.5 py-0.5 text-[13px] text-ink">
                rebase --onto
              </code>
              ,{' '}
              <code className="rounded bg-stone px-1.5 py-0.5 text-[13px] text-ink">
                reflog
              </code>
              , and{' '}
              <code className="rounded bg-stone px-1.5 py-0.5 text-[13px] text-ink">
                bisect
              </code>
              , and rehearse multi-developer workflows safely.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="/learn"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('/learn');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-ink bg-ink px-4 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-ink/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              Start Guided Labs
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="/story"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('/story');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-stone focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              Explore Story Mode
            </a>
          </div>

          {/* Minimal 4-Zone flow strip */}
          <div className="pt-2">
            <p className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-muted">
              The 4-Zone Mental Model
            </p>
            <ol
              className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center"
              aria-label="Four Git zones"
            >
              {ZONES.map((zone, idx) => (
                <li key={zone.label} className="flex items-center gap-2">
                  <div className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 sm:w-auto">
                    <div className="text-xs font-medium text-ink">{zone.label}</div>
                    <div className="font-mono text-[10px] text-muted">{zone.hint}</div>
                  </div>
                  {idx < ZONES.length - 1 ? (
                    <ArrowRight
                      className="hidden h-3.5 w-3.5 shrink-0 text-muted sm:block"
                      aria-hidden="true"
                    />
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Live DAG Preview */}
        <Card className="overflow-hidden border-line bg-surface p-0 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-stone/60 px-4 py-2.5">
            <span className="font-mono text-xs font-medium text-slate">
              feat/ui preview
            </span>
            <span className="text-[11px] text-muted">
              Click any commit to inspect
            </span>
          </div>
          <div className="p-3">
            <CommitGraph
              state={previewRepo}
              title="Interactive Commit Graph"
              selectedCommitId={selectedCommitId}
              onSelectCommit={setSelectedCommitId}
              compact
            />
          </div>
        </Card>
      </section>

      {/* Curriculum Tracks */}
      <section className="space-y-6" aria-label="Curriculum tracks">
        <SectionHeader
          eyebrow="17 Interactive Labs"
          title="Curriculum weighted toward real-world mastery"
          description="Progress from the four zones straight into surgical rebasing, recovery, stacked CLs, merge queues, and release trains."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {trackSummaries.map(({ track, count, completed, firstSlug }) => {
            const highlight = TRACK_HIGHLIGHT[track.id];
            return (
              <a
                key={track.id}
                href="/learn"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate('/learn', { lessonSlug: firstSlug });
                }}
                className={cx(
                  'group flex h-full flex-col justify-between rounded-xl border border-line border-t-[3px] bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
                  TRACK_TOP_BORDER[track.tone],
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={track.tone}>{count} labs</Badge>
                    {highlight ? (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        {highlight}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-base font-semibold tracking-tight text-ink">
                    {track.label}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate">
                    {track.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="font-mono text-muted">
                    {completed}/{count} done
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-ink transition-transform group-hover:translate-x-0.5">
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Feature Showcase Strip */}
      <section className="space-y-6" aria-label="Learning modes">
        <SectionHeader
          eyebrow="Learning Modes"
          title="Beyond single-player commands"
          description="See how teammates collide on shared branches, compare org-scale branching models, or experiment freely in a resettable sandbox."
        />

        <div className="grid gap-4 md:grid-cols-3">
          <a
            href="/story"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/story');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-cobalt-soft text-git-cobalt">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="cobalt">{STORIES.length} chapters</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Multi-Developer Story Mode
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Step through animated 2–3 engineer scenarios—races to{' '}
                <code className="font-mono text-xs text-ink">main</code>,
                force-push rescues, merge queues, and release trains—with live
                terminal checkpoints.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">
                {completedStoryCount}/{STORIES.length} completed
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Watch stories
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          <a
            href="/strategies"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/strategies');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-plum-soft text-git-plum">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="plum">{STRATEGY_LIST.length} strategies</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Branching Strategies Comparator
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Simulate Trunk-Based Development, GitHub Flow, Release Trains,
                and GitFlow side by side with interactive hotfixes, releases,
                and a team decision helper.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">Side-by-side matrix</span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Compare
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          <a
            href="/playground"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/playground');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-main-soft text-git-main">
                  <Terminal className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="main">6 presets</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Open Playground
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Experiment safely in a resettable repository with real conflict
                states, teammate pushes, interactive rebase planning, and all
                four zones side by side.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="inline-flex items-center gap-1 font-mono text-muted">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Free sandbox
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Launch
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>
        </div>
      </section>

      {/* Deep-Dive & Staff Engineering Toolkit (v1.2.0) */}
      <section className="space-y-6" aria-label="Advanced toolkit">
        <SectionHeader
          eyebrow="Advanced Toolkit"
          title="Built for on-call incidents and Big Tech scale"
          description="Go beyond diagrams with timed recovery drills, monorepo scaling simulators, object-database X-Ray inspection, instant command lookup, and shareable team puzzles."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <a
            href="/drills"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/drills');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-danger-soft text-git-danger">
                  <Siren className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="danger">{INCIDENT_DRILLS.length} drills</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Incident Fire-Drills
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Timed P0/P1 recovery drills: revert bad deploys, scrub unpushed
                secrets, bisect regressions, and run fix-forward release hotfixes.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">
                {completedDrillIds.length}/{INCIDENT_DRILLS.length} resolved
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Start drill
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          <a
            href="/monorepo"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/monorepo');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-ochre-soft text-git-ochre">
                  <FolderGit2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="ochre">{MONOREPO_LABS.length} labs</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Monorepo Scaling
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Simulate partial clones, sparse-checkout cone mode, submodule
                recovery, signed commits, and Git vs Piper comparisons.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">
                {completedMonorepoIds.length}/{MONOREPO_LABS.length} done
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Explore track
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          <a
            href="/learn"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/learn');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-plum-soft text-git-plum">
                  <ScanSearch className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="plum">Blobs · Trees</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Git Internals X-Ray
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Toggle X-Ray inside Guided Labs or Playground to inspect
                content-addressed blobs, trees, commits, and{' '}
                <code className="rounded bg-stone px-1 py-0.5 font-mono text-xs text-ink">
                  .git/HEAD
                </code>{' '}
                refs.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">In Labs & Playground</span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Inspect
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>

          <button
            type="button"
            onClick={() => onOpenPalette?.()}
            className="group flex cursor-pointer flex-col justify-between rounded-xl border border-line bg-surface p-5 text-left transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:col-span-1 lg:col-span-1"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-cobalt-soft text-git-cobalt">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="cobalt">Ctrl / ⌘K</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Command Cheat Sheet Palette
              </h3>
              <p className="text-sm leading-relaxed text-slate">
                Fuzzy-search Git commands with safety badges, flags, labs,
                stories, and one-click jumps to try commands in the Playground.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">Keyboard-first</span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Open palette
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </button>

          <a
            href="/playground"
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/playground');
            }}
            className="group flex flex-col justify-between rounded-xl border border-line bg-surface p-5 transition-colors hover:border-slate/40 hover:bg-stone/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas sm:col-span-2 lg:col-span-2"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-git-main-soft text-git-main">
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <Badge tone="main">URL-encoded</Badge>
              </div>
              <h3 className="text-base font-semibold text-ink">
                Shareable Team Puzzles & Snapshots
              </h3>
              <p className="max-w-2xl text-sm leading-relaxed text-slate">
                Encode any Playground DAG state or custom team puzzle into a
                shareable link — complete with starting setup, objective banner,
                and live automated goal checking.
              </p>
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-xs">
              <span className="font-mono text-muted">No backend required</span>
              <span className="inline-flex items-center gap-1 font-medium text-ink">
                Build a puzzle
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </div>
          </a>
        </div>
      </section>
    </div>
  );
}
