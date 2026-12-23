import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MonorepoScalingView } from '../index';

describe('MonorepoScalingView', () => {
  it('renders semantic h1, 4 lab tabs, delta bars, directory grid, terminal, and Piper matrix', () => {
    render(<MonorepoScalingView />);

    expect(
      screen.getByRole('heading', { level: 1, name: /Big Tech Monorepo Scaling/i }),
    ).toBeInTheDocument();

    const tablist = screen.getByRole('tablist', { name: /monorepo scaling labs/i });
    expect(within(tablist).getAllByRole('tab')).toHaveLength(4);

    // Delta progress bars
    expect(screen.getByText(/Downloaded vs Deferred Objects/i)).toBeInTheDocument();
    expect(screen.getByText(/Materialized Working Tree Files/i)).toBeInTheDocument();

    // Directory grid shows all 5 monorepo folders
    const dirGrid = screen.getByRole('region', { name: /monorepo directory tree/i });
    expect(within(dirGrid).getByText('services/payments')).toBeInTheDocument();
    expect(within(dirGrid).getByText('services/search')).toBeInTheDocument();
    expect(within(dirGrid).getByText('apps/web')).toBeInTheDocument();
    expect(within(dirGrid).getByText('libs/design-system')).toBeInTheDocument();
    expect(within(dirGrid).getByText('vendor/crypto-sdk')).toBeInTheDocument();

    // Reference matrix table
    const table = screen.getByRole('table', {
      name: /When to Use vs Piper \/ CitC Monorepo Conventions/i,
    });
    expect(within(table).getByText(/Partial Clone/i)).toBeInTheDocument();
    expect(within(table).getByText(/Sparse Checkout/i)).toBeInTheDocument();
    expect(within(table).getByText(/Signed Commits/i)).toBeInTheDocument();
  });

  it('runs a quick-run chip, completes lab 1, calls onCompleteLab, and resets cleanly', async () => {
    const user = userEvent.setup();
    const onCompleteLab = vi.fn();
    render(<MonorepoScalingView onCompleteLab={onCompleteLab} />);

    // Initially full 42,000 MB downloaded
    expect(screen.getByTestId('metric-downloaded-mb')).toHaveTextContent('42,000 MB');

    const chip = screen.getByRole('button', {
      name: /git clone --filter=blob:none --depth=1/i,
    });
    await user.click(chip);

    expect(screen.getByTestId('metric-downloaded-mb')).toHaveTextContent('180 MB');
    expect(onCompleteLab).toHaveBeenCalledWith('partial-shallow-clone');
    expect(screen.getByText(/Lab Goal Complete/i)).toBeInTheDocument();

    // Reset restores 42,000 MB
    await user.click(screen.getByRole('button', { name: /Reset Lab/i }));
    expect(screen.getByTestId('metric-downloaded-mb')).toHaveTextContent('42,000 MB');
  });

  it('accepts typed commands in the terminal input and updates directory grid for sparse checkout', async () => {
    const user = userEvent.setup();
    const onCompleteLab = vi.fn();
    render(<MonorepoScalingView onCompleteLab={onCompleteLab} />);

    const tabs = within(screen.getByRole('tablist', { name: /monorepo scaling labs/i })).getAllByRole(
      'tab',
    );
    await user.click(tabs[1]); // sparse-checkout-cone

    const input = screen.getByRole('textbox', { name: /monorepo command input/i });
    await user.type(input, 'git sparse-checkout init --cone{Enter}');
    await user.type(input, 'git sparse-checkout set services/payments{Enter}');

    expect(onCompleteLab).toHaveBeenCalledWith('sparse-checkout-cone');

    const dirGrid = screen.getByRole('region', { name: /monorepo directory tree/i });
    expect(within(dirGrid).getByTestId('dir-status-services/payments')).toHaveTextContent(
      /Materialized/i,
    );
    expect(within(dirGrid).getByTestId('dir-status-apps/web')).toHaveTextContent(
      /Sparse-Skipped/i,
    );
  });

  it('displays completion checkmarks for externally passed completedLabIds', () => {
    render(<MonorepoScalingView completedLabIds={['submodule-pin-recovery']} />);
    const tabs = within(screen.getByRole('tablist', { name: /monorepo scaling labs/i })).getAllByRole(
      'tab',
    );
    expect(tabs[2]).toHaveAttribute('data-completed', 'true');
    expect(tabs[0]).toHaveAttribute('data-completed', 'false');
  });
});
