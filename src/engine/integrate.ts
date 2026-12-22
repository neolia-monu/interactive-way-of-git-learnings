/** History-integrating commands: merge, revert, cherry-pick, rebase (plain, --onto, interactive). */
import { isFlag, extractMessages } from './parser';
import {
  ancestors,
  checkoutTree,
  commitRange,
  createCommit,
  currentBranchName,
  describeRef,
  done,
  enterConflictState,
  fail,
  GitError,
  hardResetTree,
  headFiles,
  mergeBase,
  mergeFiles,
  pushReflog,
  recomputeStatuses,
  requireCleanTree,
  requireHead,
  resolveRef,
  sameFiles,
  setHeadCommit,
  shortId,
  tryResolveRef,
  changedPaths,
  type FileMap,
  type HandlerResult,
  type MergeOutcome,
} from './core';
import { moveToBranch, worktreeUsing } from './local';
import type { GitRepoState, InteractiveRebaseStep } from './types';

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

function conflictLines(conflicts: MergeOutcome['conflicts']): string[] {
  return conflicts.map((c) => `CONFLICT (content): Merge conflict in ${c.path}`);
}

/* -------------------------------------------------------------------- merge */

export function merge(state: GitRepoState, args: string[]): HandlerResult {
  if (args.includes('--abort')) {
    if (!state.mergeInProgress) fail('fatal: There is no merge to abort (MERGE_HEAD missing).');
    hardResetTree(state, requireHead(state));
    recomputeStatuses(state);
    return done(['Merge aborted.'], 'merge', 'Aborted the merge', { affectedRef: currentBranchName(state) ?? 'HEAD' });
  }
  const noFf = args.includes('--no-ff');
  const squash = args.includes('--squash');
  const ffOnly = args.includes('--ff-only');
  const { messages, rest } = extractMessages(args);
  const target = rest.find((a) => !isFlag(a));
  if (!target) fail('fatal: No commit specified and merge.defaultToUpstream not set.');
  const targetName = target as string;
  const targetId = tryResolveRef(state, targetName) ?? fail(`merge: ${targetName} - not something we can merge`);
  if (state.mergeInProgress) fail('fatal: You have not concluded your merge (MERGE_HEAD exists).');
  requireCleanTree(state, 'merge');
  const headId = requireHead(state);
  const current = currentBranchName(state);

  if (ancestors(state, headId).has(targetId)) {
    return done(['Already up to date.'], 'merge', 'Already up to date', { affectedRef: current ?? 'HEAD' });
  }
  const canFastForward = ancestors(state, targetId).has(headId);
  if (ffOnly && !canFastForward) fail('fatal: Not possible to fast-forward, aborting.');

  if (canFastForward && !noFf && !squash) {
    const oldId = headId;
    checkoutTree(state, targetId);
    setHeadCommit(state, targetId);
    pushReflog(state, 'merge', `${targetName}: Fast-forward`);
    recomputeStatuses(state);
    const changed = changedPaths(state.commits[oldId]?.files ?? {}, state.commits[targetId]?.files ?? {});
    return done(
      [`Updating ${shortId(oldId)}..${shortId(targetId)}`, 'Fast-forward', ...changed.map((p) => ` ${p}`)],
      'merge',
      `Fast-forwarded ${current ?? 'HEAD'} to ${shortId(targetId)}`,
      { affectedCommitIds: [targetId], affectedRef: current ?? 'HEAD' },
    );
  }

  const baseId = canFastForward ? headId : mergeBase(state, headId, targetId);
  const outcome = mergeFiles(
    baseId ? (state.commits[baseId]?.files ?? {}) : {},
    headFiles(state),
    state.commits[targetId]?.files ?? {},
    { ours: current ?? 'HEAD', theirs: targetName },
  );

  if (squash) {
    if (outcome.conflicts.length > 0) {
      enterConflictState(state, outcome);
      recomputeStatuses(state);
      return done(
        [...conflictLines(outcome.conflicts), 'Squash commit -- not updating HEAD', 'Automatic merge failed; fix conflicts and then commit the result.'],
        'conflict',
        `Squash merge of ${targetName} has conflicts`,
        { affectedCommitIds: [targetId], affectedRef: current ?? 'HEAD' },
      );
    }
    enterConflictState(state, outcome);
    recomputeStatuses(state);
    return done(
      ['Squash commit -- not updating HEAD', 'Automatic merge went well; stopped before committing as requested'],
      'merge',
      `Squashed ${targetName} into the index`,
      { affectedCommitIds: [targetId], affectedRef: current ?? 'HEAD' },
    );
  }

  if (outcome.conflicts.length > 0) {
    enterConflictState(state, outcome, { sourceBranch: targetName, sourceCommitId: targetId });
    recomputeStatuses(state);
    return done(
      [...conflictLines(outcome.conflicts), 'Automatic merge failed; fix conflicts and then commit the result.'],
      'conflict',
      `Merge conflict in ${outcome.conflicts.map((c) => c.path).join(', ')}`,
      { affectedCommitIds: [headId, targetId], affectedRef: current ?? 'HEAD' },
    );
  }

  const remoteLike = targetName.includes('/') && state.remoteBranches[targetName] !== undefined;
  const defaultMessage = remoteLike
    ? `Merge remote-tracking branch '${targetName}'`
    : `Merge branch '${targetName}'${current && current !== 'main' && current !== 'master' ? ` into ${current}` : ''}`;
  const node = createCommit(state, {
    parentIds: [headId, targetId],
    message: messages.join('\n\n') || defaultMessage,
    files: outcome.merged,
  });
  checkoutTree(state, node.id);
  setHeadCommit(state, node.id);
  pushReflog(state, 'merge', `${targetName}: Merge made by the 'ort' strategy.`);
  recomputeStatuses(state);
  return done(
    [`Merge made by the 'ort' strategy.`, ...changedPaths(state.commits[headId]?.files ?? {}, node.files).map((p) => ` ${p}`)],
    'merge',
    `Merged ${targetName} into ${current ?? 'HEAD'}`,
    { affectedCommitIds: [node.id, headId, targetId], affectedRef: current ?? 'HEAD' },
  );
}

/* ----------------------------------------------------- revert / cherry-pick */

type Replay = 'revert' | 'cherry-pick';

function applyOne(state: GitRepoState, kind: Replay, spec: string): string {
  const id = tryResolveRef(state, spec) ?? fail(`fatal: bad revision '${spec}'`);
  const picked = state.commits[id];
  if (!picked) return fail(`fatal: bad revision '${spec}'`);
  if (picked.parentIds.length > 1) fail(`error: commit ${id} is a merge but no -m option was given.`);
  const headId = requireHead(state);
  const ours = headFiles(state);
  const parentFiles = picked.parentIds[0] ? (state.commits[picked.parentIds[0]]?.files ?? {}) : {};
  const label = `${shortId(id)} (${picked.message.split('\n')[0]})`;
  const outcome =
    kind === 'revert'
      ? mergeFiles(picked.files, ours, parentFiles, { ours: 'HEAD', theirs: `parent of ${label}` })
      : mergeFiles(parentFiles, ours, picked.files, { ours: 'HEAD', theirs: label });
  if (outcome.conflicts.length > 0) {
    enterConflictState(state, outcome);
    recomputeStatuses(state);
    throw new ConflictStop(
      [
        ...conflictLines(outcome.conflicts),
        `error: could not ${kind === 'revert' ? 'revert' : 'apply'} ${label}`,
        'hint: after resolving the conflicts, mark them with "git add <file>" and run: git commit -m "<message>"',
      ],
      `${kind === 'revert' ? 'Revert' : 'Cherry-pick'} of ${shortId(id)} has conflicts`,
      [headId, id],
    );
  }
  if (sameFiles(outcome.merged, ours)) {
    fail(
      kind === 'revert'
        ? 'error: nothing to commit: the revert would be empty'
        : 'The previous cherry-pick is now empty, possibly due to conflict resolution.\nnothing to commit, working tree clean',
    );
  }
  const node = createCommit(state, {
    parentIds: [headId],
    message: kind === 'revert' ? `Revert "${picked.message.split('\n')[0]}"` : picked.message,
    author: kind === 'revert' ? undefined : picked.author,
    files: outcome.merged,
  });
  checkoutTree(state, node.id);
  setHeadCommit(state, node.id);
  pushReflog(state, kind, node.message.split('\n')[0] as string);
  recomputeStatuses(state);
  return node.id;
}

class ConflictStop extends Error {
  constructor(
    readonly lines: string[],
    readonly summary: string,
    readonly ids: string[],
  ) {
    super(summary);
  }
}

function replayCommand(state: GitRepoState, kind: Replay, args: string[]): HandlerResult {
  const specs = args.filter((a) => !isFlag(a));
  if (specs.length === 0) fail(`fatal: ${kind} requires at least one commit`);
  if (state.mergeInProgress) fail('fatal: You have not concluded your merge (MERGE_HEAD exists).');
  requireCleanTree(state, kind);
  const created: string[] = [];
  try {
    for (const spec of specs) created.push(applyOne(state, kind, spec));
  } catch (error) {
    if (error instanceof ConflictStop) {
      return done(error.lines, 'conflict', error.summary, { affectedCommitIds: error.ids, affectedRef: currentBranchName(state) ?? 'HEAD' });
    }
    throw error;
  }
  const last = created[created.length - 1] as string;
  return done(
    created.map((id) => `[${currentBranchName(state) ?? 'detached HEAD'} ${id}] ${state.commits[id]?.message.split('\n')[0]}`),
    kind,
    kind === 'revert' ? `Reverted ${specs.join(', ')} with ${shortId(last)}` : `Cherry-picked ${specs.join(', ')} as ${shortId(last)}`,
    { affectedCommitIds: created, affectedRef: currentBranchName(state) ?? 'HEAD' },
  );
}

export const revert = (state: GitRepoState, args: string[]): HandlerResult => replayCommand(state, 'revert', args);
export const cherryPick = (state: GitRepoState, args: string[]): HandlerResult => replayCommand(state, 'cherry-pick', args);

/* ------------------------------------------------------------------- rebase */

type Pending = { message: string; author: string; files: FileMap; isBuggy?: boolean };

function replayOnto(state: GitRepoState, newBaseId: string, commitIds: string[]): { pending: Pending[]; skipped: string[] } {
  let tipFiles = state.commits[newBaseId]?.files ?? {};
  const pending: Pending[] = [];
  const skipped: string[] = [];
  for (const id of commitIds) {
    const node = state.commits[id];
    if (!node) continue;
    if (node.parentIds.length > 1) {
      skipped.push(id);
      continue;
    }
    const parentFiles = node.parentIds[0] ? (state.commits[node.parentIds[0]]?.files ?? {}) : {};
    const outcome = mergeFiles(parentFiles, tipFiles, node.files, { ours: 'HEAD', theirs: describeRef(state, id) });
    if (outcome.conflicts.length > 0) {
      throw new GitError(
        [
          ...conflictLines(outcome.conflicts),
          `error: could not apply ${describeRef(state, id)}`,
          'Rebase stopped on a conflict. The sandbox aborted it and changed nothing; use git merge to practise conflict resolution.',
        ].join('\n'),
        'conflict',
      );
    }
    if (sameFiles(outcome.merged, tipFiles)) {
      skipped.push(id);
      continue;
    }
    pending.push({ message: node.message, author: node.author, files: outcome.merged, isBuggy: node.isBuggy });
    tipFiles = outcome.merged;
  }
  return { pending, skipped };
}

function materialize(state: GitRepoState, baseId: string, pending: Pending[]): { tip: string; created: string[] } {
  let tip = baseId;
  const created: string[] = [];
  for (const item of pending) {
    const node = createCommit(state, { parentIds: [tip], message: item.message, author: item.author, files: item.files, isBuggy: item.isBuggy });
    created.push(node.id);
    tip = node.id;
  }
  return { tip, created };
}

function finishRebase(state: GitRepoState, tip: string, action: string, message: string): void {
  checkoutTree(state, tip);
  setHeadCommit(state, tip);
  pushReflog(state, action, message);
  recomputeStatuses(state);
}

export function rebase(state: GitRepoState, args: string[]): HandlerResult {
  if (args.includes('--abort') || args.includes('--continue') || args.includes('--skip')) {
    fail('fatal: No rebase in progress?');
  }
  const interactive = args.includes('-i') || args.includes('--interactive');
  const ontoIdx = args.indexOf('--onto');
  const positional = args.filter((a, i) => !isFlag(a) && !(ontoIdx >= 0 && i === ontoIdx + 1));

  if (interactive) return interactiveGuidance(state, positional[0]);

  let newBaseSpec: string | undefined;
  let upstreamSpec: string | undefined;
  let branchSpec: string | undefined;
  if (ontoIdx >= 0) {
    newBaseSpec = args[ontoIdx + 1];
    [upstreamSpec, branchSpec] = positional;
    if (!newBaseSpec || !upstreamSpec) fail('usage: git rebase --onto <newbase> <upstream> [<branch>]');
  } else {
    [newBaseSpec, branchSpec] = positional;
    upstreamSpec = newBaseSpec;
    if (!newBaseSpec) fail('usage: git rebase <upstream>');
  }
  const newBaseId = resolveRef(state, newBaseSpec as string);
  const upstreamId = resolveRef(state, upstreamSpec as string);
  requireCleanTree(state, 'rebase');

  if (branchSpec) {
    const tip = state.branches[branchSpec] ?? fail(`fatal: invalid upstream or branch '${branchSpec}'`);
    if (!(state.head.type === 'branch' && state.head.ref === branchSpec)) {
      const used = worktreeUsing(state, branchSpec);
      if (used) fail(`fatal: '${branchSpec}' is already used by worktree at '${used.path}'`);
      moveToBranch(state, branchSpec, tip, false);
    }
  }
  const headId = requireHead(state);
  const label = currentBranchName(state) ?? 'HEAD';

  if (ontoIdx < 0) {
    if (ancestors(state, headId).has(newBaseId)) {
      return done([`Current branch ${label} is up to date.`], 'rebase', `${label} is already up to date`, { affectedRef: label });
    }
    if (ancestors(state, newBaseId).has(headId)) {
      finishRebase(state, newBaseId, 'rebase (finish)', `fast-forward to ${shortId(newBaseId)}`);
      return done([`Successfully rebased and updated refs/heads/${label}.`, 'Fast-forwarded.'], 'rebase', `Fast-forwarded ${label} to ${shortId(newBaseId)}`, {
        affectedCommitIds: [newBaseId],
        affectedRef: label,
      });
    }
  }

  const range = commitRange(state, upstreamId, headId);
  const { pending, skipped } = replayOnto(state, newBaseId, range);
  const { tip, created } = materialize(state, newBaseId, pending);
  finishRebase(state, tip, 'rebase (finish)', `returning to refs/heads/${label}`);
  const lines = [
    ...skipped.map((id) => `dropping ${describeRef(state, id)} -- patch contents already upstream`),
    `Successfully rebased and updated refs/heads/${label}.`,
  ];
  return done(lines, 'rebase', `Rebased ${plural(created.length, 'commit')} onto ${shortId(newBaseId)}`, {
    affectedCommitIds: created.length > 0 ? created : [tip],
    affectedRef: label,
  });
}

function interactiveGuidance(state: GitRepoState, baseSpec: string | undefined): HandlerResult {
  if (!baseSpec) fail('usage: git rebase -i <base>');
  const baseId = resolveRef(state, baseSpec as string);
  const headId = requireHead(state);
  if (!ancestors(state, headId).has(baseId)) fail(`fatal: '${baseSpec}' is not an ancestor of HEAD`);
  const range = commitRange(state, baseId, headId);
  const lines = [
    `Interactive rebase of ${plural(range.length, 'commit')} onto ${shortId(baseId)}.`,
    'Edit the plan (oldest first), then apply it with applyInteractiveRebase.',
    '',
    ...range.map((id) => `pick ${id} ${state.commits[id]?.message.split('\n')[0]}`),
    '',
    '# Commands: pick (keep), reword (edit message), squash (meld, keep both messages),',
    '#           fixup (meld, drop message), drop (remove commit)',
  ];
  return done(lines, 'rebase', `Interactive rebase plan for ${plural(range.length, 'commit')}`, { affectedCommitIds: range });
}

export function interactiveRebase(state: GitRepoState, baseRef: string, plan: InteractiveRebaseStep[]): HandlerResult {
  const baseId = resolveRef(state, baseRef);
  const headId = requireHead(state);
  if (!ancestors(state, headId).has(baseId)) fail(`fatal: '${baseRef}' is not an ancestor of HEAD`);
  requireCleanTree(state, 'rebase');
  const range = new Set(commitRange(state, baseId, headId));
  for (const step of plan) {
    if (!range.has(step.commitId)) fail(`error: commit ${step.commitId} is not part of the rebase range`);
    if ((state.commits[step.commitId]?.parentIds.length ?? 0) > 1) fail(`error: cannot rewrite merge commit ${step.commitId}`);
  }
  let tipFiles = state.commits[baseId]?.files ?? {};
  const pending: Pending[] = [];
  for (const step of plan) {
    if (step.action === 'drop') continue;
    const node = state.commits[step.commitId] as NonNullable<(typeof state.commits)[string]>;
    const parentFiles = node.parentIds[0] ? (state.commits[node.parentIds[0]]?.files ?? {}) : {};
    const outcome = mergeFiles(parentFiles, tipFiles, node.files, { ours: 'HEAD', theirs: describeRef(state, node.id) });
    if (outcome.conflicts.length > 0) {
      fail(`${conflictLines(outcome.conflicts).join('\n')}\nerror: could not apply ${describeRef(state, node.id)}`, 'conflict');
    }
    if (step.action === 'squash' || step.action === 'fixup') {
      const previous = pending[pending.length - 1];
      if (!previous) fail(`error: cannot '${step.action}' without a previous commit`);
      (previous as Pending).files = outcome.merged;
      if (step.action === 'squash') (previous as Pending).message = `${(previous as Pending).message}\n\n${node.message}`;
    } else {
      pending.push({
        message: step.action === 'reword' && step.newMessage ? step.newMessage : node.message,
        author: node.author,
        files: outcome.merged,
        isBuggy: node.isBuggy,
      });
    }
    tipFiles = outcome.merged;
  }
  const { tip, created } = materialize(state, baseId, pending);
  const label = currentBranchName(state) ?? 'HEAD';
  finishRebase(state, tip, 'rebase (interactive)', `finish: returning to refs/heads/${label}`);
  return done(
    [`Successfully rebased and updated refs/heads/${label}.`],
    'rebase',
    `Interactive rebase rewrote ${plural(created.length, 'commit')}`,
    { affectedCommitIds: created.length > 0 ? created : [tip], affectedRef: label },
  );
}
