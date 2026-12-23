import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialRepo, executeGitCommand } from '../../engine';
import type { GitRepoState } from '../../engine';
import { CommitGraph } from '../git-graph/CommitGraph';

function makeOrphanState(): GitRepoState {
  let state = createInitialRepo('clean');
  state = executeGitCommand(state, 'touch temp.ts').state;
  state = executeGitCommand(state, 'git add temp.ts').state;
  state = executeGitCommand(state, 'git commit -m "Lost experiment"').state;
  state = executeGitCommand(state, 'git reset --hard HEAD~1').state;
  return state;
}

function makeBisectState(): GitRepoState {
  let state = createInitialRepo('bisect-mystery');
  state = executeGitCommand(state, 'git bisect start').state;
  state = executeGitCommand(state, 'git bisect bad HEAD').state;
  state = executeGitCommand(state, 'git bisect good v1.0').state;
  return state;
}

describe('CommitGraph', () => {
  it('renders an SVG DAG with commit nodes, branch pills, HEAD indicator, and Bezier edges', () => {
    const state = createInitialRepo('clean');
    render(<CommitGraph state={state} title="Repository Graph" />);

    expect(screen.getByText('Repository Graph')).toBeInTheDocument();
    const svg = screen.getByRole('img', { name: /repository graph commit graph/i });
    expect(svg).toBeInTheDocument();

    // Clean preset has 3 commits, 2 edges, main, origin/main, HEAD
    const commitButtons = svg.querySelectorAll('g[role="button"]');
    expect(commitButtons.length).toBe(3);

    const paths = svg.querySelectorAll('path[data-edge]');
    expect(paths.length).toBe(2);
    expect(paths[0]?.getAttribute('d')).toContain('C'); // cubic Bezier

    expect(within(svg).getByText('main')).toBeInTheDocument();
    expect(within(svg).getByText('origin/main')).toBeInTheDocument();
    expect(within(svg).getByText('HEAD')).toBeInTheDocument();
  });

  it('renders tag ribbons and remote-only dashed commits/edges', () => {
    const diverged = createInitialRepo('diverged-remote');
    const { container: divContainer } = render(<CommitGraph state={diverged} />);

    expect(divContainer.querySelectorAll('[data-remote-only="true"]').length).toBeGreaterThan(0);
    const dashedEdges = divContainer.querySelectorAll('path[data-edge][stroke-dasharray]');
    expect(dashedEdges.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/remote/i).length).toBeGreaterThan(0);

    const bisect = createInitialRepo('bisect-mystery');
    render(<CommitGraph state={bisect} />);
    expect(screen.getByText('v1.0')).toBeInTheDocument();
  });

  it('renders orphaned commits with translucent dashed styling for reflog lessons', () => {
    const state = makeOrphanState();
    const { container } = render(<CommitGraph state={state} />);

    const orphans = container.querySelectorAll('[data-orphaned="true"]');
    expect(orphans.length).toBe(1);
    const circle = orphans[0]?.querySelector('circle');
    expect(circle?.getAttribute('stroke-dasharray')).toBeTruthy();
    expect(screen.getAllByText(/orphaned/i).length).toBeGreaterThan(0);
  });

  it('renders bisect status indicators (good, bad, current, candidate)', () => {
    const state = makeBisectState();
    const { container } = render(<CommitGraph state={state} />);

    expect(container.querySelectorAll('[data-bisect-status="good"]').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-bisect-status="bad"]').length).toBe(1);
    expect(container.querySelectorAll('[data-bisect-status="current"]').length).toBe(1);
  });

  it('opens an inline detail panel when a commit is clicked and calls onSelectCommit', async () => {
    const user = userEvent.setup();
    const onSelectCommit = vi.fn();
    const state = createInitialRepo('clean');
    const headId = state.branches.main as string;
    const headCommit = state.commits[headId]!;

    render(<CommitGraph state={state} onSelectCommit={onSelectCommit} />);

    const node = screen.getByRole('button', { name: new RegExp(headId.slice(0, 7)) });
    await user.click(node);

    expect(onSelectCommit).toHaveBeenCalledWith(headId);
    const panel = screen.getByRole('region', { name: /commit details/i });
    expect(within(panel).getByText(headCommit.message)).toBeInTheDocument();
    expect(within(panel).getByText(new RegExp(headCommit.author))).toBeInTheDocument();
    expect(within(panel).getByText(headId.slice(0, 7))).toBeInTheDocument();
    expect(within(panel).getByText(/README\.md/)).toBeInTheDocument();

    // Close button resets selection
    await user.click(within(panel).getByRole('button', { name: /close/i }));
    expect(onSelectCommit).toHaveBeenLastCalledWith(null);
  });

  it('supports controlled selectedCommitId, highlightCommitIds, and keyboard selection', async () => {
    const user = userEvent.setup();
    const onSelectCommit = vi.fn();
    const state = createInitialRepo('clean');
    const targetId = state.commitOrder[0]!;
    const targetCommit = state.commits[targetId]!;

    const { container } = render(
      <CommitGraph
        state={state}
        compact
        highlightCommitIds={[targetId]}
        selectedCommitId={targetId}
        onSelectCommit={onSelectCommit}
      />,
    );

    expect(container.querySelector(`[data-highlighted="true"][data-commit-id="${targetId}"]`)).toBeInTheDocument();
    const panel = screen.getByRole('region', { name: /commit details/i });
    expect(within(panel).getByText(targetCommit.message)).toBeInTheDocument();
    expect(within(panel).getByText(/root commit/i)).toBeInTheDocument();

    const node = screen.getByRole('button', { name: new RegExp(targetId.slice(0, 7)) });
    node.focus();
    await user.keyboard('{Enter}');
    expect(onSelectCommit).toHaveBeenCalledWith(null);
  });
});
