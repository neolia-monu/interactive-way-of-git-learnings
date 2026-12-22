/** Remote commands: fetch, pull, push and the simulateRemoteCommit sandbox helper. */
import { isFlag } from './parser';
import {
  ancestors,
  clone,
  createCommit,
  currentBranchName,
  done,
  fail,
  finalize,
  headCommitId,
  remoteChain,
  remoteTip,
  shortId,
  tryResolveRef,
  type HandlerResult,
} from './core';
import { merge, rebase } from './integrate';
import type { GitRepoState } from './types';

function requireOrigin(name: string | undefined): void {
  if (name && name !== 'origin') fail(`fatal: '${name}' does not appear to be a git repository`);
}

function pruneRemoteOnly(state: GitRepoState): void {
  const seen = new Set<string>();
  for (const tip of Object.values(state.remoteBranches)) for (const id of ancestors(state, tip)) seen.add(id);
  state.remoteOnlyCommitIds = state.remoteOnlyCommitIds.filter((id) => !seen.has(id));
}

export function doFetch(state: GitRepoState): { lines: string[]; updated: string[] } {
  const lines: string[] = [];
  const updated: string[] = [];
  for (const name of Object.keys(state.remoteBranches).sort()) {
    const tracking = state.remoteBranches[name] as string;
    const tip = remoteTip(state, name) as string;
    if (tip === tracking) continue;
    state.remoteBranches[name] = tip;
    updated.push(tip);
    lines.push(`   ${shortId(tracking)}..${shortId(tip)}  ${name.replace(/^origin\//, '')} -> ${name}`);
  }
  pruneRemoteOnly(state);
  return { lines, updated };
}

export function fetch(state: GitRepoState, args: string[]): HandlerResult {
  requireOrigin(args.find((a) => !isFlag(a)));
  const { lines, updated } = doFetch(state);
  return done(
    lines.length > 0 ? ['From origin', ...lines] : [],
    'fetch',
    updated.length > 0 ? `Fetched ${updated.length} update${updated.length === 1 ? '' : 's'} from origin` : 'Already up to date with origin',
    { affectedCommitIds: updated },
  );
}

export function pull(state: GitRepoState, args: string[]): HandlerResult {
  const useRebase = (args.includes('--rebase') || args.includes('-r')) && !args.includes('--no-rebase');
  const positional = args.filter((a) => !isFlag(a));
  requireOrigin(positional[0]);
  const branch = positional[1] ?? currentBranchName(state) ?? fail('You are not currently on a branch.\nPlease specify which branch you want to merge with.');
  const remoteName = `origin/${branch}`;
  if (!state.remoteBranches[remoteName] && remoteTip(state, remoteName) === undefined) {
    fail(`There is no tracking information for the current branch.\nfatal: couldn't find remote ref ${branch}`);
  }
  const fetched = doFetch(state);
  const prefix = fetched.lines.length > 0 ? ['From origin', ...fetched.lines] : [];
  const result = useRebase ? rebase(state, [remoteName]) : merge(state, [remoteName]);
  return { output: [...prefix, ...result.output], event: result.event };
}

export function push(state: GitRepoState, args: string[]): HandlerResult {
  const force = args.includes('--force') || args.includes('-f');
  const lease = args.some((a) => a === '--force-with-lease' || a.startsWith('--force-with-lease='));
  const tagsOnly = args.includes('--tags');
  const positional = args.filter((a) => !isFlag(a));
  if (positional.length > 0) requireOrigin(positional[0] === 'origin' ? undefined : positional[0]);
  const spec = positional[0] === 'origin' ? positional[1] : undefined;

  if (spec && state.tags[spec] && !state.branches[spec]) {
    return done([`To origin`, ` * [new tag]         ${spec} -> ${spec}`], 'push', `Pushed tag ${spec}`, { affectedRef: spec });
  }
  if (tagsOnly && !spec) {
    const names = Object.keys(state.tags).sort();
    return done(['To origin', ...names.map((n) => ` * [new tag]         ${n} -> ${n}`)], 'push', `Pushed ${names.length} tag(s)`);
  }

  const [localName, remoteBranchName] = spec ? (spec.includes(':') ? (spec.split(':') as [string, string]) : [spec, spec]) : [undefined, undefined];
  const current = currentBranchName(state);
  const local = localName ?? current ?? fail('fatal: You are not currently on a branch.');
  const remoteBranch = remoteBranchName ?? (local as string);
  const remoteName = `origin/${remoteBranch}`;
  const setUpstream = args.includes('-u') || args.includes('--set-upstream');

  const localTip = state.branches[local as string];
  if (!localTip) return fail(`error: src refspec ${local} does not match any\nerror: failed to push some refs to 'origin'`);

  if (!spec && !state.remoteBranches[remoteName] && !setUpstream) {
    fail(
      `fatal: The current branch ${local} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream origin ${local}`,
    );
  }

  const tracking = state.remoteBranches[remoteName];
  if (!tracking) {
    state.remoteBranches[remoteName] = localTip;
    return done(
      ['To origin', ` * [new branch]      ${local} -> ${remoteBranch}`, ...(setUpstream ? [`branch '${local}' set up to track 'origin/${remoteBranch}'.`] : [])],
      'push',
      `Published ${local} to ${remoteName}`,
      { affectedCommitIds: [localTip], affectedRef: remoteName },
    );
  }

  const tip = remoteTip(state, remoteName) as string;
  if (tip === localTip && tracking === localTip) {
    return done(['Everything up-to-date'], 'push', 'Everything up-to-date', { affectedRef: remoteName });
  }
  const fastForward = ancestors(state, localTip).has(tip);
  if (!fastForward) {
    const unseen = tip !== tracking;
    if (!force) {
      if (lease) {
        if (unseen) rejectPush(local as string, remoteBranch, 'stale info');
      } else {
        rejectPush(local as string, remoteBranch, unseen ? 'fetch first' : 'non-fast-forward');
      }
    }
    const dropped = new Set(remoteChain(state, remoteName));
    state.remoteOnlyCommitIds = state.remoteOnlyCommitIds.filter((id) => !dropped.has(id));
  }
  const old = tracking;
  state.remoteBranches[remoteName] = localTip;
  pruneRemoteOnly(state);
  const verb = fastForward ? '' : '+';
  return done(
    ['To origin', ` ${fastForward ? ' ' : '+'} ${shortId(old)}${fastForward ? '..' : '...'}${shortId(localTip)}  ${local} -> ${remoteBranch}${verb ? ' (forced update)' : ''}`],
    'push',
    fastForward ? `Pushed ${local} to ${remoteName}` : `Force-pushed ${local} to ${remoteName}`,
    { affectedCommitIds: [localTip], affectedRef: remoteName },
  );
}

function rejectPush(local: string, remote: string, reason: string): never {
  return fail(
    `To origin\n ! [rejected]        ${local} -> ${remote} (${reason})\nerror: failed to push some refs to 'origin'\nhint: Updates were rejected because the remote contains work that you do not have locally. Integrate it with "git pull" (or "git pull --rebase") first.`,
  );
}

/** Sandbox helper: a teammate pushes a commit to `origin/<branch>` that we have not fetched yet. */
export function simulateRemoteCommit(
  state: GitRepoState,
  branch: string,
  message: string,
  author: string,
  files?: Record<string, string>,
): GitRepoState {
  const next = clone(state);
  const name = branch.replace(/^origin\//, '');
  const remoteName = `origin/${name}`;
  let parentId = remoteTip(next, remoteName);
  if (!parentId) {
    parentId = next.branches[name] ?? headCommitId(next) ?? undefined;
    if (parentId) next.remoteBranches[remoteName] = parentId;
  }
  const parentFiles = parentId ? (next.commits[parentId]?.files ?? {}) : {};
  const added = files ?? { [`remote/update-${next.commitOrder.length}.md`]: `${message}\n` };
  const node = createCommit(next, {
    parentIds: parentId ? [parentId] : [],
    message,
    author,
    files: { ...parentFiles, ...added },
  });
  next.remoteOnlyCommitIds.push(node.id);
  finalize(next);
  return next;
}

export { tryResolveRef };
