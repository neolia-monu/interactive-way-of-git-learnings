import { useCallback, useEffect, useState } from 'react';
import { GitBranch, Search } from 'lucide-react';
import { ThemeToggle, cx } from './components';
import { LESSONS } from './data/lessons';
import { IncidentDrillsView } from './features/drills';
import { LearnView } from './features/learn';
import { MonorepoScalingView } from './features/monorepo';
import { OverviewPage } from './features/overview/OverviewPage';
import { CommandPalette } from './features/palette';
import type { CommandPaletteNavigateOptions } from './features/palette';
import { PlaygroundView } from './features/playground';
import { StoryModeView } from './features/story';
import { StrategiesView } from './features/strategies';
import {
  COMPLETED_DRILLS_KEY,
  COMPLETED_LESSONS_KEY,
  COMPLETED_MONOREPO_KEY,
  COMPLETED_STORIES_KEY,
  loadStringList,
  saveStringList,
} from './lib/progress';
import { applyTheme, loadTheme, saveTheme } from './lib/theme';
import type { Theme } from './lib/theme';

type AppRoute =
  | '/'
  | '/learn'
  | '/drills'
  | '/monorepo'
  | '/story'
  | '/strategies'
  | '/playground';

const NAV_ITEMS: Array<{ path: AppRoute; label: string }> = [
  { path: '/', label: 'Overview' },
  { path: '/learn', label: 'Guided Labs' },
  { path: '/drills', label: 'Drills' },
  { path: '/monorepo', label: 'Monorepo' },
  { path: '/story', label: 'Stories' },
  { path: '/strategies', label: 'Strategies' },
  { path: '/playground', label: 'Playground' },
];

function normalizeRoute(pathname: string): AppRoute {
  const cleaned = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  switch (cleaned) {
    case '/learn':
    case '/drills':
    case '/monorepo':
    case '/story':
    case '/strategies':
    case '/playground':
      return cleaned;
    default:
      return '/';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizeRoute(window.location.pathname),
  );
  const [initialLessonSlug, setInitialLessonSlug] = useState<string | undefined>(
    undefined,
  );
  const [initialStorySlug, setInitialStorySlug] = useState<string | undefined>(
    undefined,
  );
  const [playgroundCommand, setPlaygroundCommand] = useState<string | undefined>(
    undefined,
  );
  const [playgroundKey, setPlaygroundKey] = useState(0);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>(() =>
    loadStringList(COMPLETED_LESSONS_KEY),
  );
  const [completedStoryIds, setCompletedStoryIds] = useState<string[]>(() =>
    loadStringList(COMPLETED_STORIES_KEY),
  );
  const [completedDrillIds, setCompletedDrillIds] = useState<string[]>(() =>
    loadStringList(COMPLETED_DRILLS_KEY),
  );
  const [completedMonorepoIds, setCompletedMonorepoIds] = useState<string[]>(() =>
    loadStringList(COMPLETED_MONOREPO_KEY),
  );
  const [theme, setTheme] = useState<Theme>(() => loadTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navigate = useCallback(
    (path: string, options?: CommandPaletteNavigateOptions) => {
      const nextRoute = normalizeRoute(path);
      if (nextRoute === '/learn') {
        setInitialLessonSlug(options?.lessonSlug);
      }
      if (nextRoute === '/story') {
        setInitialStorySlug(options?.storySlug);
      }
      let nextUrl: string = nextRoute;
      if (nextRoute === '/playground') {
        if (options?.playgroundCommand) {
          setPlaygroundCommand(options.playgroundCommand);
          setPlaygroundKey((prev) => prev + 1);
          nextUrl = `/playground?cmd=${encodeURIComponent(options.playgroundCommand)}`;
        } else {
          setPlaygroundCommand(undefined);
        }
      }
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.pushState(null, '', nextUrl);
      }
      setRoute(nextRoute);
      window.scrollTo?.({ top: 0 });
    },
    [],
  );

  const handleCompleteLesson = useCallback((id: string) => {
    setCompletedLessonIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveStringList(COMPLETED_LESSONS_KEY, next);
      return next;
    });
  }, []);

  const handleCompleteStory = useCallback((id: string) => {
    setCompletedStoryIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveStringList(COMPLETED_STORIES_KEY, next);
      return next;
    });
  }, []);

  const handleCompleteDrill = useCallback((id: string) => {
    setCompletedDrillIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveStringList(COMPLETED_DRILLS_KEY, next);
      return next;
    });
  }, []);

  const handleCompleteMonorepo = useCallback((id: string) => {
    setCompletedMonorepoIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveStringList(COMPLETED_MONOREPO_KEY, next);
      return next;
    });
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-surface focus:outline-none"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
          <a
            href="/"
            onClick={(event) => {
              event.preventDefault();
              navigate('/');
            }}
            className="order-1 flex shrink-0 items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-git-main-soft text-git-main">
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight text-ink">
              GitAtlas
            </span>
          </a>

          <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
            <button
              type="button"
              onClick={() => setIsPaletteOpen(true)}
              aria-label="Open command palette"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-stone px-2.5 text-xs font-medium text-slate transition-colors hover:border-slate/40 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 font-mono text-[10px] leading-none text-muted">
                ⌘K
              </kbd>
            </button>

            <a
              href="/learn"
              onClick={(event) => {
                event.preventDefault();
                navigate('/learn');
              }}
              className="hidden shrink-0 items-center gap-1.5 rounded-full border border-line bg-stone px-2.5 py-1 font-mono text-xs text-slate transition-colors hover:border-slate/40 hover:text-ink sm:inline-flex"
              aria-label={`Progress: ${completedLessonIds.length} of ${LESSONS.length} labs completed`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full bg-git-main"
                aria-hidden="true"
              />
              {completedLessonIds.length}/{LESSONS.length} labs
            </a>

            <ThemeToggle theme={theme} onToggle={handleToggleTheme} />
          </div>

          <nav
            aria-label="Primary navigation"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:pb-0"
          >
            {NAV_ITEMS.map((item) => {
              const active = route === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  aria-current={active ? 'page' : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    navigate(item.path);
                  }}
                  className={cx(
                    'whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30',
                    active
                      ? 'bg-stone text-ink'
                      : 'text-slate hover:bg-stone/60 hover:text-ink',
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {route === '/' ? (
          <OverviewPage
            completedLessonIds={completedLessonIds}
            completedStoryIds={completedStoryIds}
            completedDrillIds={completedDrillIds}
            completedMonorepoIds={completedMonorepoIds}
            onNavigate={navigate}
            onOpenPalette={() => setIsPaletteOpen(true)}
          />
        ) : null}

        {route === '/learn' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <LearnView
              key={initialLessonSlug ?? 'default-learn'}
              completedLessonIds={completedLessonIds}
              onCompleteLesson={handleCompleteLesson}
              initialLessonSlug={initialLessonSlug}
              onOpenMonorepo={() => navigate('/monorepo')}
            />
          </div>
        ) : null}

        {route === '/drills' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <IncidentDrillsView
              completedDrillIds={completedDrillIds}
              onCompleteDrill={handleCompleteDrill}
            />
          </div>
        ) : null}

        {route === '/monorepo' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <MonorepoScalingView
              completedLabIds={completedMonorepoIds}
              onCompleteLab={handleCompleteMonorepo}
            />
          </div>
        ) : null}

        {route === '/story' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <StoryModeView
              key={initialStorySlug ?? 'default-story'}
              completedStoryIds={completedStoryIds}
              onCompleteStory={handleCompleteStory}
              initialStorySlug={initialStorySlug}
            />
          </div>
        ) : null}

        {route === '/strategies' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <StrategiesView />
          </div>
        ) : null}

        {route === '/playground' ? (
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <PlaygroundView
              key={playgroundKey}
              initialCommand={playgroundCommand}
            />
          </div>
        ) : null}
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted sm:px-6">
          <span>
            GitAtlas — Minimal visual Git lab. Progress is saved locally in your
            browser.
          </span>
          <a
            href="https://github.com/neolia-monu/interactive-way-of-git-learnings"
            target="_blank"
            rel="noreferrer"
            className="font-mono text-slate underline decoration-line underline-offset-4 hover:text-ink"
          >
            neolia-monu/interactive-way-of-git-learnings
          </a>
        </div>
      </footer>

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onNavigate={navigate}
      />
    </div>
  );
}
