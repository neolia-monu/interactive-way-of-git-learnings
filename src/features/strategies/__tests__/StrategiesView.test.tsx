import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrategiesView } from '../index';

describe('StrategiesView', () => {
  it('renders the comparator header, 4 strategy tabs, swimlane SVG, and comparison matrix', () => {
    render(<StrategiesView />);

    expect(screen.getByRole('heading', { name: /Branching Strategies/i })).toBeInTheDocument();

    const tablist = screen.getByRole('tablist', { name: /branching strategies/i });
    expect(within(tablist).getByRole('tab', { name: /Trunk-Based/i })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: /GitHub Flow/i })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: /Release Trains/i })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: /GitFlow/i })).toBeInTheDocument();

    expect(screen.getByRole('img', { name: /swimlane diagram/i })).toBeInTheDocument();

    const table = screen.getByRole('table', { name: /strategy comparison matrix/i });
    expect(within(table).getByText(/Branch Lifetime/i)).toBeInTheDocument();
    expect(within(table).getByText(/Hotfix Rule/i)).toBeInTheDocument();
    expect(within(table).getByText(/Watch Out For/i)).toBeInTheDocument();
  });

  it('switches strategies and runs live simulation actions updating the SVG and event log', async () => {
    const user = userEvent.setup();
    render(<StrategiesView />);

    // Switch to Release Trains
    await user.click(screen.getByRole('tab', { name: /Release Trains/i }));
    const initialSvg = screen.getByRole('img', { name: /Release Trains swimlane diagram/i });
    const initialCircles = initialSvg.querySelectorAll('circle').length;

    // Trigger Ship Feature
    await user.click(screen.getByRole('button', { name: /Ship Feature/i }));
    expect(initialSvg.querySelectorAll('circle').length).toBeGreaterThan(initialCircles);
    const afterFeatureCircles = initialSvg.querySelectorAll('circle').length;

    // Trigger P0 Production Hotfix -> should add dashed cherry-pick edge and log message
    await user.click(screen.getByRole('button', { name: /P0 Production Hotfix/i }));
    expect(initialSvg.querySelectorAll('circle').length).toBeGreaterThan(afterFeatureCircles);
    expect(initialSvg.querySelectorAll('path[stroke-dasharray]').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('region', { name: /last simulated action/i })).toHaveTextContent(/cherry-pick/i);

    // Trigger Cut Release
    const afterHotfixCircles = initialSvg.querySelectorAll('circle').length;
    await user.click(screen.getByRole('button', { name: /Cut Release/i }));
    expect(initialSvg.querySelectorAll('circle').length).toBeGreaterThan(afterHotfixCircles);

    // Reset restores initial commit count
    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(initialSvg.querySelectorAll('circle').length).toBe(initialCircles);
  });

  it('supports side-by-side compare mode for any two strategies simultaneously', async () => {
    const user = userEvent.setup();
    render(<StrategiesView />);

    await user.click(screen.getByRole('button', { name: /Compare Side-by-Side/i }));

    expect(screen.getByLabelText(/Left strategy/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Right strategy/i)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Left strategy/i), 'trunk-based');
    await user.selectOptions(screen.getByLabelText(/Right strategy/i), 'gitflow');

    expect(screen.getByRole('img', { name: /Trunk-Based Development swimlane diagram/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /GitFlow swimlane diagram/i })).toBeInTheDocument();

    // Shared simulation action updates both diagrams together
    const leftBefore = screen
      .getByRole('img', { name: /Trunk-Based Development swimlane diagram/i })
      .querySelectorAll('circle').length;
    const rightBefore = screen
      .getByRole('img', { name: /GitFlow swimlane diagram/i })
      .querySelectorAll('circle').length;

    await user.click(screen.getByRole('button', { name: /P0 Production Hotfix/i }));

    expect(
      screen.getByRole('img', { name: /Trunk-Based Development swimlane diagram/i }).querySelectorAll('circle').length,
    ).toBeGreaterThan(leftBefore);
    expect(
      screen.getByRole('img', { name: /GitFlow swimlane diagram/i }).querySelectorAll('circle').length,
    ).toBeGreaterThan(rightBefore);
  });

  it('updates the interactive "Which Strategy Fits Your Team?" decision helper recommendation', async () => {
    const user = userEvent.setup();
    render(<StrategiesView />);

    const helper = screen.getByRole('region', { name: /Which Strategy Fits Your Team\?/i });
    await user.click(within(helper).getByRole('button', { name: /Versioned Releases/i }));
    await user.click(within(helper).getByRole('button', { name: /Long-term LTS/i }));

    expect(within(helper).getByTestId('quiz-recommendation')).toHaveTextContent(/GitFlow/i);

    await user.click(within(helper).getByRole('button', { name: /Scheduled Trains/i }));
    await user.click(within(helper).getByRole('button', { name: /50\+ engineers/i }));
    await user.click(within(helper).getByRole('button', { name: /Recent 2–3 versions/i }));

    expect(within(helper).getByTestId('quiz-recommendation')).toHaveTextContent(/Release Trains/i);
  });
});
