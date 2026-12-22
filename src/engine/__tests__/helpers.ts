import { expect } from 'vitest';
import {
  executeGitCommand,
  getHeadCommitId,
  type CommandResult,
  type CommitNode,
  type GitRepoState,
} from '../index';

/** Run one command and return the raw result. */
export function run(state: GitRepoState, command: string): CommandResult {
  return executeGitCommand(state, command);
}

/** Run one command, assert success and return the next state. */
export function ok(state: GitRepoState, command: string): GitRepoState {
  const result = executeGitCommand(state, command);
  expect(result.error, `"${command}" should succeed but failed with: ${result.error}`).toBeUndefined();
  return result.state;
}

/** Run a script of commands in order; every one must succeed. */
export function okAll(state: GitRepoState, commands: string[]): GitRepoState {
  return commands.reduce((current, command) => ok(current, command), state);
}

/** Run one command and assert that it fails; returns the failed result. */
export function bad(state: GitRepoState, command: string): CommandResult {
  const result = executeGitCommand(state, command);
  expect(result.error, `"${command}" should have failed`).toBeTruthy();
  expect(result.event.type).toBe('error');
  return result;
}

export function head(state: GitRepoState): string {
  const id = getHeadCommitId(state);
  expect(id).not.toBeNull();
  return id as string;
}

export function commitOf(state: GitRepoState, ref: string): CommitNode {
  const id = state.branches[ref] ?? state.remoteBranches[ref] ?? ref;
  const node = state.commits[id];
  expect(node, `commit for ${ref}`).toBeDefined();
  return node as CommitNode;
}

/** Find the (non-orphaned preferred) commit with exactly this message. */
export function byMessage(state: GitRepoState, message: string): CommitNode {
  const matches = Object.values(state.commits).filter((c) => c.message === message);
  expect(matches.length, `commit with message "${message}"`).toBeGreaterThan(0);
  return matches.find((c) => !c.orphaned) ?? (matches[0] as CommitNode);
}

/** First-parent messages from a commit id, newest first. */
export function messagesFrom(state: GitRepoState, commitId: string | null | undefined): string[] {
  const out: string[] = [];
  let current = commitId ? state.commits[commitId] : undefined;
  while (current) {
    out.push(current.message);
    const parent = current.parentIds[0];
    current = parent ? state.commits[parent] : undefined;
  }
  return out;
}

export function headMessages(state: GitRepoState): string[] {
  return messagesFrom(state, getHeadCommitId(state));
}

export function branchMessages(state: GitRepoState, branch: string): string[] {
  return messagesFrom(state, state.branches[branch]);
}

export function currentBranch(state: GitRepoState): string | null {
  return state.head.type === 'branch' ? state.head.ref : null;
}

export function joined(result: CommandResult): string {
  return result.output.join('\n');
}
