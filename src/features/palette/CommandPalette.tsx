import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Copy,
  GitBranch,
  Layers,
  Play,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { Badge, Button, cx } from '../../components';
import type { Tone } from '../../components';
import { COMMAND_REFERENCE, fuzzyScore } from '../../data/commands';
import type { CommandReferenceItem, CommandSafety } from '../../data/commands';
import { LESSONS } from '../../data/lessons';
import type { Lesson } from '../../data/lessons';
import { STORIES } from '../../data/stories';
import type { StoryChapter } from '../../data/stories';
import { STRATEGY_LIST } from '../../data/strategies';
import type { StrategyDefinition } from '../../data/strategies';

export type CommandPaletteNavigateOptions = {
  lessonSlug?: string;
  storySlug?: string;
  playgroundCommand?: string;
};

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (path: string, options?: CommandPaletteNavigateOptions) => void;
}

type PaletteSectionId = 'commands' | 'labs' | 'stories' | 'strategies' | 'jumps';

interface QuickJumpItem {
  id: string;
  label: string;
  path: string;
  description: string;
}

const QUICK_JUMPS: QuickJumpItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/',
    description: 'Platform home, learning roadmap, and interactive four-zones overview.',
  },
  {
    id: 'learn',
    label: 'Guided Labs',
    path: '/learn',
    description: '17 hands-on labs from Foundations to Big Tech workflows.',
  },
  {
    id: 'drills',
    label: 'Incident Fire-Drills',
    path: '/drills',
    description: 'Timed production recovery scenarios and postmortem drills.',
  },
  {
    id: 'monorepo',
    label: 'Monorepo Scaling',
    path: '/monorepo',
    description: 'Sparse checkout, partial clones, and Google-scale repository patterns.',
  },
  {
    id: 'story',
    label: 'Story Mode',
    path: '/story',
    description: 'Multi-developer visual narratives showing race conditions and rescues.',
  },
  {
    id: 'strategies',
    label: 'Branching Strategies',
    path: '/strategies',
    description: 'Compare Trunk-Based, GitHub Flow, Release Trains, and GitFlow.',
  },
  {
    id: 'playground',
    label: 'Playground',
    path: '/playground',
    description: 'Open-ended Git sandbox with live DAG and working-tree zones.',
  },
];

type PaletteItem =
  | { uid: string; section: 'commands'; label: string; sublabel: string; score: number; data: CommandReferenceItem }
  | { uid: string; section: 'labs'; label: string; sublabel: string; score: number; data: Lesson }
  | { uid: string; section: 'stories'; label: string; sublabel: string; score: number; data: StoryChapter }
  | { uid: string; section: 'strategies'; label: string; sublabel: string; score: number; data: StrategyDefinition }
  | { uid: string; section: 'jumps'; label: string; sublabel: string; score: number; data: QuickJumpItem };

const SECTION_META: Record<PaletteSectionId, { label: string; order: number }> = {
  commands: { label: 'Commands', order: 0 },
  labs: { label: 'Guided Labs', order: 1 },
  stories: { label: 'Stories', order: 2 },
  strategies: { label: 'Strategies', order: 3 },
  jumps: { label: 'Quick Jumps', order: 4 },
};

const SAFETY_META: Record<CommandSafety, { label: string; tone: Tone; description: string }> = {
  safe: {
    label: 'Safe',
    tone: 'main',
    description: 'Read-only or strictly additive local operation.',
  },
  caution: {
    label: 'Caution',
    tone: 'ochre',
    description: 'Can change working files, create conflicts, or update remotes.',
  },
  'rewrites-history': {
    label: 'Rewrites History',
    tone: 'danger',
    description: 'Replaces commit SHAs or moves branch pointers destructively.',
  },
};

function scorePrimaryAndSecondary(
  query: string,
  primary: string[],
  secondary: string[],
): number {
  const trimmed = query.trim();
  if (!trimmed) return 1;

  let best = 0;
  for (let i = 0; i < primary.length; i += 1) {
    const raw = fuzzyScore(trimmed, primary[i] ?? '');
    const weight = i === 0 ? 3 : 1.75;
    best = Math.max(best, raw * weight);
  }

  for (const field of secondary) {
    const raw = fuzzyScore(trimmed, field);
    // Only allow strong substring matches in long prose descriptions to avoid noisy hits
    if (raw >= 400) {
      best = Math.max(best, raw * 0.85);
    }
  }

  return best;
}

function buildPaletteSections(query: string): Array<{
  id: PaletteSectionId;
  label: string;
  items: PaletteItem[];
}> {
  const trimmed = query.trim();

  const commandItems: PaletteItem[] = COMMAND_REFERENCE.map((cmd) => ({
    uid: `cmd-${cmd.id}`,
    section: 'commands' as const,
    label: cmd.command,
    sublabel: cmd.category,
    score: scorePrimaryAndSecondary(
      trimmed,
      [cmd.command, cmd.syntax, cmd.category],
      [cmd.mentalModel, cmd.example],
    ),
    data: cmd,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const labItems: PaletteItem[] = LESSONS.map((lesson) => ({
    uid: `lab-${lesson.slug}`,
    section: 'labs' as const,
    label: lesson.title,
    sublabel: `${lesson.trackLabel} · Lab ${lesson.number}`,
    score: scorePrimaryAndSecondary(
      trimmed,
      [lesson.title, lesson.slug, lesson.trackLabel],
      [lesson.summary],
    ),
    data: lesson,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const storyItems: PaletteItem[] = STORIES.map((story) => ({
    uid: `story-${story.slug}`,
    section: 'stories' as const,
    label: story.title,
    sublabel: `${story.difficulty} · ${story.estimatedMinutes} min`,
    score: scorePrimaryAndSecondary(
      trimmed,
      [story.title, story.slug, story.concepts.join(' ')],
      [story.subtitle, story.summary],
    ),
    data: story,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const strategyItems: PaletteItem[] = STRATEGY_LIST.map((strategy) => ({
    uid: `strategy-${strategy.id}`,
    section: 'strategies' as const,
    label: strategy.name,
    sublabel: strategy.shortName,
    score: scorePrimaryAndSecondary(
      trimmed,
      [strategy.name, strategy.shortName, strategy.id],
      [strategy.tagline, strategy.summary],
    ),
    data: strategy,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const jumpItems: PaletteItem[] = QUICK_JUMPS.map((jump) => ({
    uid: `jump-${jump.id}`,
    section: 'jumps' as const,
    label: jump.label,
    sublabel: jump.path,
    score: scorePrimaryAndSecondary(trimmed, [jump.label, jump.path], [jump.description]),
    data: jump,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const sections: Array<{ id: PaletteSectionId; label: string; items: PaletteItem[] }> = [
    { id: 'commands' as const, label: SECTION_META.commands.label, items: commandItems },
    { id: 'labs' as const, label: SECTION_META.labs.label, items: labItems },
    { id: 'stories' as const, label: SECTION_META.stories.label, items: storyItems },
    { id: 'strategies' as const, label: SECTION_META.strategies.label, items: strategyItems },
    { id: 'jumps' as const, label: SECTION_META.jumps.label, items: jumpItems },
  ].filter((section) => section.items.length > 0);

  if (trimmed) {
    sections.sort((a, b) => {
      const scoreDiff = (b.items[0]?.score ?? 0) - (a.items[0]?.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return SECTION_META[a.id].order - SECTION_META[b.id].order;
    });
  }

  return sections;
}

function sectionIcon(section: PaletteSectionId) {
  switch (section) {
    case 'commands':
      return <Terminal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'labs':
      return <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'stories':
      return <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'strategies':
      return <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'jumps':
      return <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

export function CommandPalette({ isOpen, onClose, onNavigate }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sections = useMemo(() => buildPaletteSections(query), [query]);
  const flatItems = useMemo(() => sections.flatMap((section) => section.items), [sections]);

  const safeActiveIndex = flatItems.length === 0 ? 0 : Math.min(activeIndex, flatItems.length - 1);
  const activeItem = flatItems[safeActiveIndex];

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    setCopiedId(null);
    inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!activeItem) return;
    const node = optionRefs.current.get(activeItem.uid);
    node?.scrollIntoView?.({ block: 'nearest' });
  }, [activeItem]);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedId(id);
        if (copyTimerRef.current !== null) {
          clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = setTimeout(() => {
          setCopiedId((current) => (current === id ? null : current));
        }, 1600);
      }
    } catch {
      // Clipboard API can be denied in restricted browser contexts; fail silently.
    }
  }, []);

  const executeItem = useCallback(
    (item: PaletteItem) => {
      switch (item.section) {
        case 'commands':
          if (item.data.playgroundCommand) {
            onNavigate('/playground', { playgroundCommand: item.data.playgroundCommand });
            onClose();
          } else if (item.data.relatedLessonSlug) {
            onNavigate('/learn', { lessonSlug: item.data.relatedLessonSlug });
            onClose();
          } else {
            void handleCopy(item.data.id, item.data.syntax);
          }
          break;
        case 'labs':
          onNavigate('/learn', { lessonSlug: item.data.slug });
          onClose();
          break;
        case 'stories':
          onNavigate('/story', { storySlug: item.data.slug });
          onClose();
          break;
        case 'strategies':
          onNavigate('/strategies', undefined);
          onClose();
          break;
        case 'jumps':
          onNavigate(item.data.path, undefined);
          onClose();
          break;
      }
    },
    [handleCopy, onClose, onNavigate],
  );

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (flatItems.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (event.key === 'ArrowUp') {
      if (flatItems.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (event.key === 'Enter') {
      if (!activeItem) return;
      event.preventDefault();
      executeItem(activeItem);
    }
  };

  const handleBackdropClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  if (!isOpen) return null;

  let runningIndex = 0;

  return (
    <div
      data-testid="palette-backdrop"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[8vh] pb-6 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
      >
        {/* Search header */}
        <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="palette-results-listbox"
            aria-activedescendant={activeItem ? `palette-option-${activeItem.uid}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search Git commands, labs, stories, strategies, or pages..."
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
          <kbd className="hidden rounded border border-line bg-stone px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline-block">
            Esc
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-muted transition-colors hover:bg-stone hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Main split view */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          {/* Left results list */}
          <div
            id="palette-results-listbox"
            role="listbox"
            aria-label="Search results"
            className="max-h-[42vh] overflow-y-auto p-2 md:max-h-[60vh]"
          >
            {sections.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <Search className="mb-2 h-6 w-6 text-muted" aria-hidden="true" />
                <p className="text-sm font-medium text-ink">No matching results</p>
                <p className="mt-1 text-xs text-muted">
                  Try searching for a command like <code className="text-slate">reflog</code>, a lab,
                  or <code className="text-slate">worktree</code>.
                </p>
              </div>
            ) : (
              sections.map((section) => (
                <div
                  key={section.id}
                  role="group"
                  aria-label={section.label}
                  className="mb-3 last:mb-0"
                >
                  <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                    {section.label}
                  </div>
                  {section.items.map((item) => {
                    const index = runningIndex;
                    runningIndex += 1;
                    const isActive = index === safeActiveIndex;

                    return (
                      <div
                        key={item.uid}
                        id={`palette-option-${item.uid}`}
                        ref={(el) => {
                          if (el) optionRefs.current.set(item.uid, el);
                          else optionRefs.current.delete(item.uid);
                        }}
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => executeItem(item)}
                        className={cx(
                          'flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isActive ? 'bg-stone text-ink' : 'text-slate hover:bg-stone/60',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cx(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
                              isActive
                                ? 'border-line bg-surface text-ink'
                                : 'border-transparent bg-canvas text-muted',
                            )}
                          >
                            {sectionIcon(item.section)}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={cx(
                                'truncate text-sm font-medium',
                                item.section === 'commands' ? 'font-mono text-[13px]' : '',
                                isActive ? 'text-ink' : 'text-ink/90',
                              )}
                            >
                              {item.label}
                            </p>
                            <p className="truncate text-[11px] text-muted">{item.sublabel}</p>
                          </div>
                        </div>

                        {item.section === 'commands' ? (
                          <Badge tone={SAFETY_META[item.data.safety].tone} size="sm">
                            {SAFETY_META[item.data.safety].label}
                          </Badge>
                        ) : (
                          <ArrowRight
                            className={cx(
                              'h-3.5 w-3.5 shrink-0 transition-opacity',
                              isActive ? 'text-ink opacity-100' : 'opacity-0',
                            )}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Right detail preview */}
          <aside
            data-testid="palette-preview"
            aria-label="Selection preview"
            className="flex flex-col justify-between gap-4 overflow-y-auto border-t border-line bg-canvas/70 p-4 md:max-h-[60vh] md:border-t-0 md:border-l"
          >
            {activeItem ? (
              <PreviewPane
                item={activeItem}
                copiedId={copiedId}
                onCopy={handleCopy}
                onNavigate={onNavigate}
                onClose={onClose}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted">
                Select an item to preview its mental model and actions.
              </div>
            )}
          </aside>
        </div>

        {/* Footer hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-stone/50 px-4 py-2 text-[11px] text-muted">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↑</kbd>
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↓</kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">↵</kbd>
              Execute
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-line bg-surface px-1 py-0.5 text-[10px]">Esc</kbd>
              Close
            </span>
          </div>
          <span>{flatItems.length} result{flatItems.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
}

interface PreviewPaneProps {
  item: PaletteItem;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onNavigate: (path: string, options?: CommandPaletteNavigateOptions) => void;
  onClose: () => void;
}

function PreviewPane({ item, copiedId, onCopy, onNavigate, onClose }: PreviewPaneProps) {
  if (item.section === 'commands') {
    const cmd = item.data;
    const safety = SAFETY_META[cmd.safety];
    const isCopied = copiedId === cmd.id;

    return (
      <>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
                {cmd.category}
              </p>
              <h3 className="mt-0.5 font-mono text-base font-semibold text-ink">{cmd.command}</h3>
            </div>
            <Badge tone={safety.tone} size="md">
              {safety.label}
            </Badge>
          </div>

          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="mb-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
              Syntax
            </p>
            <code className="block break-words font-mono text-xs text-ink">{cmd.syntax}</code>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
              Mental Model
            </p>
            <p className="text-xs leading-relaxed text-slate">{cmd.mentalModel}</p>
          </div>

          <div className="rounded-xl border border-line bg-stone/60 p-3">
            <p className="mb-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
              Example
            </p>
            <code className="block break-words font-mono text-xs text-ink">{cmd.example}</code>
          </div>

          <p className="text-[11px] text-muted">{safety.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void onCopy(cmd.id, cmd.syntax)}
          >
            {isCopied ? (
              <Check className="h-3.5 w-3.5 text-git-main" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isCopied ? 'Copied' : 'Copy'}
          </Button>

          {cmd.relatedLessonSlug ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onNavigate('/learn', { lessonSlug: cmd.relatedLessonSlug });
                onClose();
              }}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Jump to Lab
            </Button>
          ) : null}

          {cmd.playgroundCommand ? (
            <Button
              variant="primary"
              size="sm"
              tone="main"
              onClick={() => {
                onNavigate('/playground', { playgroundCommand: cmd.playgroundCommand });
                onClose();
              }}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Try in Playground
            </Button>
          ) : null}
        </div>
      </>
    );
  }

  if (item.section === 'labs') {
    const lesson = item.data;
    return (
      <>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="cobalt" size="md">
              {lesson.trackLabel}
            </Badge>
            <span className="text-[11px] text-muted">{lesson.estimatedMinutes} min</span>
          </div>
          <h3 className="text-base font-semibold text-ink">{lesson.title}</h3>
          <p className="text-xs leading-relaxed text-slate">{lesson.summary}</p>
          <div className="rounded-xl border border-line bg-surface p-3">
            <p className="mb-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-muted">
              Objective
            </p>
            <p className="text-xs leading-relaxed text-slate">{lesson.objective}</p>
          </div>
        </div>
        <div className="border-t border-line pt-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onNavigate('/learn', { lessonSlug: lesson.slug });
              onClose();
            }}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Open Lab
          </Button>
        </div>
      </>
    );
  }

  if (item.section === 'stories') {
    const story = item.data;
    return (
      <>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="plum" size="md">
              {story.difficulty}
            </Badge>
            <span className="text-[11px] text-muted">{story.estimatedMinutes} min</span>
          </div>
          <h3 className="text-base font-semibold text-ink">{story.title}</h3>
          <p className="text-xs font-medium text-slate">{story.subtitle}</p>
          <p className="text-xs leading-relaxed text-muted">{story.summary}</p>
          <div className="flex flex-wrap gap-1.5">
            {story.concepts.slice(0, 4).map((concept) => (
              <Badge key={concept} tone="neutral" size="sm">
                {concept}
              </Badge>
            ))}
          </div>
        </div>
        <div className="border-t border-line pt-3">
          <Button
            variant="primary"
            size="sm"
            tone="plum"
            onClick={() => {
              onNavigate('/story', { storySlug: story.slug });
              onClose();
            }}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Open Story
          </Button>
        </div>
      </>
    );
  }

  if (item.section === 'strategies') {
    const strategy = item.data;
    return (
      <>
        <div className="space-y-3">
          <Badge tone="ochre" size="md">
            Branching Strategy
          </Badge>
          <h3 className="text-base font-semibold text-ink">{strategy.name}</h3>
          <p className="text-xs font-medium text-slate">{strategy.tagline}</p>
          <p className="text-xs leading-relaxed text-muted">{strategy.summary}</p>
          <div className="rounded-xl border border-line bg-surface p-3 text-xs text-slate">
            <p>
              <span className="font-medium text-ink">Best for:</span> {strategy.comparison.bestFor}
            </p>
            <p className="mt-1">
              <span className="font-medium text-ink">Used by:</span> {strategy.comparison.usedBy}
            </p>
          </div>
        </div>
        <div className="border-t border-line pt-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              onNavigate('/strategies', undefined);
              onClose();
            }}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            Explore Strategies
          </Button>
        </div>
      </>
    );
  }

  const jump = item.data;
  return (
    <>
      <div className="space-y-3">
        <Badge tone="neutral" size="md">
          Quick Jump
        </Badge>
        <h3 className="text-base font-semibold text-ink">{jump.label}</h3>
        <p className="text-xs leading-relaxed text-slate">{jump.description}</p>
        <code className="inline-block rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-xs text-muted">
          {jump.path}
        </code>
      </div>
      <div className="border-t border-line pt-3">
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            onNavigate(jump.path, undefined);
            onClose();
          }}
        >
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          Go to {jump.label}
        </Button>
      </div>
    </>
  );
}
