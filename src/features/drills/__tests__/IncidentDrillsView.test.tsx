import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { INCIDENT_DRILLS } from '../../../data/drills';
import { IncidentDrillsView } from '../index';

function runCommandInTerminal(command: string) {
  const input = screen.getByLabelText(/Git command input/i);
  fireEvent.change(input, { target: { value: command } });
  fireEvent.submit(input.closest('form')!);
}

describe('IncidentDrillsView', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders semantic h1 heading, 4 drill selector cards with severity badges, SLAs, and completion checkmarks', () => {
    render(<IncidentDrillsView completedDrillIds={['p0-bad-deploy-revert', 'p1-bisect-checkout-regression']} />);

    expect(screen.getByRole('heading', { level: 1, name: /Incident Fire-Drills/i })).toBeInTheDocument();

    const selector = screen.getByRole('region', { name: /Select an incident drill/i });
    for (const drill of INCIDENT_DRILLS) {
      expect(within(selector).getByText(drill.title)).toBeInTheDocument();
    }

    expect(within(selector).getAllByText('P0')).toHaveLength(3);
    expect(within(selector).getAllByText('P1')).toHaveLength(1);
    expect(within(selector).getAllByTestId('drill-completed-check')).toHaveLength(2);
    expect(within(selector).getByText(/SLA 2:00/i)).toBeInTheDocument();
    expect(within(selector).getByText(/SLA 2:30/i)).toBeInTheDocument();
    expect(within(selector).getAllByText(/SLA 3:00/i)).toHaveLength(2);
  });

  it('supports timer Start, Pause, and Reset controls in the incident pager banner', () => {
    vi.useFakeTimers();
    render(<IncidentDrillsView />);

    const banner = screen.getByRole('region', { name: /Incident pager banner/i });
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:00');
    expect(within(banner).getByTestId('drill-timer-remaining')).toHaveTextContent('02:00');

    fireEvent.click(within(banner).getByRole('button', { name: /^Start$/i }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:05');
    expect(within(banner).getByTestId('drill-timer-remaining')).toHaveTextContent('01:55');

    fireEvent.click(within(banner).getByRole('button', { name: /^Pause$/i }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:05');

    fireEvent.click(within(banner).getByRole('button', { name: /^Reset$/i }));
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:00');
    expect(within(banner).getByTestId('drill-timer-remaining')).toHaveTextContent('02:00');
  });

  it('switches drills cleanly, resets terminal/hints/timer, and toggles progressive hints', async () => {
    const user = userEvent.setup();
    render(<IncidentDrillsView />);

    // Reveal first hint on drill 1
    await user.click(screen.getByRole('button', { name: /Show hint/i }));
    expect(screen.getByTestId('drill-hints-list')).toBeInTheDocument();
    expect(within(screen.getByTestId('drill-hints-list')).getAllByRole('listitem')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Next hint/i }));
    expect(within(screen.getByTestId('drill-hints-list')).getAllByRole('listitem')).toHaveLength(2);

    // Run a command so terminal has output
    await user.click(screen.getByRole('button', { name: 'git status' }));
    expect(screen.getAllByText(/On branch main/i).length).toBeGreaterThanOrEqual(1);

    // Switch to the bisect drill
    const bisectDrill = INCIDENT_DRILLS.find((d) => d.id === 'p1-bisect-checkout-regression')!;
    await user.click(screen.getByRole('button', { name: new RegExp(bisectDrill.title, 'i') }));

    const banner = screen.getByRole('region', { name: /Incident pager banner/i });
    expect(within(banner).getByText(bisectDrill.pagerAlert)).toBeInTheDocument();
    expect(within(banner).getByTestId('drill-timer-remaining')).toHaveTextContent('03:00');
    expect(screen.queryByTestId('drill-hints-list')).not.toBeInTheDocument();
    expect(screen.queryByText(/On branch main/i)).not.toBeInTheDocument();
  });

  it('resolving a drill auto-pauses timer, calls onCompleteDrill, and shows Met SLA debrief card', () => {
    vi.useFakeTimers();
    const onCompleteDrill = vi.fn();
    render(<IncidentDrillsView onCompleteDrill={onCompleteDrill} />);

    const firstDrill = INCIDENT_DRILLS[0]!;
    const banner = screen.getByRole('region', { name: /Incident pager banner/i });

    fireEvent.click(within(banner).getByRole('button', { name: /^Start$/i }));
    act(() => {
      vi.advanceTimersByTime(12000);
    });
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:12');

    for (const cmd of firstDrill.solutionCommands) {
      runCommandInTerminal(cmd);
    }

    expect(onCompleteDrill).toHaveBeenCalledTimes(1);
    expect(onCompleteDrill).toHaveBeenCalledWith(firstDrill.id);

    // Timer must be auto-paused after resolution
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(within(banner).getByTestId('drill-timer-elapsed')).toHaveTextContent('00:12');

    const debrief = screen.getByRole('region', { name: /Post-Incident Debrief/i });
    expect(within(debrief).getByText(/Met SLA/i)).toBeInTheDocument();
    expect(within(debrief).getByText(/00:12/)).toBeInTheDocument();
    expect(within(debrief).getByText(/Big Tech/i)).toBeInTheDocument();
    for (const step of firstDrill.runbookSteps) {
      expect(within(debrief).getByText(new RegExp(step.slice(0, 12).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument();
    }
  });

  it('shows Over SLA in the debrief when resolved after slaSeconds', () => {
    vi.useFakeTimers();
    render(<IncidentDrillsView />);

    const firstDrill = INCIDENT_DRILLS[0]!;
    const banner = screen.getByRole('region', { name: /Incident pager banner/i });

    fireEvent.click(within(banner).getByRole('button', { name: /^Start$/i }));
    act(() => {
      vi.advanceTimersByTime((firstDrill.slaSeconds + 15) * 1000);
    });

    for (const cmd of firstDrill.solutionCommands) {
      runCommandInTerminal(cmd);
    }

    const debrief = screen.getByRole('region', { name: /Post-Incident Debrief/i });
    expect(within(debrief).getByText(/Over SLA/i)).toBeInTheDocument();
  });
});
