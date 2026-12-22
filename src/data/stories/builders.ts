import { executeGitCommand } from '../../engine';
import type { CommandResult, GitRepoState } from '../../engine';
import { DEVELOPER_PALETTE } from './types';
import type { DeveloperId, StoryDeveloperState } from './types';

export function cloneState(state: GitRepoState): GitRepoState {
  return JSON.parse(JSON.stringify(state)) as GitRepoState;
}

export function run(state: GitRepoState, command: string): GitRepoState {
  const result = executeGitCommand(state, command);
  if (result.error) {
    throw new Error(`Story builder command failed: "${command}" -> ${result.error}`);
  }
  return result.state;
}

export function runAll(state: GitRepoState, commands: string[]): GitRepoState {
  return commands.reduce((current, cmd) => run(current, cmd), state);
}

export function runExpectResult(state: GitRepoState, command: string): CommandResult {
  return executeGitCommand(state, command);
}

export function isAncestor(state: GitRepoState, ancestorId: string, descendantId: string): boolean {
  const visited = new Set<string>();
  const stack: string[] = [descendantId];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (current === ancestorId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const node = state.commits[current];
    if (!node) continue;
    for (const parentId of node.parentIds) {
      stack.push(parentId);
    }
  }
  return false;
}

export function makeDev(
  id: DeveloperId,
  role: string,
  state: GitRepoState,
  statusLabel: string,
  lastCommand?: string,
): StoryDeveloperState {
  const palette = DEVELOPER_PALETTE[id];
  const entry: StoryDeveloperState = {
    id,
    name: palette.name,
    role,
    color: palette.color,
    state: cloneState(state),
    statusLabel,
  };
  if (lastCommand !== undefined) {
    entry.lastCommand = lastCommand;
  }
  return entry;
}

export function makeRemoteSnapshot(state: GitRepoState): GitRepoState {
  const next = cloneState(state);
  next.workingTree = {};
  next.stagingArea = {};
  next.conflicts = {};
  next.stash = [];
  next.commandHistory = [];
  return next;
}
