import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Layers, X } from 'lucide-react';
import { getHeadCommitId } from '../../engine';
import type { CommitNode, GitRepoState, InteractiveRebaseAction, InteractiveRebaseStep } from '../../engine';
import { Badge, Button, cx } from '../ui/Primitives';

export type InteractiveRebaseModalProps = {
  isOpen: boolean;
  state: GitRepoState;
  baseRef: string;
  onApply: (plan: InteractiveRebaseStep[]) => void;
  onClose: () => void;
};

type DraftRow = {
  commitId: string;
  originalMessage: string;
  action: InteractiveRebaseAction;
  newMessage: string;
};

const ACTIONS: InteractiveRebaseAction[] = ['pick', 'reword', 'squash', 'fixup', 'drop'];

function resolveRefId(state: GitRepoState, ref: string): string | undefined {
  return state.branches[ref] ?? state.remoteBranches[ref] ?? state.tags[ref]?.commitId ?? (state.commits[ref] ? ref : undefined);
}

function getCommitsBetween(state: GitRepoState, baseRef: string): Array<{ id: string; message: string }> {
  const headId = getHeadCommitId(state);
  const baseId = resolveRefId(state, baseRef);
  if (!headId) return [];

  const collected: Array<{ id: string; message: string }> = [];
  const visited = new Set<string>();
  let cursor: string | undefined = headId;

  while (cursor && cursor !== baseId && !visited.has(cursor)) {
    const commitNode: CommitNode | undefined = state.commits[cursor];
    if (!commitNode) break;
    visited.add(cursor);
    collected.push({ id: commitNode.id, message: commitNode.message });
    cursor = commitNode.parentIds[0];
  }

  return collected.reverse();
}

export function InteractiveRebaseModal({ isOpen, state, baseRef, onApply, onClose }: InteractiveRebaseModalProps) {
  const commits = useMemo(() => getCommitsBetween(state, baseRef), [state, baseRef]);
  const [rows, setRows] = useState<DraftRow[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setRows(
      commits.map((c) => ({
        commitId: c.id,
        originalMessage: c.message,
        action: 'pick',
        newMessage: c.message,
      })),
    );
  }, [isOpen, commits]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateAction = (index: number, action: InteractiveRebaseAction) => {
    setRows((prev) =>
      prev.map((row, i) =>
        i === index
          ? {
              ...row,
              action,
              newMessage: row.newMessage || row.originalMessage,
            }
          : row,
      ),
    );
  };

  const updateMessage = (index: number, newMessage: string) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, newMessage } : row)));
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    setRows((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const current = next[index] as DraftRow;
      next[index] = next[target] as DraftRow;
      next[target] = current;
      return next;
    });
  };

  const handleApply = () => {
    const plan: InteractiveRebaseStep[] = rows.map((row) => {
      if (row.action === 'reword' || row.action === 'squash') {
        return { commitId: row.commitId, action: row.action, newMessage: row.newMessage };
      }
      return { commitId: row.commitId, action: row.action };
    });
    onApply(plan);
  };

  const keptCount = rows.filter((r) => r.action === 'pick' || r.action === 'reword').length;
  const squashedCount = rows.filter((r) => r.action === 'squash' || r.action === 'fixup').length;
  const droppedCount = rows.filter((r) => r.action === 'drop').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="interactive-rebase-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-stone/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-git-plum-soft text-git-plum">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="interactive-rebase-title" className="text-sm font-semibold text-ink">
                Interactive Rebase Planner
              </h2>
              <p className="text-xs text-slate">
                Replaying commits onto <code className="font-mono text-ink">{baseRef}</code> (oldest first)
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" aria-label="Close modal" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto px-5 py-4">
          {rows.length === 0 ? (
            <p className="rounded-lg border border-line bg-canvas p-4 text-center text-sm text-muted">
              No commits found between <code className="font-mono">{baseRef}</code> and HEAD.
            </p>
          ) : (
            rows.map((row, index) => {
              const shortId = row.commitId.slice(0, 7);
              const needsMessage = row.action === 'reword' || row.action === 'squash';
              return (
                <div
                  key={row.commitId}
                  data-testid="rebase-row"
                  className={cx(
                    'space-y-2 rounded-xl border p-3 transition-colors',
                    row.action === 'drop'
                      ? 'border-git-danger/25 bg-git-danger-soft/40'
                      : needsMessage
                        ? 'border-git-plum/25 bg-git-plum-soft/30'
                        : 'border-line bg-canvas/60',
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={index === 0}
                        aria-label={`Move ${shortId} up`}
                        onClick={() => moveRow(index, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={index === rows.length - 1}
                        aria-label={`Move ${shortId} down`}
                        onClick={() => moveRow(index, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>

                    <select
                      aria-label={`Action for ${shortId}`}
                      value={row.action}
                      onChange={(e) => updateAction(index, e.target.value as InteractiveRebaseAction)}
                      className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-xs font-medium text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-plum/30"
                    >
                      {ACTIONS.map((action) => (
                        <option key={action} value={action}>
                          {action}
                        </option>
                      ))}
                    </select>

                    <code className="rounded bg-stone px-1.5 py-0.5 font-mono text-[11px] text-slate">{shortId}</code>
                    <span
                      className={cx(
                        'min-w-0 flex-1 truncate text-xs text-ink',
                        row.action === 'drop' && 'text-muted line-through',
                      )}
                    >
                      {row.originalMessage}
                    </span>
                  </div>

                  {needsMessage ? (
                    <input
                      type="text"
                      aria-label={`Commit message for ${shortId}`}
                      value={row.newMessage}
                      onChange={(e) => updateMessage(index, e.target.value)}
                      placeholder="New commit message"
                      className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-git-plum/30"
                    />
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-stone/40 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate">
            <Badge tone="main">{keptCount} kept</Badge>
            <Badge tone="plum">{squashedCount} folded</Badge>
            <Badge tone="danger">{droppedCount} dropped</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" tone="plum" disabled={rows.length === 0} onClick={handleApply}>
              Apply Rebase
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
