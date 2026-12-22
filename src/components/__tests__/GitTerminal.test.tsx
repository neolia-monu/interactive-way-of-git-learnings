import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialRepo, executeGitCommand } from '../../engine';
import type { VisualEvent } from '../../engine';
import { GitTerminal } from '../terminal/GitTerminal';

describe('GitTerminal', () => {
  it('renders output lines, visual event banner, and submits commands on Enter', async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const state = createInitialRepo('clean');
    const lastEvent: VisualEvent = {
      type: 'commit',
      summary: 'Created commit Add tests on main',
    };

    render(
      <GitTerminal
        state={state}
        onCommand={onCommand}
        outputLines={[
          { id: 1, type: 'command', text: 'git status' },
          { id: 2, type: 'output', text: 'nothing to commit, working tree clean' },
          { id: 3, type: 'error', text: 'fatal: bad revision' },
        ]}
        lastEvent={lastEvent}
        placeholder="Type a git command..."
      />,
    );

    expect(screen.getByText('git status')).toBeInTheDocument();
    expect(screen.getByText('nothing to commit, working tree clean')).toBeInTheDocument();
    expect(screen.getByText('fatal: bad revision')).toBeInTheDocument();
    expect(screen.getByText('commit')).toBeInTheDocument();
    expect(screen.getByText('Created commit Add tests on main')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('Type a git command...');
    await user.type(input, 'git log --oneline{Enter}');

    expect(onCommand).toHaveBeenCalledWith('git log --oneline');
    expect(input).toHaveValue('');
  });

  it('supports ArrowUp and ArrowDown history navigation', async () => {
    const user = userEvent.setup();
    const state = {
      ...createInitialRepo('clean'),
      commandHistory: ['git status', 'git log --oneline'],
    };

    render(<GitTerminal state={state} onCommand={vi.fn()} outputLines={[]} />);

    const input = screen.getByRole('textbox');
    await user.click(input);
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('git log --oneline');
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('git status');
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveValue('git log --oneline');
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveValue('');
  });

  it('runs quick-run suggestion chips and triggers interactive rebase callback', async () => {
    const user = userEvent.setup();
    const onCommand = vi.fn();
    const onOpenInteractiveRebase = vi.fn();
    const state = createInitialRepo('clean');

    render(
      <GitTerminal
        state={state}
        onCommand={onCommand}
        onOpenInteractiveRebase={onOpenInteractiveRebase}
        outputLines={[]}
        suggestions={['git status', 'git branch']}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'git status' }));
    expect(onCommand).toHaveBeenCalledWith('git status');

    await user.click(screen.getByRole('button', { name: /rebase -i/i }));
    expect(onOpenInteractiveRebase).toHaveBeenCalledTimes(1);
  });

  it('renders inline conflict resolution bar and invokes onResolveConflict', async () => {
    const user = userEvent.setup();
    const onResolveConflict = vi.fn();
    let state = createInitialRepo('conflict-arena');
    state = executeGitCommand(state, 'git merge feature/checkout').state;

    render(
      <GitTerminal
        state={state}
        onCommand={vi.fn()}
        onResolveConflict={onResolveConflict}
        outputLines={[]}
      />,
    );

    const bar = screen.getByRole('region', { name: /conflict/i });
    expect(within(bar).getByText('src/checkout.ts')).toBeInTheDocument();

    await user.click(within(bar).getByRole('button', { name: /keep ours/i }));
    expect(onResolveConflict).toHaveBeenLastCalledWith('src/checkout.ts', 'ours');

    await user.click(within(bar).getByRole('button', { name: /keep theirs/i }));
    expect(onResolveConflict).toHaveBeenLastCalledWith('src/checkout.ts', 'theirs');

    await user.click(within(bar).getByRole('button', { name: /keep both/i }));
    expect(onResolveConflict).toHaveBeenLastCalledWith('src/checkout.ts', 'both');
  });

  it('switches between Console, Reflog, Worktrees, and Stash tabs', async () => {
    const user = userEvent.setup();
    let state = createInitialRepo('clean');
    state = executeGitCommand(state, 'touch wip.ts').state;
    state = executeGitCommand(state, 'git add wip.ts').state;
    state = executeGitCommand(state, 'git stash push -m "Save wip"').state;
    state = executeGitCommand(state, 'git branch hotfix').state;
    state = executeGitCommand(state, 'git worktree add ../hotfix hotfix').state;

    render(<GitTerminal state={state} onCommand={vi.fn()} outputLines={[]} />);

    await user.click(screen.getByRole('tab', { name: /reflog/i }));
    expect(screen.getByText(/HEAD@\{0\}/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /worktrees/i }));
    expect(screen.getByText('../hotfix')).toBeInTheDocument();
    expect(screen.getByText('hotfix')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /stash/i }));
    expect(screen.getByText('stash@{0}')).toBeInTheDocument();
    expect(screen.getByText(/Save wip/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /console/i }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });
});
