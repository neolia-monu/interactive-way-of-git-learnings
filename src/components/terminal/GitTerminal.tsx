import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AlertTriangle, Archive, FolderGit2, History, Layers, Terminal as TerminalIcon } from 'lucide-react';
import type { GitRepoState, VisualEvent } from '../../engine';
import { cx } from '../ui/Primitives';

export type TerminalOutputLine = {
  id: number;
  type: 'command' | 'output' | 'error' | 'info';
  text: string;
};

export type GitTerminalProps = {
  state: GitRepoState;
  onCommand: (cmd: string) => void;
  onResolveConflict?: (path: string, choice: 'ours' | 'theirs' | 'both') => void;
  onOpenInteractiveRebase?: () => void;
  outputLines: TerminalOutputLine[];
  lastEvent?: VisualEvent | null;
  suggestions?: string[];
  placeholder?: string;
  className?: string;
};

type TerminalTab = 'console' | 'reflog' | 'worktrees' | 'stash';

const EVENT_BADGE_CLASS: Record<VisualEvent['type'], string> = {
  commit: 'bg-git-main/20 text-emerald-300 border-emerald-500/30',
  stage: 'bg-git-main/20 text-emerald-300 border-emerald-500/30',
  branch: 'bg-git-cobalt/20 text-blue-300 border-blue-500/30',
  checkout: 'bg-git-cobalt/20 text-blue-300 border-blue-500/30',
  fetch: 'bg-git-cobalt/20 text-blue-300 border-blue-500/30',
  push: 'bg-git-cobalt/20 text-blue-300 border-blue-500/30',
  merge: 'bg-git-plum/20 text-violet-300 border-violet-500/30',
  rebase: 'bg-git-plum/20 text-violet-300 border-violet-500/30',
  tag: 'bg-git-plum/20 text-violet-300 border-violet-500/30',
  'cherry-pick': 'bg-git-plum/20 text-violet-300 border-violet-500/30',
  stash: 'bg-git-ochre/20 text-amber-300 border-amber-500/30',
  reset: 'bg-git-ochre/20 text-amber-300 border-amber-500/30',
  revert: 'bg-git-ochre/20 text-amber-300 border-amber-500/30',
  bisect: 'bg-git-ochre/20 text-amber-300 border-amber-500/30',
  worktree: 'bg-zinc-700/60 text-zinc-200 border-zinc-600',
  info: 'bg-zinc-700/60 text-zinc-200 border-zinc-600',
  conflict: 'bg-git-danger/25 text-orange-300 border-orange-500/40',
  error: 'bg-git-danger/25 text-orange-300 border-orange-500/40',
};

export function GitTerminal({
  state,
  onCommand,
  onResolveConflict,
  onOpenInteractiveRebase,
  outputLines,
  lastEvent,
  suggestions,
  placeholder = 'Run a git command (e.g. git status)...',
  className,
}: GitTerminalProps) {
  const [activeTab, setActiveTab] = useState<TerminalTab>('console');
  const [input, setInput] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [localHistory, setLocalHistory] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const conflicts = Object.values(state.conflicts);
  const history = state.commandHistory.length > 0 ? state.commandHistory : localHistory;
  const promptBranch = state.head.type === 'branch' ? state.head.ref : state.head.commitId.slice(0, 7);

  useEffect(() => {
    if (scrollRef.current && typeof scrollRef.current.scrollTo === 'function') {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [outputLines.length]);

  const submitCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setLocalHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);
    setInput('');
    onCommand(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCommand(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      const nextIdx = historyIndex < 0 ? history.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIdx);
      setInput(history[nextIdx] ?? '');
    } else if (e.key === 'ArrowDown') {
      if (historyIndex < 0) return;
      e.preventDefault();
      const nextIdx = historyIndex + 1;
      if (nextIdx >= history.length) {
        setHistoryIndex(-1);
        setInput('');
      } else {
        setHistoryIndex(nextIdx);
        setInput(history[nextIdx] ?? '');
      }
    }
  };

  const tabs: Array<{ id: TerminalTab; label: string; count?: number; icon: typeof TerminalIcon }> = [
    { id: 'console', label: 'Console', icon: TerminalIcon },
    { id: 'reflog', label: 'Reflog', count: state.reflog.length, icon: History },
    { id: 'worktrees', label: 'Worktrees', count: state.worktrees.length, icon: FolderGit2 },
    { id: 'stash', label: 'Stash', count: state.stash.length, icon: Archive },
  ];

  return (
    <div
      className={cx(
        'flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-terminal font-mono text-zinc-200 shadow-[0_1px_3px_rgba(0,0,0,0.2)] dark:border-line',
        className,
      )}
    >
      {/* Header tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/25 px-3 py-2">
        <div role="tablist" aria-label="Terminal panels" className="flex items-center gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cx(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500',
                  selected ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
                {tab.count !== undefined ? <span className="text-[10px] text-zinc-500">{tab.count}</span> : null}
              </button>
            );
          })}
        </div>
        {onOpenInteractiveRebase ? (
          <button
            type="button"
            onClick={onOpenInteractiveRebase}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-violet-500/35 bg-violet-500/15 px-2 py-1 text-[11px] font-medium text-violet-200 transition-colors hover:bg-violet-500/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <Layers className="h-3 w-3" aria-hidden="true" />
            rebase -i
          </button>
        ) : null}
      </div>

      {/* Inline visual event banner */}
      {lastEvent ? (
        <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px]">
          <span
            className={cx(
              'rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
              EVENT_BADGE_CLASS[lastEvent.type],
            )}
          >
            {lastEvent.type}
          </span>
          <span className="truncate text-zinc-300">{lastEvent.summary}</span>
        </div>
      ) : null}

      {/* Inline conflict resolution bar */}
      {conflicts.length > 0 ? (
        <div
          role="region"
          aria-label="Conflict resolution"
          className="space-y-2 border-b border-orange-500/30 bg-orange-950/30 px-3 py-2.5 text-xs"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-orange-300">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Merge conflict detected — choose resolution
          </div>
          {conflicts.map((conflict) => (
            <div key={conflict.path} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-orange-500/25 bg-black/25 px-2.5 py-1.5">
              <div className="min-w-0">
                <code className="text-xs font-semibold text-orange-200">{conflict.path}</code>
                <span className="ml-2 text-[10px] text-zinc-400">
                  {conflict.oursLabel} vs {conflict.theirsLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(conflict.path, 'ours')}
                  className="cursor-pointer rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                >
                  Keep Ours
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(conflict.path, 'theirs')}
                  className="cursor-pointer rounded border border-blue-500/40 bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25"
                >
                  Keep Theirs
                </button>
                <button
                  type="button"
                  onClick={() => onResolveConflict?.(conflict.path, 'both')}
                  className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                >
                  Keep Both
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Panel body */}
      {activeTab === 'console' ? (
        <>
          <div ref={scrollRef} className="min-h-[160px] max-h-[300px] flex-1 space-y-1 overflow-y-auto px-3.5 py-3 text-xs leading-5">
            {outputLines.length === 0 ? (
              <p className="text-zinc-500">Type a command below or click a suggestion to inspect the graph live.</p>
            ) : (
              outputLines.map((line) => (
                <div
                  key={line.id}
                  className={cx(
                    'whitespace-pre-wrap break-words',
                    line.type === 'command' && 'font-semibold text-emerald-300',
                    line.type === 'error' && 'text-orange-300',
                    line.type === 'info' && 'text-blue-300',
                    line.type === 'output' && 'text-zinc-200',
                  )}
                >
                  {line.type === 'command' ? <span className="mr-1.5 text-zinc-500">$</span> : null}
                  {line.text}
                </div>
              ))
            )}
          </div>

          {suggestions && suggestions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 px-3 py-2">
              {suggestions.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onCommand(cmd)}
                  className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-800/70 px-2 py-0.5 text-[11px] text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-700"
                >
                  {cmd}
                </button>
              ))}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-white/10 bg-black/25 px-3 py-2">
            <span className="shrink-0 text-xs text-emerald-400">
              {promptBranch} <span className="text-zinc-500">$</span>
            </span>
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setHistoryIndex(-1);
              }}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              aria-label="Git command input"
              className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />
          </form>
        </>
      ) : null}

      {activeTab === 'reflog' ? (
        <div className="min-h-[160px] max-h-[300px] overflow-y-auto px-3.5 py-3 text-xs">
          {state.reflog.length === 0 ? (
            <p className="text-zinc-500">Reflog is empty.</p>
          ) : (
            <ul className="space-y-1.5">
              {state.reflog.map((entry) => (
                <li key={`${entry.index}-${entry.commitId}`} className="flex flex-wrap items-center gap-2 rounded bg-zinc-800/50 px-2.5 py-1.5">
                  <code className="text-amber-300">{`HEAD@{${entry.index}}`}</code>
                  <code className="text-zinc-400">{entry.commitId.slice(0, 7)}</code>
                  <span className="rounded bg-zinc-700/80 px-1.5 py-0.5 text-[10px] text-zinc-200">{entry.action}</span>
                  <span className="text-zinc-300">{entry.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {activeTab === 'worktrees' ? (
        <div className="min-h-[160px] max-h-[300px] overflow-y-auto px-3.5 py-3 text-xs">
          {state.worktrees.length === 0 ? (
            <p className="text-zinc-500">No active worktrees.</p>
          ) : (
            <ul className="space-y-1.5">
              {state.worktrees.map((wt) => (
                <li key={wt.path} className="flex flex-wrap items-center justify-between gap-2 rounded bg-zinc-800/50 px-2.5 py-1.5">
                  <div className="flex items-center gap-2">
                    <code className="text-zinc-100">{wt.path}</code>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">{wt.branch}</span>
                    {wt.isMain ? <span className="text-[10px] text-zinc-400">primary</span> : null}
                  </div>
                  <code className="text-zinc-400">{wt.headCommitId.slice(0, 7)}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {activeTab === 'stash' ? (
        <div className="min-h-[160px] max-h-[300px] overflow-y-auto px-3.5 py-3 text-xs">
          {state.stash.length === 0 ? (
            <p className="text-zinc-500">No stashed changes.</p>
          ) : (
            <ul className="space-y-1.5">
              {state.stash.map((entry) => (
                <li key={entry.id} className="space-y-1 rounded bg-zinc-800/50 px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-amber-300">{entry.id}</code>
                    <span className="text-zinc-400">on {entry.branch}</span>
                    <span className="text-zinc-200">{entry.message}</span>
                  </div>
                  <p className="text-[10px] text-zinc-400">{Object.keys(entry.files).join(', ') || 'No files'}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
