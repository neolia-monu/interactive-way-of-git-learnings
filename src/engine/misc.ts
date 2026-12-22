/** Investigation and parallel-work commands: bisect and worktree. */
import { isFlag } from './parser';
import {
  ancestors,
  checkoutTree,
  currentBranchName,
  describeRef,
  done,
  fail,
  headCommitId,
  pushReflog,
  recomputeStatuses,
  requireHead,
  resolveRef,
  shortId,
  sortByOrder,
  type HandlerResult,
} from './core';
import { isValidBranchName } from './local';
import type { GitRepoState } from './types';

/* ------------------------------------------------------------------- bisect */

function emptyBisect(): GitRepoState['bisect'] {
  return { active: false, goodCommitIds: [], candidates: [] };
}

function checkoutDetached(state: GitRepoState, commitId: string): void {
  const from = currentBranchName(state) ?? shortId(headCommitId(state) ?? '');
  if (headCommitId(state) !== commitId || state.head.type === 'branch') {
    checkoutTree(state, commitId);
    state.head = { type: 'detached', commitId };
    pushReflog(state, 'checkout', `moving from ${from} to ${shortId(commitId)}`);
    recomputeStatuses(state);
  }
}

function advance(state: GitRepoState): HandlerResult {
  const { badCommitId, goodCommitIds } = state.bisect;
  if (!badCommitId || goodCommitIds.length === 0) {
    state.bisect.candidates = [];
    delete state.bisect.currentCommitId;
    const waiting = !badCommitId ? 'a bad commit' : 'a good commit';
    return done([`status: waiting for ${waiting}`], 'bisect', `Bisect is waiting for ${waiting}`);
  }
  const badAnc = ancestors(state, badCommitId);
  const goodAnc = new Set<string>();
  for (const good of goodCommitIds) for (const id of ancestors(state, good)) goodAnc.add(id);
  const candidates = sortByOrder(
    state,
    [...badAnc].filter((id) => !goodAnc.has(id)),
  );
  state.bisect.candidates = candidates;

  if (candidates.length <= 1) {
    const culprit = candidates[0] ?? badCommitId;
    state.bisect.culpritCommitId = culprit;
    state.bisect.currentCommitId = culprit;
    checkoutDetached(state, culprit);
    const node = state.commits[culprit];
    return done(
      [`${culprit} is the first bad commit`, `commit ${culprit}`, `Author: ${node?.author ?? ''}`, '', `    ${node?.message.split('\n')[0] ?? ''}`],
      'bisect',
      `Found the culprit: ${describeRef(state, culprit)}`,
      { affectedCommitIds: [culprit] },
    );
  }

  delete state.bisect.culpritCommitId;
  const set = new Set(candidates);
  let best = candidates[0] as string;
  let bestScore = Infinity;
  for (const id of candidates) {
    if (id === badCommitId) continue;
    const count = [...ancestors(state, id)].filter((a) => set.has(a)).length;
    const score = Math.abs(count - candidates.length / 2);
    if (score < bestScore) {
      best = id;
      bestScore = score;
    }
  }
  state.bisect.currentCommitId = best;
  checkoutDetached(state, best);
  const left = Math.max(0, Math.floor((candidates.length - 1) / 2));
  const steps = Math.max(1, Math.ceil(Math.log2(candidates.length)));
  return done(
    [
      `Bisecting: ${left} revision${left === 1 ? '' : 's'} left to test after this (roughly ${steps} step${steps === 1 ? '' : 's'})`,
      `[${best}] ${state.commits[best]?.message.split('\n')[0] ?? ''}`,
    ],
    'bisect',
    `Test ${shortId(best)} next (${candidates.length} suspects left)`,
    { affectedCommitIds: [best] },
  );
}

function requireActive(state: GitRepoState): void {
  if (!state.bisect.active) fail('You need to start by "git bisect start"');
}

export function bisect(state: GitRepoState, args: string[]): HandlerResult {
  const [sub, ...rest] = args;
  const refs = rest.filter((a) => !isFlag(a));

  if (sub === 'start') {
    if (state.bisect.active) fail('error: You are already bisecting; run "git bisect reset" first.');
    const head = requireHead(state);
    state.bisect = { active: true, goodCommitIds: [], candidates: [] };
    pushReflog(state, 'bisect-start', `from ${currentBranchName(state) ?? head}`);
    if (refs.length > 0) {
      state.bisect.badCommitId = resolveRef(state, refs[0] as string);
      state.bisect.goodCommitIds = refs.slice(1).map((r) => resolveRef(state, r));
      return advance(state);
    }
    return done(['status: waiting for both good and bad commits'], 'bisect', 'Started bisecting');
  }

  if (sub === 'bad' || sub === 'new' || sub === 'good' || sub === 'old') {
    requireActive(state);
    const isBad = sub === 'bad' || sub === 'new';
    const id = refs[0] ? resolveRef(state, refs[0]) : requireHead(state);
    if (isBad) {
      for (const good of state.bisect.goodCommitIds) {
        if (!ancestors(state, id).has(good) || good === id) {
          fail(`error: the bad commit ${shortId(id)} must be a descendant of the good commit ${shortId(good)}`);
        }
      }
      state.bisect.badCommitId = id;
    } else {
      const bad = state.bisect.badCommitId;
      if (bad && (!ancestors(state, bad).has(id) || bad === id)) {
        fail(`error: the good commit ${shortId(id)} is not an ancestor of the bad commit ${shortId(bad)}`);
      }
      if (!state.bisect.goodCommitIds.includes(id)) state.bisect.goodCommitIds.push(id);
    }
    return advance(state);
  }

  if (sub === 'reset') {
    if (!state.bisect.active) fail('We are not bisecting.');
    const start = state.reflog.find((entry) => entry.action === 'bisect-start');
    const origin = start?.message.replace(/^from /, '');
    state.bisect = emptyBisect();
    if (origin) {
      const branchTip = state.branches[origin];
      const targetId = branchTip ?? resolveRef(state, origin);
      const from = currentBranchName(state) ?? shortId(headCommitId(state) ?? '');
      checkoutTree(state, targetId);
      state.head = branchTip ? { type: 'branch', ref: origin } : { type: 'detached', commitId: targetId };
      pushReflog(state, 'checkout', `moving from ${from} to ${branchTip ? origin : shortId(targetId)}`);
      recomputeStatuses(state);
    }
    return done(
      [origin && state.branches[origin] ? `Switched to branch '${origin}'` : 'Bisect reset'],
      'bisect',
      'Finished bisecting and restored HEAD',
    );
  }

  return fail(`usage: git bisect <start|bad|good|reset>${sub ? ` (unknown subcommand '${sub}')` : ''}`);
}

/* ----------------------------------------------------------------- worktree */

const baseName = (path: string): string => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path;

export function worktree(state: GitRepoState, args: string[]): HandlerResult {
  const [sub, ...rest] = args;

  if (sub === 'list') {
    const lines = state.worktrees.map(
      (wt) => `${wt.path.padEnd(16)} ${shortId(wt.headCommitId)} [${wt.branch}]`,
    );
    return done(lines, 'info', `${state.worktrees.length} worktree${state.worktrees.length === 1 ? '' : 's'}`);
  }

  if (sub === 'add') {
    const newBranchIdx = rest.findIndex((a) => a === '-b' || a === '-B');
    const newBranch = newBranchIdx >= 0 ? rest[newBranchIdx + 1] : undefined;
    const positional = rest.filter((a, i) => !isFlag(a) && !(newBranchIdx >= 0 && i === newBranchIdx + 1));
    const [path, ref] = positional;
    if (!path) fail('usage: git worktree add [-b <branch>] <path> [<branch>]');
    if (state.worktrees.some((wt) => wt.path === path)) fail(`fatal: '${path}' already exists`);

    let branch: string;
    if (newBranch) {
      if (!isValidBranchName(newBranch)) fail(`fatal: '${newBranch}' is not a valid branch name`);
      if (state.branches[newBranch]) fail(`fatal: a branch named '${newBranch}' already exists`);
      state.branches[newBranch] = ref ? resolveRef(state, ref) : requireHead(state);
      branch = newBranch;
    } else if (ref) {
      if (!state.branches[ref]) fail(`fatal: invalid reference: ${ref}`);
      branch = ref;
    } else {
      branch = baseName(path as string);
      if (state.branches[branch]) fail(`fatal: a branch named '${branch}' already exists`);
      state.branches[branch] = requireHead(state);
    }
    const holder = state.worktrees.find((wt) => wt.branch === branch);
    const holderPath = state.head.type === 'branch' && state.head.ref === branch ? (state.worktrees.find((w) => w.isMain)?.path ?? '.') : holder?.path;
    if (holderPath !== undefined) fail(`fatal: '${branch}' is already checked out at '${holderPath}'`);
    const tip = state.branches[branch] as string;
    state.worktrees.push({ path: path as string, branch, headCommitId: tip });
    return done(
      [`Preparing worktree (checking out '${branch}')`, `HEAD is now at ${describeRef(state, tip)}`],
      'worktree',
      `Added worktree ${path} on ${branch}`,
      { affectedCommitIds: [tip], affectedRef: branch },
    );
  }

  if (sub === 'remove') {
    const path = rest.find((a) => !isFlag(a));
    if (!path) fail('usage: git worktree remove <path>');
    const index = state.worktrees.findIndex((wt) => wt.path === path);
    if (index < 0) fail(`fatal: '${path}' is not a working tree`);
    if (state.worktrees[index]?.isMain) fail(`fatal: '${path}' is a main working tree`);
    const [removed] = state.worktrees.splice(index, 1);
    return done([], 'worktree', `Removed worktree ${path}`, { affectedRef: removed?.branch });
  }

  if (sub === 'prune') return done([], 'worktree', 'Nothing to prune');
  return fail('usage: git worktree <add|list|remove|prune>');
}
