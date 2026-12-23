import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { buildShareUrl } from '../lib/snapshot';

describe('v1.2.0 integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('opens the Command Palette with Ctrl+K and header button, filters items, and navigates to /drills', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Open via header button
    await user.click(screen.getByRole('button', { name: /Open command palette/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    // Close via Escape
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open via Ctrl+K keyboard shortcut
    await user.keyboard('{Control>}k{/Control}');
    const palette = screen.getByRole('dialog');
    const searchInput = within(palette).getByRole('combobox');
    await user.type(searchInput, 'Incident Fire-Drills');

    await user.click(within(palette).getByRole('option', { name: /Incident Fire-Drills/i }));
    expect(window.location.pathname).toBe('/drills');
    expect(screen.getByRole('heading', { level: 1, name: /Incident Fire-Drills/i })).toBeInTheDocument();
  });

  it('renders IncidentDrillsView at /drills and MonorepoScalingView at /monorepo', () => {
    window.history.replaceState(null, '', '/drills');
    const { unmount } = render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /Incident Fire-Drills/i })).toBeInTheDocument();
    unmount();

    window.history.replaceState(null, '', '/monorepo');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /Big Tech Monorepo Scaling/i })).toBeInTheDocument();
  });

  it('toggles X-Ray Internals in /learn and /playground showing Blobs, Trees, Commits, and HEAD refs', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/learn');
    const { unmount } = render(<App />);

    await user.click(screen.getByRole('button', { name: /X-Ray Internals/i }));
    const xrayTabs = screen.getByRole('tablist', { name: /Git internals view/i });
    expect(within(xrayTabs).getByRole('tab', { name: /Blobs/i })).toBeInTheDocument();
    expect(within(xrayTabs).getByRole('tab', { name: /^Trees/i })).toBeInTheDocument();
    expect(within(xrayTabs).getByRole('tab', { name: /Commits/i })).toBeInTheDocument();
    expect(within(xrayTabs).getByRole('tab', { name: /Refs/i })).toBeInTheDocument();
    expect(screen.getByText(/\.git\/HEAD/i)).toBeInTheDocument();

    // Sidebar also exposes quick link to Monorepo Scaling Track
    await user.click(screen.getByRole('button', { name: /Monorepo Scaling Track/i }));
    expect(window.location.pathname).toBe('/monorepo');
    expect(screen.getByRole('heading', { level: 1, name: /Big Tech Monorepo Scaling/i })).toBeInTheDocument();
    unmount();

    window.history.replaceState(null, '', '/playground');
    render(<App />);
    await user.click(screen.getByRole('button', { name: /X-Ray Internals/i }));
    expect(screen.getByText(/\.git\/HEAD/i)).toBeInTheDocument();
  });

  it('hydrates /playground?snapshot=<puzzle>, displays PuzzleBanner, and evaluates goal completion', async () => {
    const user = userEvent.setup();
    const built = buildShareUrl('https://gitatlas.local/playground', {
      v: 1,
      mode: 'puzzle',
      title: 'Hotfix Branch Challenge',
      objective: 'Create a branch named hotfix/login to start the patch.',
      preset: 'clean',
      setupCommands: [],
      goal: { type: 'branch-exists', branch: 'hotfix/login' },
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;

    const url = new URL(built.url);
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);

    render(<App />);

    expect(screen.getByRole('heading', { name: /Hotfix Branch Challenge/i })).toBeInTheDocument();
    expect(screen.getByText(/In Progress/i)).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: /Git command input/i });
    await user.type(input, 'git branch hotfix/login{Enter}');

    await waitFor(() => {
      expect(screen.getByText(/^Solved$/i)).toBeInTheDocument();
    });
  });

  it('runs a command passed via /playground?cmd= query parameter', async () => {
    window.history.replaceState(null, '', '/playground?cmd=git%20branch%20from-palette');
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText(/from-palette/i).length).toBeGreaterThanOrEqual(2);
    });
  });
});
