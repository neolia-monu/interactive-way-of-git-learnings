import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInitialRepo } from '../../../engine';
import { byMessage, ok, okAll } from '../../../engine/__tests__/helpers';
import { buildGitObjectDatabase } from '../../../engine/internals';
import { GitXRayPanel } from '../index';

describe('GitXRayPanel', () => {
  it('renders summary stats strip, HEAD content, and all view tabs', () => {
    const state = createInitialRepo('clean');
    const db = buildGitObjectDatabase(state);

    render(<GitXRayPanel state={state} />);

    const stats = screen.getByRole('region', { name: /object database summary/i });
    expect(within(stats).getByText(/blobs/i)).toBeInTheDocument();
    expect(within(stats).getByText(/trees/i)).toBeInTheDocument();
    expect(within(stats).getByText(/commits/i)).toBeInTheDocument();
    expect(within(stats).getByText(/reused refs/i)).toBeInTheDocument();
    expect(within(stats).getByText(/dangling/i)).toBeInTheDocument();
    expect(within(stats).getByText(String(db.stats.deduplicatedBlobRefs))).toBeInTheDocument();

    expect(screen.getByText('ref: refs/heads/main')).toBeInTheDocument();

    for (const tabName of ['All', 'Commits', 'Trees', 'Blobs', 'Refs']) {
      expect(screen.getByRole('tab', { name: new RegExp(`^${tabName}$`, 'i') })).toBeInTheDocument();
    }
  });

  it('switches between All, Commits, Trees, Blobs, and Refs tabs', async () => {
    const user = userEvent.setup();
    const state = createInitialRepo('clean');
    state.tags['v1.0'] = { commitId: state.branches.main!, message: 'Release 1.0' };

    render(<GitXRayPanel state={state} />);

    await user.click(screen.getByRole('tab', { name: /^commits$/i }));
    expect(screen.getByRole('tab', { name: /^commits$/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Document usage')).toBeInTheDocument();
    expect(screen.queryByText('refs/remotes/origin/main')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /^trees$/i }));
    expect(screen.getAllByText(/100644 blob/i).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('tab', { name: /^blobs$/i }));
    expect(screen.getAllByText(/Reused ×2/i).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('tab', { name: /^refs$/i }));
    expect(screen.getByText('ref: refs/heads/main')).toBeInTheDocument();
    expect(screen.getByText('refs/heads/main')).toBeInTheDocument();
    expect(screen.getByText('refs/remotes/origin/main')).toBeInTheDocument();
    expect(screen.getByText('refs/tags/v1.0')).toBeInTheDocument();
  });

  it('selects a commit, calls onSelectCommit, and highlights its linked tree and blobs', async () => {
    const user = userEvent.setup();
    const state = createInitialRepo('clean');
    const db = buildGitObjectDatabase(state);
    const targetCommit = byMessage(state, 'Document usage');
    const commitObj = db.commits.find((c) => c.sha === targetCommit.id)!;
    const onSelectCommit = vi.fn();

    render(<GitXRayPanel state={state} onSelectCommit={onSelectCommit} />);

    const commitButton = screen.getByRole('button', { name: new RegExp(targetCommit.id, 'i') });
    await user.click(commitButton);

    expect(onSelectCommit).toHaveBeenCalledWith(targetCommit.id);

    const treeCard = screen.getByTestId(`xray-tree-${commitObj.treeSha}`);
    expect(treeCard).toHaveAttribute('data-highlighted', 'true');

    const tree = db.trees.find((t) => t.sha === commitObj.treeSha)!;
    for (const entry of tree.entries) {
      const blobCard = screen.getByTestId(`xray-blob-${entry.sha}`);
      expect(blobCard).toHaveAttribute('data-highlighted', 'true');
    }

    // Clicking again toggles selection off
    await user.click(commitButton);
    expect(onSelectCommit).toHaveBeenLastCalledWith(null);
  });

  it('shows Dangling · reflog badges for orphaned objects after git reset --hard', () => {
    let state = createInitialRepo('clean');
    state = okAll(state, [
      'touch orphan.txt',
      'edit orphan.txt "lost but in reflog"',
      'git add orphan.txt',
      'git commit -m "Orphan commit"',
    ]);
    state = ok(state, 'git reset --hard HEAD~1');

    render(<GitXRayPanel state={state} />);

    expect(screen.getAllByText(/Dangling · reflog/i).length).toBeGreaterThanOrEqual(1);
  });

  it('expands and collapses blob content preview in a monospace pre block', async () => {
    const user = userEvent.setup();
    const state = createInitialRepo('clean');
    const db = buildGitObjectDatabase(state);
    const appBlob = db.blobs.find((b) => b.paths.includes('src/app.ts'))!;

    render(<GitXRayPanel state={state} />);

    const toggle = screen.getByRole('button', { name: new RegExp(`preview blob ${appBlob.sha}`, 'i') });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/export const app/)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const pre = screen.getByTestId(`xray-blob-preview-${appBlob.sha}`);
    expect(pre.tagName).toBe('PRE');
    expect(pre).toHaveTextContent("export const app = () => 'hello';");

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('displays detached HEAD commit hash literally', () => {
    let state = createInitialRepo('clean');
    state = ok(state, 'git checkout HEAD~1');
    const db = buildGitObjectDatabase(state);

    render(<GitXRayPanel state={state} />);

    const refs = screen.getByRole('region', { name: /references and head/i });
    expect(within(refs).getByText(db.refs.headRaw)).toBeInTheDocument();
    expect(within(refs).getByText(/detached/i)).toBeInTheDocument();
  });
});
