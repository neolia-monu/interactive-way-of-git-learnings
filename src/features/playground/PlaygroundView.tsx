import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudDownload, RotateCcw, ScanSearch, Share2, Terminal } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CommitGraph,
  FourZonesBoard,
  GitTerminal,
  GitXRayPanel,
  InteractiveRebaseModal,
} from '../../components';
import type { TerminalOutputLine } from '../../components';
import {
  applyInteractiveRebase,
  createInitialRepo,
  executeGitCommand,
  resolveConflict,
  simulateRemoteCommit,
} from '../../engine';
import type { GitRepoState, InteractiveRebaseStep, PresetName, VisualEvent } from '../../engine';
import {
  evaluatePuzzleGoal,
  parseShareParam,
  reconstructRepoFromPayload,
} from '../../lib/snapshot';
import type { PuzzleSharePayload } from '../../lib/snapshot';
import { PuzzleBanner } from './PuzzleBanner';
import { SharePuzzleModal } from './SharePuzzleModal';

export type PlaygroundViewProps = {
  initialCommand?: string;
};

type PresetOption = {
  id: PresetName;
  label: string;
  description: string;
  suggestions: string[];
};

const PRESET_OPTIONS: PresetOption[] = [
  {
    id: 'clean',
    label: 'Clean Starter',
    description: '3 synced commits on main — blank canvas for branching, amending, stashing, and worktrees.',
    suggestions: [
      'git status',
      'git switch -c feat/experiment',
      'edit src/demo.ts "export const ok = true;"',
      'git add src/demo.ts',
      'git commit -m "feat: add demo"',
    ],
  },
  {
    id: 'diverged-remote',
    label: 'Diverged Remote',
    description: 'Local main and origin/main have diverged with 2 unseen remote-only commits.',
    suggestions: ['git fetch origin', 'git rebase origin/main', 'git push'],
  },
  {
    id: 'bisect-mystery',
    label: 'Bisect Mystery',
    description: '12-commit linear history with a hidden pricing bug between tag v1.0 and main.',
    suggestions: ['git bisect start', 'git bisect bad', 'git bisect good v1.0'],
  },
  {
    id: 'stacked-prs',
    label: 'Stacked PRs',
    description: '3 chained branches (schema -> api -> ui) after layer 1 was squash-merged into main.',
    suggestions: [
      'git rebase --onto main stack/1-schema stack/2-api',
      'git rebase --onto stack/2-api stack/1-schema stack/3-ui',
    ],
  },
  {
    id: 'conflict-arena',
    label: 'Conflict Arena',
    description: 'main and feature/checkout both edit src/checkout.ts with incompatible changes.',
    suggestions: [
      'git merge feature/checkout',
      'git resolve src/checkout.ts --both',
      'git commit -m "merge: combine tax and discount"',
    ],
  },
  {
    id: 'release-train',
    label: 'Release Train',
    description: 'main ahead of release/v1.2 (v1.2.0) — ideal for cherry-picking and fix-forward hotfixes.',
    suggestions: ['git log --oneline main', 'git switch release/v1.2', 'git cherry-pick main~1'],
  },
];

const TEAMMATE_UPDATES = [
  { author: 'Linus', message: 'chore: tighten eslint rules in CI' },
  { author: 'Grace', message: 'fix: handle empty query in search bar' },
  { author: 'Ada', message: 'docs: clarify release train checklist' },
  { author: 'Maya', message: 'perf: memoize checkout tax helper' },
  { author: 'Leo', message: 'refactor: extract billing currency formatter' },
];

function extractInteractiveRebaseBase(rawCommand: string): string | null {
  const match = /^git\s+rebase\s+(?:-i|--interactive)\s+(\S+)/i.exec(rawCommand.trim());
  return match?.[1] ?? null;
}

export function PlaygroundView({ initialCommand }: PlaygroundViewProps = {}) {
  const [preset, setPreset] = useState<PresetName>('clean');
  const [repoState, setRepoState] = useState<GitRepoState>(() => createInitialRepo('clean'));
  const [outputLines, setOutputLines] = useState<TerminalOutputLine[]>([]);
  const [lastEvent, setLastEvent] = useState<VisualEvent | null>(null);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [isRebaseOpen, setIsRebaseOpen] = useState(false);
  const [rebaseBaseRef, setRebaseBaseRef] = useState('main');
  const [showXRay, setShowXRay] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [activePuzzle, setActivePuzzle] = useState<PuzzleSharePayload | null>(null);

  const nextLineId = useRef(1);
  const pushCounter = useRef(0);
  const didHydrate = useRef(false);

  const activePreset = PRESET_OPTIONS.find((opt) => opt.id === preset) ?? PRESET_OPTIONS[0]!;

  const appendLines = useCallback((entries: Array<Omit<TerminalOutputLine, 'id'>>) => {
    if (entries.length === 0) return;
    setOutputLines((prev) => [
      ...prev,
      ...entries.map((entry) => ({ ...entry, id: nextLineId.current++ })),
    ]);
  }, []);

  const resetToPreset = useCallback((targetPreset: PresetName) => {
    setPreset(targetPreset);
    setRepoState(createInitialRepo(targetPreset));
    setOutputLines([]);
    setLastEvent(null);
    setSelectedCommitId(null);
    setIsRebaseOpen(false);
    setRebaseBaseRef('main');
    setActivePuzzle(null);
    pushCounter.current = 0;
  }, []);

  const loadPuzzle = useCallback(
    (puzzle: PuzzleSharePayload) => {
      const { state, warnings } = reconstructRepoFromPayload(puzzle);
      setPreset(puzzle.preset);
      setRepoState(state);
      setActivePuzzle(puzzle);
      setSelectedCommitId(null);
      setIsRebaseOpen(false);
      setRebaseBaseRef('main');
      setIsShareOpen(false);
      setLastEvent({ type: 'info', summary: `Loaded puzzle: ${puzzle.title}` });
      const lines: Array<Omit<TerminalOutputLine, 'id'>> = [
        { type: 'info', text: `Loaded team puzzle "${puzzle.title}". ${puzzle.objective}` },
      ];
      for (const warning of warnings) {
        lines.push({ type: 'error', text: warning });
      }
      setOutputLines(lines.map((entry) => ({ ...entry, id: nextLineId.current++ })));
    },
    [],
  );

  const handleExitPuzzle = useCallback(() => {
    setActivePuzzle(null);
    if (window.location.search.includes('snapshot=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // Hydrate ?snapshot= or ?cmd= / initialCommand once on mount.
  useEffect(() => {
    if (didHydrate.current) return;
    didHydrate.current = true;

    const search = typeof window !== 'undefined' ? window.location.search : '';
    const shared = parseShareParam(search);
    if (shared) {
      if (!shared.ok) {
        setLastEvent({ type: 'error', summary: 'Invalid shareable snapshot link' });
        appendLines([{ type: 'error', text: `Snapshot load failed: ${shared.error}` }]);
        return;
      }
      if (shared.payload.mode === 'puzzle') {
        loadPuzzle(shared.payload);
        return;
      }
      const { state, warnings } = reconstructRepoFromPayload(shared.payload);
      setPreset(shared.payload.preset);
      setRepoState(state);
      setLastEvent({ type: 'info', summary: `Loaded shared ${shared.payload.preset} snapshot` });
      const lines: Array<Omit<TerminalOutputLine, 'id'>> = [
        { type: 'info', text: `Restored shared snapshot (${shared.payload.preset}).` },
        ...warnings.map((text) => ({ type: 'error' as const, text })),
      ];
      appendLines(lines);
      return;
    }

    const params = new URLSearchParams(search);
    const cmd = initialCommand?.trim() || params.get('cmd')?.trim() || '';
    if (cmd) {
      const base = createInitialRepo('clean');
      const result = executeGitCommand(base, cmd);
      setRepoState(result.state);
      setLastEvent(result.event);
      const lines: Array<Omit<TerminalOutputLine, 'id'>> = [{ type: 'command', text: cmd }];
      if (result.error) {
        lines.push({ type: 'error', text: result.error });
      } else {
        for (const line of result.output) {
          lines.push({ type: 'output', text: line });
        }
      }
      appendLines(lines);
    }
  }, [appendLines, initialCommand, loadPuzzle]);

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
    },
    [appendLines, repoState],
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
    },
    [appendLines, repoState],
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
    },
    [appendLines, rebaseBaseRef, repoState],
  );

  const handleSimulateRemotePush = useCallback(() => {
    const template = TEAMMATE_UPDATES[pushCounter.current % TEAMMATE_UPDATES.length]!;
    pushCounter.current += 1;
    const targetBranch = repoState.head.type === 'branch' ? repoState.head.ref : 'main';
    const nextState = simulateRemoteCommit(
      repoState,
      targetBranch,
      template.message,
      template.author,
    );
    setRepoState(nextState);
    const summary = `Teammate ${template.author} pushed to origin/${targetBranch}: "${template.message}"`;
    setLastEvent({ type: 'fetch', summary, affectedRef: `origin/${targetBranch}` });
    appendLines([
      {
        type: 'info',
        text: `${summary}\nRun "git fetch origin" to update your local tracking ref.`,
      },
    ]);
  }, [appendLines, repoState]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 lg:px-6">
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cobalt">
                <Terminal className="h-3 w-3" aria-hidden="true" />
                Sandbox
              </Badge>
              <span className="font-mono text-xs text-muted">
                {repoState.commitOrder.length} commits · {Object.keys(repoState.branches).length}{' '}
                branches
              </span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">Open Playground</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate">
              Experiment freely with any Git command — branch, rebase, cherry-pick, bisect,
              worktrees, or simulate a teammate pushing behind your back.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="playground-preset"
                className="text-xs font-medium whitespace-nowrap text-slate"
              >
                Repository preset
              </label>
              <select
                id="playground-preset"
                value={preset}
                onChange={(e) => resetToPreset(e.target.value as PresetName)}
                className="cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-cobalt/40"
              >
                {PRESET_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Button variant="secondary" size="sm" onClick={handleSimulateRemotePush}>
              <CloudDownload className="h-3.5 w-3.5 text-git-cobalt" aria-hidden="true" />
              Simulate Teammate Push
            </Button>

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

            <Button variant="secondary" size="sm" onClick={() => setIsShareOpen(true)}>
              <Share2 className="h-3.5 w-3.5 text-git-main" aria-hidden="true" />
              Share / Puzzle
            </Button>

            <Button variant="ghost" size="sm" onClick={() => resetToPreset(preset)}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Repo
            </Button>
          </div>
        </div>

        <p className="rounded-lg border border-line bg-stone/50 px-3 py-2 text-xs text-slate">
          <span className="font-semibold text-ink">{activePreset.label}:</span>{' '}
          {activePreset.description}
        </p>
      </Card>

      {activePuzzle ? (
        <PuzzleBanner
          puzzle={activePuzzle}
          solved={evaluatePuzzleGoal(repoState, activePuzzle.goal)}
          onReset={() => loadPuzzle(activePuzzle)}
          onExit={handleExitPuzzle}
        />
      ) : null}

      <CommitGraph
        state={repoState}
        title={`Playground — ${activePreset.label}`}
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
          setRebaseBaseRef('main');
          setIsRebaseOpen(true);
        }}
        outputLines={outputLines}
        lastEvent={lastEvent}
        suggestions={activePreset.suggestions}
        placeholder="Run any git command, touch <file>, or edit <file> &quot;content&quot;..."
      />

      <InteractiveRebaseModal
        isOpen={isRebaseOpen}
        state={repoState}
        baseRef={rebaseBaseRef}
        onApply={handleApplyInteractiveRebase}
        onClose={() => setIsRebaseOpen(false)}
      />

      <SharePuzzleModal
        isOpen={isShareOpen}
        preset={preset}
        commandHistory={repoState.commandHistory}
        onClose={() => setIsShareOpen(false)}
        onLoadPuzzle={loadPuzzle}
      />
    </div>
  );
}
