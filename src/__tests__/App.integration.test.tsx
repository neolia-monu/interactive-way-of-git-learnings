import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { LESSONS } from '../data/lessons';

const LESSONS_KEY = 'gitatlas.completedLessons';
const STORIES_KEY = 'gitatlas.completedStories';
const THEME_KEY = 'gitatlas.theme';

describe('App integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('renders the Overview dashboard with live DAG preview, 4 track cards, and feature showcase', () => {
    render(<App />);

    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /Primary navigation/i })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /Start Guided Labs/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Explore Story Mode/i })).toBeInTheDocument();

    // Live SVG Commit DAG preview on Overview
    expect(screen.getByRole('img', { name: /Interactive Commit Graph/i })).toBeInTheDocument();

    // 4 curriculum track cards
    expect(screen.getByRole('link', { name: /Foundations/i })).toHaveTextContent(/3 labs/i);
    expect(screen.getByRole('link', { name: /Day-to-Day Engineering/i })).toHaveTextContent(/4 labs/i);
    expect(screen.getByRole('link', { name: /Advanced Git Mastery/i })).toHaveTextContent(/5 labs/i);
    expect(screen.getByRole('link', { name: /Big Tech & Google-Scale/i })).toHaveTextContent(/5 labs/i);

    // Progress badge starts at 0/17 labs
    expect(screen.getByText('0/17 labs')).toBeInTheDocument();

    // Feature showcase links
    expect(screen.getByRole('link', { name: /5 chapters/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /4 strategies/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Playground/i })).toBeInTheDocument();
  });

  it('navigates across all 5 routes, updates pathname and aria-current, and supports popstate', async () => {
    const user = userEvent.setup();
    render(<App />);

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });

    expect(within(nav).getByRole('link', { name: /^Overview$/i })).toHaveAttribute('aria-current', 'page');

    await user.click(within(nav).getByRole('link', { name: /^Guided Labs$/i }));
    expect(window.location.pathname).toBe('/learn');
    expect(within(nav).getByRole('link', { name: /^Guided Labs$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: /^Stories$/i }));
    expect(window.location.pathname).toBe('/story');
    expect(within(nav).getByRole('link', { name: /^Stories$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /The Race to main/i })).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: /^Strategies$/i }));
    expect(window.location.pathname).toBe('/strategies');
    expect(within(nav).getByRole('link', { name: /^Strategies$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: /Branching Strategies/i })).toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: /^Playground$/i }));
    expect(window.location.pathname).toBe('/playground');
    expect(within(nav).getByRole('link', { name: /^Playground$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /Simulate Teammate Push/i })).toBeInTheDocument();

    // Browser back/forward via popstate
    act(() => {
      window.history.pushState(null, '', '/story');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(within(nav).getByRole('link', { name: /^Stories$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /The Race to main/i })).toBeInTheDocument();

    act(() => {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(within(nav).getByRole('link', { name: /^Overview$/i })).toHaveAttribute('aria-current', 'page');
  });

  it('deep-links from an Overview track card directly into that track first lesson', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('link', { name: /Advanced Git Mastery/i }));
    expect(window.location.pathname).toBe('/learn');
    expect(screen.getByRole('heading', { name: /Interactive Rebase/i })).toBeInTheDocument();
  });

  it('hydrates persisted progress from localStorage and updates views and header count', () => {
    window.localStorage.setItem(LESSONS_KEY, JSON.stringify(['01-four-zones', '02-branches-as-pointers']));
    window.localStorage.setItem(STORIES_KEY, JSON.stringify(['race-to-main']));
    window.history.replaceState(null, '', '/story');

    render(<App />);

    expect(screen.getByText('2/17 labs')).toBeInTheDocument();
    const raceButton = screen.getByRole('button', { name: /The Race to main/i });
    expect(within(raceButton).getByText(/^Completed$/i)).toBeInTheDocument();
  });

  it('persists newly completed lessons to localStorage and increments header progress', async () => {
    const user = userEvent.setup();
    const firstLesson = LESSONS[0]!;
    window.history.replaceState(null, '', '/learn');

    render(<App />);
    expect(screen.getByText('0/17 labs')).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: /Git command input/i });
    for (const command of firstLesson.solutionCommands) {
      await user.type(input, `${command}{Enter}`);
    }

    await waitFor(() => {
      expect(screen.getByText('1/17 labs')).toBeInTheDocument();
    });

    const stored = JSON.parse(window.localStorage.getItem(LESSONS_KEY) ?? '[]') as string[];
    expect(stored).toContain(firstLesson.id);
  });

  it('steps through a story and simulates a strategy action cleanly inside the integrated app', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/story');
    render(<App />);

    expect(screen.getByText(/Step 1 of 6/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next step/i }));
    expect(screen.getByText(/Step 2 of 6/i)).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Primary navigation/i });
    await user.click(within(nav).getByRole('link', { name: /^Strategies$/i }));

    const svg = screen.getByRole('img', { name: /swimlane diagram/i });
    const before = svg.querySelectorAll('circle').length;
    await user.click(screen.getByRole('button', { name: /Ship Feature/i }));
    expect(svg.querySelectorAll('circle').length).toBeGreaterThan(before);
  });

  it('handles corrupted or unavailable localStorage gracefully without throwing', () => {
    window.localStorage.setItem(LESSONS_KEY, '{not-valid-json');
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw new Error('storage disabled');
    });

    expect(() => render(<App />)).not.toThrow();
    expect(screen.getByText('0/17 labs')).toBeInTheDocument();
    getItemSpy.mockRestore();
  });

  it('toggles dark mode in the header, updates html.dark and data-theme, and persists to localStorage', async () => {
    const user = userEvent.setup();
    render(<App />);

    const header = screen.getByRole('banner');
    const toggle = within(header).getByRole('button', { name: /Switch to dark mode/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(toggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(within(header).getByRole('button', { name: /Switch to light mode/i })).toHaveAttribute('aria-pressed', 'true');

    await user.click(within(header).getByRole('button', { name: /Switch to light mode/i }));

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(window.localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('hydrates stored dark mode preference on initial render', () => {
    window.localStorage.setItem(THEME_KEY, 'dark');
    render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.getByRole('button', { name: /Switch to light mode/i })).toHaveAttribute('aria-pressed', 'true');
  });
});
