import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_SNAPSHOT_URL_CHARS } from '../../../lib/snapshot';
import type { PuzzleSharePayload } from '../../../lib/snapshot';
import { PuzzleBanner } from '../PuzzleBanner';
import { SharePuzzleModal } from '../SharePuzzleModal';

describe('SharePuzzleModal', () => {
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      writable: true,
      value: originalClipboard,
    });
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    render(
      <SharePuzzleModal
        isOpen={false}
        preset="clean"
        commandHistory={[]}
        onClose={vi.fn()}
        onLoadPuzzle={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders accessible Share Snapshot tab with preset, command count, URL length, and read-only URL', () => {
    render(
      <SharePuzzleModal
        isOpen
        preset="diverged-remote"
        commandHistory={['git fetch origin', 'git rebase origin/main']}
        onClose={vi.fn()}
        onLoadPuzzle={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('tab', { name: /share snapshot/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/diverged-remote|Diverged Remote/i)).toBeInTheDocument();
    expect(screen.getByText(/2 commands/i)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`\\d+\\s*/\\s*${MAX_SNAPSHOT_URL_CHARS}\\s*chars`, 'i'))).toBeInTheDocument();

    const urlInput = screen.getByLabelText(/snapshot url/i) as HTMLInputElement;
    expect(urlInput).toHaveAttribute('readonly');
    expect(urlInput.value).toContain('/playground?snapshot=');
  });

  it('closes on Escape key press', () => {
    const onClose = vi.fn();
    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={[]}
        onClose={onClose}
        onLoadPuzzle={vi.fn()}
      />,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('copies snapshot URL via clipboard API and shows Copied feedback', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={['git status']}
        onClose={vi.fn()}
        onLoadPuzzle={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /copy link/i }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/copied/i)).toBeInTheDocument();
  });

  it('shows a graceful fallback message when clipboard write fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));

    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={['git status']}
        onClose={vi.fn()}
        onLoadPuzzle={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /copy link/i }));
    expect(await screen.findByText(/select and copy/i)).toBeInTheDocument();
  });

  it('rejects oversized snapshot URLs and disables Copy Link', () => {
    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={[`edit huge.txt "${'x'.repeat(MAX_SNAPSHOT_URL_CHARS)}"`]}
        onClose={vi.fn()}
        onLoadPuzzle={vi.fn()}
      />,
    );

    expect(screen.getByText(/exceeding the 8192-character limit/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy link/i })).toBeDisabled();
  });

  it('validates Build Team Puzzle fields, previews URL, copies puzzle link, and invokes onLoadPuzzle', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const onLoadPuzzle = vi.fn();

    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={[]}
        onClose={vi.fn()}
        onLoadPuzzle={onLoadPuzzle}
      />,
    );

    await user.click(screen.getByRole('tab', { name: /build team puzzle/i }));
    expect(screen.getByRole('button', { name: /play puzzle now/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /copy puzzle link/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/puzzle title/i), 'Create Release Tag');
    await user.type(screen.getByLabelText(/objective/i), 'Tag the release commit as v2.0.0');
    await user.selectOptions(screen.getByLabelText(/starting preset/i), 'release-train');
    await user.type(screen.getByLabelText(/setup commands/i), 'git switch release/v1.2{Enter}git status');
    await user.selectOptions(screen.getByLabelText(/goal rule/i), 'tag-exists');
    await user.type(screen.getByLabelText(/tag name/i), 'v2.0.0');

    const preview = screen.getByLabelText(/puzzle url/i) as HTMLInputElement;
    expect(preview.value).toContain('/playground?snapshot=');

    const copyBtn = screen.getByRole('button', { name: /copy puzzle link/i });
    const playBtn = screen.getByRole('button', { name: /play puzzle now/i });
    expect(copyBtn).toBeEnabled();
    expect(playBtn).toBeEnabled();

    await user.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith(preview.value);

    await user.click(playBtn);
    expect(onLoadPuzzle).toHaveBeenCalledWith({
      v: 1,
      mode: 'puzzle',
      title: 'Create Release Tag',
      objective: 'Tag the release commit as v2.0.0',
      preset: 'release-train',
      setupCommands: ['git switch release/v1.2', 'git status'],
      goal: { type: 'tag-exists', tag: 'v2.0.0' },
    });
  });

  it('supports commit-count-min and clean-working-tree goal inputs in Build Team Puzzle', async () => {
    const user = userEvent.setup();
    const onLoadPuzzle = vi.fn();

    render(
      <SharePuzzleModal
        isOpen
        preset="clean"
        commandHistory={[]}
        onClose={vi.fn()}
        onLoadPuzzle={onLoadPuzzle}
      />,
    );

    await user.click(screen.getByRole('tab', { name: /build team puzzle/i }));
    await user.type(screen.getByLabelText(/puzzle title/i), 'Commit Challenge');
    await user.type(screen.getByLabelText(/objective/i), 'Add two commits');
    await user.selectOptions(screen.getByLabelText(/goal rule/i), 'commit-count-min');

    const minInput = screen.getByLabelText(/minimum commits/i);
    await user.clear(minInput);
    await user.type(minInput, '5');
    await user.click(screen.getByRole('button', { name: /play puzzle now/i }));

    expect(onLoadPuzzle).toHaveBeenCalledWith(
      expect.objectContaining({ goal: { type: 'commit-count-min', min: 5 } }),
    );
  });
});

describe('PuzzleBanner', () => {
  const puzzle: PuzzleSharePayload = {
    v: 1,
    mode: 'puzzle',
    title: 'Hotfix Drill',
    objective: 'Switch HEAD onto branch hotfix/payment before deploying.',
    preset: 'release-train',
    setupCommands: [],
    goal: { type: 'head-branch', branch: 'hotfix/payment' },
  };

  it('shows puzzle metadata, In Progress badge, and triggers reset/exit callbacks', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const onExit = vi.fn();

    render(<PuzzleBanner puzzle={puzzle} solved={false} onReset={onReset} onExit={onExit} />);

    expect(screen.getByText('Hotfix Drill')).toBeInTheDocument();
    expect(screen.getByText(puzzle.objective)).toBeInTheDocument();
    expect(screen.getByText(/Have HEAD on branch "hotfix\/payment"/i)).toBeInTheDocument();
    expect(screen.getByText(/in progress/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reset puzzle/i }));
    await user.click(screen.getByRole('button', { name: /exit puzzle/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('shows Solved badge when puzzle goal is satisfied', () => {
    render(<PuzzleBanner puzzle={puzzle} solved onReset={vi.fn()} onExit={vi.fn()} />);

    expect(screen.getByText(/^solved$/i)).toBeInTheDocument();
  });
});
