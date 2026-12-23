import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandPalette } from '../index';

describe('CommandPalette', () => {
  const writeText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    writeText.mockClear();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    const { container } = render(
      <CommandPalette isOpen={false} onClose={vi.fn()} onNavigate={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders accessible dialog, auto-focuses search input, and lists grouped sections', () => {
    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: /command palette/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const input = screen.getByRole('combobox');
    expect(input).toHaveFocus();

    expect(within(dialog).getByRole('group', { name: 'Commands' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Guided Labs' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Stories' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Strategies' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'Quick Jumps' })).toBeInTheDocument();
  });

  it('includes all required quick jumps including Incident Fire-Drills and Monorepo Scaling', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(<CommandPalette isOpen onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'Incident Fire-Drills');
    await user.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenCalledWith('/drills', undefined);
    expect(onClose).toHaveBeenCalled();
  });

  it('filters across commands, lessons, stories, strategies, and quick jumps', async () => {
    const user = userEvent.setup();
    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);

    const input = screen.getByRole('combobox');

    // Lesson
    await user.type(input, 'Stacked Diffs');
    expect(screen.getByRole('listbox')).toHaveTextContent(/Stacked Diffs/i);

    // Story
    await user.clear(input);
    await user.type(input, 'Force-Push Disaster');
    expect(screen.getByRole('listbox')).toHaveTextContent(/Force-Push Disaster/i);

    // Strategy
    await user.clear(input);
    await user.type(input, 'GitFlow');
    expect(screen.getByRole('listbox')).toHaveTextContent(/GitFlow/i);

    // Quick jump
    await user.clear(input);
    await user.type(input, 'Monorepo Scaling');
    expect(screen.getByRole('listbox')).toHaveTextContent(/Monorepo Scaling/i);
  });

  it('closes on Escape key and on backdrop click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(<CommandPalette isOpen onClose={onClose} onNavigate={vi.fn()} />);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = screen.getByTestId('palette-backdrop');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('supports ArrowDown / ArrowUp keyboard navigation and Enter execution for stories and labs', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(<CommandPalette isOpen onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'race to main');

    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThanOrEqual(1);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    if (options.length > 1) {
      await user.keyboard('{ArrowDown}');
      expect(options[1]).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowUp}');
      expect(options[0]).toHaveAttribute('aria-selected', 'true');
    }

    await user.keyboard('{Enter}');
    expect(onNavigate).toHaveBeenCalledWith('/story', { storySlug: 'race-to-main' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders safety badges (Safe, Caution, Rewrites History) in detail preview', async () => {
    const user = userEvent.setup();
    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);

    const input = screen.getByRole('combobox');

    // Safe
    await user.type(input, 'git status');
    const preview = screen.getByTestId('palette-preview');
    expect(within(preview).getByText('Safe')).toBeInTheDocument();

    // Caution
    await user.clear(input);
    await user.type(input, 'push --force-with-lease');
    expect(within(screen.getByTestId('palette-preview')).getByText('Caution')).toBeInTheDocument();

    // Rewrites History
    await user.clear(input);
    await user.type(input, 'git push --force');
    const options = screen.getAllByRole('option');
    const exactForce = options.find((opt) =>
      opt.textContent?.toLowerCase().includes('git push --force') &&
      !opt.textContent?.toLowerCase().includes('lease'),
    );
    expect(exactForce).toBeDefined();
    fireEvent.mouseEnter(exactForce!);
    expect(
      within(screen.getByTestId('palette-preview')).getByText('Rewrites History'),
    ).toBeInTheDocument();
  });

  it('supports Copy syntax, Jump to Lab, and Try in Playground preview actions', async () => {
    const user = userEvent.setup();
    const copySpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const onNavigate = vi.fn();
    const onClose = vi.fn();

    render(<CommandPalette isOpen onClose={onClose} onNavigate={onNavigate} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'git reflog');

    const preview = screen.getByTestId('palette-preview');

    // Copy syntax
    await user.click(within(preview).getByRole('button', { name: /copy/i }));
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain('reflog');

    // Jump to Lab
    await user.click(within(preview).getByRole('button', { name: /jump to lab/i }));
    expect(onNavigate).toHaveBeenCalledWith('/learn', {
      lessonSlug: '11-reflog-time-travel-rescue',
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Try in Playground
    onNavigate.mockClear();
    onClose.mockClear();
    await user.click(within(preview).getByRole('button', { name: /try in playground/i }));
    expect(onNavigate).toHaveBeenCalledWith('/playground', {
      playgroundCommand: expect.stringContaining('reflog'),
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles clipboard failures gracefully without throwing', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Clipboard blocked'));

    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'git status');

    const preview = screen.getByTestId('palette-preview');
    await user.click(within(preview).getByRole('button', { name: /copy/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows a helpful empty state when nothing matches the query', async () => {
    const user = userEvent.setup();
    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'zzzz-no-matching-entry-9999');

    expect(screen.getByText(/no matching/i)).toBeInTheDocument();
  });

  it('uses dual-theme semantic token classes with no inline hex colors', () => {
    render(<CommandPalette isOpen onClose={vi.fn()} onNavigate={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /command palette/i });
    expect(dialog.className).toContain('bg-surface');
    expect(dialog.className).toContain('border-line');
    expect(dialog.innerHTML).not.toMatch(/style="[^"]*#[0-9a-fA-F]{3,8}/);
  });
});
