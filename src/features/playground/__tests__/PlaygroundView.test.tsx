import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PlaygroundView } from '../index';

describe('PlaygroundView', () => {
  it('renders preset selector, action controls, CommitGraph, FourZonesBoard, and GitTerminal', () => {
    render(<PlaygroundView />);

    expect(screen.getByRole('heading', { name: /Open Playground/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/repository preset/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /simulate teammate push/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset repo/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /commit history graph|commit graph/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Working Tree/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /Remote origin/i })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /git command input/i })).toBeInTheDocument();
  });

  it('switches repository presets cleanly', async () => {
    const user = userEvent.setup();
    render(<PlaygroundView />);

    const selector = screen.getByLabelText(/repository preset/i);
    await user.selectOptions(selector, 'bisect-mystery');
    expect(selector).toHaveValue('bisect-mystery');
    expect(screen.getAllByText(/Update changelog/i).length).toBeGreaterThanOrEqual(1);
  });

  it('simulates a teammate push adding a remote-only commit and logs the event', async () => {
    const user = userEvent.setup();
    render(<PlaygroundView />);

    await user.click(screen.getByRole('button', { name: /simulate teammate push/i }));
    expect(screen.getAllByText(/teammate/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/unfetched remote/i).length).toBeGreaterThanOrEqual(1);
  });

  it('executes commands and resets the repository back to the active preset', async () => {
    const user = userEvent.setup();
    render(<PlaygroundView />);

    const input = screen.getByRole('textbox', { name: /git command input/i });
    await user.type(input, 'git switch -c sandbox/test{Enter}');
    expect(screen.getAllByText(/sandbox\/test/i).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /reset repo/i }));
    expect(screen.queryByText(/Switched to a new branch 'sandbox\/test'/i)).not.toBeInTheDocument();
  });

  it('opens the interactive rebase modal from the terminal rebase button', async () => {
    const user = userEvent.setup();
    render(<PlaygroundView />);

    await user.click(screen.getByRole('button', { name: /rebase -i/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
