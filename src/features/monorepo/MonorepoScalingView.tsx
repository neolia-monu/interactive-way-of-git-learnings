import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  Folder,
  FolderGit2,
  FolderMinus,
  HardDrive,
  Layers,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  MONOREPO_DIRECTORIES,
  MONOREPO_LABS,
  MONOREPO_TOTAL_OBJECTS,
  MONOREPO_WORKING_TREE_MAX_MB,
  TOOL_VS_PIPER_MATRIX,
  executeMonorepoCommand,
  getDirectoryStatus,
  getMonorepoLabById,
} from '../../data/monorepo';
import type {
  DirectoryMaterializationStatus,
  MonorepoLabId,
  MonorepoState,
} from '../../data/monorepo';
import { Badge, Button, Callout, Card, cx } from '../../components/ui/Primitives';
import type { Tone } from '../../components/ui/Primitives';

export interface MonorepoScalingViewProps {
  completedLabIds?: string[];
  onCompleteLab?: (id: string) => void;
}

function createInitialLabStates(): Record<MonorepoLabId, MonorepoState> {
  return {
    'partial-shallow-clone': getMonorepoLabById('partial-shallow-clone').createInitialState(),
    'sparse-checkout-cone': getMonorepoLabById('sparse-checkout-cone').createInitialState(),
    'submodule-pin-recovery': getMonorepoLabById('submodule-pin-recovery').createInitialState(),
    'signed-commits-supply-chain': getMonorepoLabById(
      'signed-commits-supply-chain',
    ).createInitialState(),
  };
}

const DIR_STATUS_META: Record<
  DirectoryMaterializationStatus,
  { label: string; tone: Tone; containerClass: string }
> = {
  materialized: {
    label: 'Materialized',
    tone: 'main',
    containerClass: 'border-git-main/30 bg-git-main-soft/50',
  },
  'sparse-skipped': {
    label: 'Sparse-Skipped',
    tone: 'neutral',
    containerClass: 'border-dashed border-line bg-stone/60 opacity-75',
  },
  'submodule-synced': {
    label: 'Submodule (pinned)',
    tone: 'cobalt',
    containerClass: 'border-git-cobalt/30 bg-git-cobalt-soft/50',
  },
  'submodule-drifted': {
    label: 'Submodule (drifted)',
    tone: 'danger',
    containerClass: 'border-git-danger/40 bg-git-danger-soft/60',
  },
  'submodule-uninitialized': {
    label: 'Submodule (uninitialized)',
    tone: 'ochre',
    containerClass: 'border-git-ochre/35 bg-git-ochre-soft/50',
  },
};

export function MonorepoScalingView({
  completedLabIds = [],
  onCompleteLab,
}: MonorepoScalingViewProps) {
  const [activeLabId, setActiveLabId] = useState<MonorepoLabId>('partial-shallow-clone');
  const [labStates, setLabStates] = useState<Record<MonorepoLabId, MonorepoState>>(
    createInitialLabStates,
  );
  const [localCompleted, setLocalCompleted] = useState<string[]>([]);
  const [commandInput, setCommandInput] = useState('');

  const activeLab = getMonorepoLabById(activeLabId);
  const state = labStates[activeLabId];
  const isCompleted = (id: string) =>
    completedLabIds.includes(id) || localCompleted.includes(id);
  const activeGoalMet = activeLab.checkGoal(state) || isCompleted(activeLabId);

  const runCommand = (rawCommand: string) => {
    const result = executeMonorepoCommand(state, rawCommand);
    setLabStates((prev) => ({ ...prev, [activeLabId]: result.state }));

    if (activeLab.checkGoal(result.state) && !localCompleted.includes(activeLabId)) {
      setLocalCompleted((prev) => [...prev, activeLabId]);
      onCompleteLab?.(activeLabId);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runCommand(commandInput);
    setCommandInput('');
  };

  const handleReset = () => {
    setLabStates((prev) => ({
      ...prev,
      [activeLabId]: activeLab.createInitialState(),
    }));
    setCommandInput('');
  };

  const downloadPct = Math.min(100, Math.round((state.downloadedMB / state.totalRepoMB) * 100));
  const blobPct = Math.min(100, Math.round((state.blobsFetched / MONOREPO_TOTAL_OBJECTS) * 100));
  const deferredPct = Math.max(0, 100 - blobPct);

  const filesPct = Math.min(100, Math.round((state.checkedOutFiles / state.totalFiles) * 100));
  const skippedFiles = Math.max(0, state.totalFiles - state.checkedOutFiles);
  const workingTreePct = Math.min(
    100,
    Math.round((state.workingTreeMB / MONOREPO_WORKING_TREE_MAX_MB) * 100),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 text-ink sm:px-6">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-git-main">
            Enterprise Scale Track
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            Big Tech Monorepo Scaling
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate">
            Practice taming a 42,000 MB / 2,400,000-object monorepo with partial clones, cone-mode
            sparse checkouts, submodule pin recovery, and signed supply-chain commits.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Badge tone="neutral" size="md">
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
            42 GB Repo · 2.4M Objects
          </Badge>
        </div>
      </header>

      {/* Lab Switcher Tabs */}
      <section className="space-y-5">
        <div
          role="tablist"
          aria-label="Monorepo scaling labs"
          className="flex flex-wrap gap-2"
        >
          {MONOREPO_LABS.map((lab) => {
            const selected = lab.id === activeLabId;
            const done = isCompleted(lab.id);
            return (
              <button
                key={lab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-completed={done ? 'true' : 'false'}
                onClick={() => setActiveLabId(lab.id)}
                className={cx(
                  'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer',
                  selected
                    ? 'border-ink bg-ink text-surface'
                    : 'border-line bg-surface text-slate hover:bg-stone hover:text-ink',
                )}
              >
                {done ? (
                  <CheckCircle2
                    className={cx(
                      'h-4 w-4 shrink-0',
                      selected ? 'text-git-main-soft' : 'text-git-main',
                    )}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{lab.shortTitle}</span>
              </button>
            );
          })}
        </div>

        {/* Visual Disk & Object-Download Delta Bars */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Downloaded vs Deferred Objects
                </h2>
                <p className="text-xs text-muted">
                  Network transfer and object database footprint
                </p>
              </div>
              <Badge tone={downloadPct <= 10 ? 'main' : 'ochre'}>
                <span data-testid="metric-downloaded-mb">
                  {state.downloadedMB.toLocaleString('en-US')} MB
                </span>{' '}
                / {state.totalRepoMB.toLocaleString('en-US')} MB
              </Badge>
            </div>

            <div
              role="progressbar"
              aria-label="Downloaded object storage"
              aria-valuemin={0}
              aria-valuemax={state.totalRepoMB}
              aria-valuenow={state.downloadedMB}
              className="h-3 w-full overflow-hidden rounded-full bg-stone border border-line"
            >
              <div
                style={{ width: `${Math.max(downloadPct, state.downloadedMB > 0 ? 2 : 0)}%` }}
                className={cx(
                  'h-full rounded-full transition-all duration-500 ease-out',
                  downloadPct <= 10 ? 'bg-git-main' : 'bg-git-cobalt',
                )}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate">
              <span>Fetched: {state.blobsFetched.toLocaleString('en-US')} blobs</span>
              <span>
                Deferred: {state.blobsDeferred.toLocaleString('en-US')} blobs ({deferredPct}%)
              </span>
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Materialized Working Tree Files
                </h2>
                <p className="text-xs text-muted">
                  Checked-out disk footprint affecting git status and IDEs
                </p>
              </div>
              <Badge tone={filesPct < 50 ? 'main' : 'cobalt'}>
                {state.checkedOutFiles.toLocaleString('en-US')} /{' '}
                {state.totalFiles.toLocaleString('en-US')} files
              </Badge>
            </div>

            <div
              role="progressbar"
              aria-label="Materialized working tree files"
              aria-valuemin={0}
              aria-valuemax={state.totalFiles}
              aria-valuenow={state.checkedOutFiles}
              className="h-3 w-full overflow-hidden rounded-full bg-stone border border-line"
            >
              <div
                style={{ width: `${Math.max(filesPct, state.checkedOutFiles > 0 ? 2 : 0)}%` }}
                className={cx(
                  'h-full rounded-full transition-all duration-500 ease-out',
                  filesPct < 50 ? 'bg-git-main' : 'bg-git-plum',
                )}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate">
              <span>
                On disk: {state.workingTreeMB.toLocaleString('en-US')} MB ({workingTreePct}%)
              </span>
              <span>Skipped: {skippedFiles.toLocaleString('en-US')} files</span>
            </div>
          </Card>
        </div>

        {/* Lab Brief + Interactive Terminal */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <Card className="flex flex-col justify-between space-y-4 lg:col-span-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="cobalt">Lab {activeLab.number} of 4</Badge>
                {activeGoalMet ? (
                  <Badge tone="main">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Completed
                  </Badge>
                ) : null}
              </div>

              <div>
                <h2 className="text-lg font-semibold text-ink">{activeLab.title}</h2>
                <p className="mt-1 text-xs font-medium text-git-main">{activeLab.tagline}</p>
              </div>

              <div className="rounded-lg border border-line bg-canvas p-3 text-xs leading-relaxed text-ink">
                <span className="font-semibold text-ink">Objective: </span>
                {activeLab.objective}
              </div>

              <p className="text-xs leading-relaxed text-slate">{activeLab.mentalModel}</p>

              <div className="rounded-lg border border-line bg-stone/70 p-3 text-xs leading-relaxed text-slate">
                <span className="font-semibold text-ink">Industry note: </span>
                {activeLab.bigTechNote}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-git-main" aria-hidden="true" />
                Signing: {state.signingConfigured ? 'ON' : 'OFF'}
                {state.lastVerifiedCommit ? ` · Verified ${state.lastVerifiedCommit}` : ''}
              </span>
              <Button variant="secondary" size="sm" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Lab
              </Button>
            </div>
          </Card>

          <Card padding="none" className="flex flex-col overflow-hidden lg:col-span-3">
            <div className="flex items-center justify-between border-b border-line bg-stone/60 px-4 py-2.5">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-ink">
                <Terminal className="h-3.5 w-3.5 text-git-main" aria-hidden="true" />
                Monorepo Scaling Terminal
              </span>
              <span className="font-mono text-[11px] text-muted">
                {state.sparseMode === 'cone' ? 'sparse: cone' : 'sparse: off'} ·{' '}
                {state.blobless ? 'blobless' : 'full-blobs'}
                {state.shallowDepth !== null ? ` · depth=${state.shallowDepth}` : ''}
              </span>
            </div>

            {/* Quick-run chips */}
            <div className="flex flex-wrap gap-1.5 border-b border-line bg-canvas px-4 py-2.5">
              <span className="self-center pr-1 text-[11px] font-medium text-muted">
                Quick-run:
              </span>
              {activeLab.suggestedCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => runCommand(cmd)}
                  className="rounded-md border border-line bg-surface px-2 py-1 font-mono text-[11px] text-ink transition-colors hover:border-git-main hover:bg-git-main-soft cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {/* Output log */}
            <div
              role="log"
              aria-live="polite"
              aria-label="Monorepo command output"
              className="min-h-[190px] max-h-[260px] flex-1 space-y-2.5 overflow-y-auto bg-terminal p-4 font-mono text-xs leading-relaxed text-zinc-200"
            >
              {state.commandLog.length === 0 ? (
                <p className="text-zinc-400">
                  Ready. Click a quick-run chip above or type a Git command below.
                </p>
              ) : (
                state.commandLog.map((entry) => (
                  <div key={entry.id} className="space-y-0.5">
                    <div className="text-emerald-300">$ {entry.command}</div>
                    {entry.output.map((line, idx) => (
                      <div key={idx} className="whitespace-pre-wrap pl-2 text-zinc-200">
                        {line}
                      </div>
                    ))}
                    {entry.error ? (
                      <div className="whitespace-pre-wrap pl-2 text-orange-300">{entry.error}</div>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            {/* Command input form */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2.5"
            >
              <span className="font-mono text-xs font-semibold text-git-main" aria-hidden="true">
                $
              </span>
              <input
                type="text"
                aria-label="Monorepo command input"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Type git command (e.g. git sparse-checkout set services/payments)..."
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-ink placeholder:text-muted focus:outline-none"
              />
              <Button type="submit" variant="primary" size="sm" tone="main">
                Run
              </Button>
            </form>
          </Card>
        </div>

        {/* Completion Callout */}
        {activeGoalMet ? (
          <Callout
            title="Lab Goal Complete"
            tone="main"
            icon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          >
            {activeLab.successMessage}
          </Callout>
        ) : null}

        {/* Directory Tree Grid */}
        <section
          role="region"
          aria-label="Monorepo directory tree"
          className="space-y-3"
        >
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-slate" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-ink">Monorepo Directory Tree</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {MONOREPO_DIRECTORIES.map((dir) => {
              const status = getDirectoryStatus(state, dir);
              const meta = DIR_STATUS_META[status];
              const sub = dir.isSubmodule
                ? state.submodules.find((s) => s.path === dir.path)
                : undefined;

              const IconComponent = dir.isSubmodule
                ? FolderGit2
                : status === 'sparse-skipped'
                  ? FolderMinus
                  : Folder;

              return (
                <div
                  key={dir.path}
                  className={cx(
                    'flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-all duration-300',
                    meta.containerClass,
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <IconComponent className="h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
                      <code className="truncate text-xs font-semibold text-ink">{dir.path}</code>
                    </div>
                    <p className="text-[11px] leading-snug text-slate">{dir.description}</p>
                  </div>

                  <div className="space-y-1.5">
                    <div data-testid={`dir-status-${dir.path}`}>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <div className="font-mono text-[10px] text-muted">
                      {dir.fileCount.toLocaleString('en-US')} files · {dir.sizeMB} MB
                    </div>
                    {sub ? (
                      <div className="font-mono text-[10px] text-slate">
                        pin: {sub.pinnedSha.slice(0, 7)}
                        {sub.checkedOutSha ? ` · head: ${sub.checkedOutSha.slice(0, 7)}` : ''}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </section>

      {/* Reference Comparison Matrix */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            When to Use vs Piper / CitC Monorepo Conventions
          </h2>
          <p className="mt-0.5 text-sm text-slate">
            How standard Git scaling primitives map to Google-scale virtualized monorepo tooling.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table
            aria-label="When to Use vs Piper / CitC Monorepo Conventions"
            className="w-full min-w-[760px] border-collapse text-left text-sm"
          >
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Tool
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Git Command
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Problem Solved
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Piper / CitC Equivalent
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  When to Use
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Watch Out For
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {TOOL_VS_PIPER_MATRIX.map((row) => (
                <tr key={row.id} className="align-top">
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-ink"
                  >
                    {row.tool}
                  </th>
                  <td className="px-4 py-3">
                    <code className="rounded bg-stone px-1.5 py-0.5 font-mono text-[11px] text-ink">
                      {row.gitCommand}
                    </code>
                  </td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-slate">
                    {row.problemSolved}
                  </td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-ink">
                    {row.piperEquivalent}
                  </td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-slate">
                    {row.whenToUse}
                  </td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-slate">{row.caveat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
