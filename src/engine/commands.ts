/** Dispatcher: parses a raw terminal line and routes it to the right handler. Always pure. */
import { bisect, worktree } from './misc';
import { parseCommand, type ParsedCommand } from './parser';
import {
  applyResolution,
  add,
  blame,
  branch,
  checkout,
  commit,
  diff,
  edit,
  log,
  reflog,
  reset,
  resolveCommand,
  restore,
  stash,
  status,
  switchCommand,
  tag,
  touch,
} from './local';
import { cherryPick, interactiveRebase, merge, rebase, revert } from './integrate';
import { fetch, pull, push } from './remote';
import { clone, done, fail, finalize, GitError, type HandlerResult } from './core';
import type {
  CommandResult,
  GitRepoState,
  InteractiveRebaseStep,
} from './types';

const GIT_USAGE = [
  'usage: git <command> [<args>]',
  '',
  'Supported: status add restore commit log diff blame branch switch checkout merge',
  '           stash reset revert cherry-pick tag fetch pull push rebase reflog bisect worktree',
  'Sandbox:   touch <file>   edit <file> "<content>"   git resolve <file> --ours|--theirs|--both',
];

function dispatch(state: GitRepoState, parsed: ParsedCommand): HandlerResult {
  const { program, subcommand, args } = parsed;
  if (program === 'touch') return touch(state, args);
  if (program === 'edit') return edit(state, args);
  if (program !== 'git') return fail(`${program}: command not found. Try a git command, touch <file> or edit <file> "<content>".`);

  switch (subcommand) {
    case '':
    case 'help':
    case '--help':
      return done(GIT_USAGE, 'info', 'Git usage');
    case 'status':
      return status(state);
    case 'add':
      return add(state, args);
    case 'restore':
      return restore(state, args);
    case 'commit':
      return commit(state, args);
    case 'log':
      return log(state, args);
    case 'diff':
      return diff(state, args);
    case 'blame':
      return blame(state, args);
    case 'branch':
      return branch(state, args);
    case 'switch':
      return switchCommand(state, args);
    case 'checkout':
      return checkout(state, args);
    case 'merge':
      return merge(state, args);
    case 'resolve':
      return resolveCommand(state, args);
    case 'stash':
      return stash(state, args);
    case 'reset':
      return reset(state, args);
    case 'revert':
      return revert(state, args);
    case 'cherry-pick':
      return cherryPick(state, args);
    case 'tag':
      return tag(state, args);
    case 'fetch':
      return fetch(state, args);
    case 'pull':
      return pull(state, args);
    case 'push':
      return push(state, args);
    case 'rebase':
      return rebase(state, args);
    case 'reflog':
      return reflog(state);
    case 'bisect':
      return bisect(state, args);
    case 'worktree':
      return worktree(state, args);
    default:
      return fail(`git: '${subcommand}' is not a git command. See 'git --help'.`);
  }
}

function errorResult(base: GitRepoState, error: GitError): CommandResult {
  return {
    state: base,
    output: [],
    error: error.message,
    event: { type: error.eventType, summary: error.message.split('\n')[0] as string },
  };
}

/** Runs `operation` on a deep clone of `state`; on a GitError returns the untouched state + error. */
function guarded(
  state: GitRepoState,
  historyEntry: string | null,
  operation: (draft: GitRepoState) => HandlerResult,
): CommandResult {
  const draft = clone(state);
  try {
    const result = operation(draft);
    finalize(draft);
    if (historyEntry) draft.commandHistory.push(historyEntry);
    return { state: draft, output: result.output, event: result.event };
  } catch (error) {
    if (error instanceof GitError) {
      const base = clone(state);
      if (historyEntry) base.commandHistory.push(historyEntry);
      return errorResult(base, error);
    }
    throw error;
  }
}

export function executeGitCommand(state: GitRepoState, rawCommand: string): CommandResult {
  const raw = rawCommand.trim();
  const parsed = parseCommand(raw);
  if (!parsed) return errorResult(clone(state), new GitError('No command entered.'));
  return guarded(state, raw, (draft) => dispatch(draft, parsed));
}

export function resolveConflict(
  state: GitRepoState,
  filePath: string,
  choice: 'ours' | 'theirs' | 'both',
): CommandResult {
  return guarded(state, null, (draft) => applyResolution(draft, filePath, choice));
}

export function applyInteractiveRebase(
  state: GitRepoState,
  baseRef: string,
  plan: InteractiveRebaseStep[],
): CommandResult {
  return guarded(state, null, (draft) => interactiveRebase(draft, baseRef, plan));
}
