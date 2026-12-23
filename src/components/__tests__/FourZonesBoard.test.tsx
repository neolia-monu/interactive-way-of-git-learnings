import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { createInitialRepo, executeGitCommand } from '../../engine';
import { FourZonesBoard } from '../zones/FourZonesBoard';

describe('FourZonesBoard', () => {
  it('renders all four mental model zones with directional flow', () => {
    const state = createInitialRepo('clean');
    render(<FourZonesBoard state={state} />);

    expect(screen.getByRole('region', { name: /working tree/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /staging area/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /local repo/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /remote origin/i })).toBeInTheDocument();
    expect(screen.getByText(/synced/i)).toBeInTheDocument();
  });

  it('displays untracked, modified, staged, and clean status chips across zones', () => {
    let state = createInitialRepo('clean');
    state = executeGitCommand(state, 'touch notes.md').state;
    state = executeGitCommand(state, 'edit README.md "updated readme"').state;
    state = executeGitCommand(state, 'touch staged.ts').state;
    state = executeGitCommand(state, 'git add staged.ts').state;

    render(<FourZonesBoard state={state} />);

    const working = screen.getByRole('region', { name: /working tree/i });
    expect(within(working).getByText('notes.md')).toBeInTheDocument();
    expect(within(working).getByText('untracked')).toBeInTheDocument();
    expect(within(working).getByText('README.md')).toBeInTheDocument();
    expect(within(working).getByText('modified')).toBeInTheDocument();

    const staging = screen.getByRole('region', { name: /staging area/i });
    expect(within(staging).getByText('staged.ts')).toBeInTheDocument();
    expect(within(staging).getByText('staged')).toBeInTheDocument();

    // src/app.ts remains clean
    expect(screen.getAllByText('clean').length).toBeGreaterThan(0);
  });

  it('highlights conflicted files in the working tree', () => {
    let state = createInitialRepo('conflict-arena');
    state = executeGitCommand(state, 'git merge feature/checkout').state;

    render(<FourZonesBoard state={state} />);

    const working = screen.getByRole('region', { name: /working tree/i });
    expect(within(working).getByText('src/checkout.ts')).toBeInTheDocument();
    expect(within(working).getByText('conflicted')).toBeInTheDocument();
  });

  it('reports ahead and behind counts when local and remote diverge', () => {
    let state = createInitialRepo('diverged-remote');
    state = executeGitCommand(state, 'git fetch origin').state;

    render(<FourZonesBoard state={state} />);

    const remote = screen.getByRole('region', { name: /remote origin/i });
    expect(within(remote).getByText(/2 ahead/i)).toBeInTheDocument();
    expect(within(remote).getByText(/2 behind/i)).toBeInTheDocument();
  });

  it('shows unfetched remote-only commits indicator and supports compact mode', () => {
    const state = createInitialRepo('diverged-remote');
    const { container } = render(<FourZonesBoard state={state} compact />);

    expect(container.firstElementChild?.getAttribute('data-compact')).toBe('true');
    const remote = screen.getByRole('region', { name: /remote origin/i });
    expect(within(remote).getByText(/2.*remote/i)).toBeInTheDocument();
  });
});
