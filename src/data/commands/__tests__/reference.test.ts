import { describe, expect, it } from 'vitest';
import { getLessonBySlug } from '../../lessons';
import {
  COMMAND_CATEGORIES,
  COMMAND_REFERENCE,
  fuzzyScore,
  searchCommands,
  type CommandCategory,
} from '../index';

const EXPECTED_CATEGORIES: CommandCategory[] = [
  'Foundations',
  'Branching',
  'Day-to-Day',
  'Remote',
  'Advanced',
  'Big Tech',
];

const REQUIRED_COMMANDS = [
  'status',
  'add',
  'restore',
  'commit',
  'commit --amend',
  'log',
  'diff',
  'blame',
  'branch',
  'switch',
  'checkout',
  'merge',
  'merge --no-ff',
  'stash',
  'reset --soft/--mixed/--hard',
  'revert',
  'cherry-pick',
  'tag',
  'fetch',
  'pull --rebase',
  'push --force-with-lease',
  'push --force',
  'rebase',
  'rebase -i',
  'rebase --onto',
  'reflog',
  'bisect',
  'worktree',
  'sparse-checkout',
  'clone --filter=blob:none',
  'submodule update',
  'commit -S',
];

describe('COMMAND_REFERENCE', () => {
  it('contains 32 curated unique commands spanning all 6 categories', () => {
    expect(COMMAND_REFERENCE.length).toBe(32);
    expect(COMMAND_CATEGORIES).toEqual(EXPECTED_CATEGORIES);

    const ids = new Set(COMMAND_REFERENCE.map((item) => item.id));
    expect(ids.size).toBe(COMMAND_REFERENCE.length);

    for (const category of EXPECTED_CATEGORIES) {
      const count = COMMAND_REFERENCE.filter((item) => item.category === category).length;
      expect(count, `Expected at least 1 command in category "${category}"`).toBeGreaterThanOrEqual(1);
    }
  });

  it('includes every required Git command', () => {
    const names = COMMAND_REFERENCE.map((item) => item.command.toLowerCase());
    for (const req of REQUIRED_COMMANDS) {
      const found = names.some((name) => name.includes(req.toLowerCase()));
      expect(found, `Missing required command "${req}"`).toBe(true);
    }
  });

  it('provides complete metadata and valid safety levels for every entry', () => {
    const validSafety = new Set(['safe', 'caution', 'rewrites-history']);
    for (const item of COMMAND_REFERENCE) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.command.trim().length).toBeGreaterThan(0);
      expect(item.syntax.trim().length).toBeGreaterThan(0);
      expect(item.mentalModel.trim().length).toBeGreaterThan(15);
      expect(item.example.trim().length).toBeGreaterThan(0);
      expect(validSafety.has(item.safety), `Invalid safety "${item.safety}" on ${item.id}`).toBe(true);
    }
  });

  it('links relatedLessonSlug strictly to real lesson slugs', () => {
    const linked = COMMAND_REFERENCE.filter((item) => item.relatedLessonSlug !== undefined);
    expect(linked.length).toBeGreaterThanOrEqual(10);

    for (const item of linked) {
      const lesson = getLessonBySlug(item.relatedLessonSlug!);
      expect(
        lesson,
        `Command "${item.command}" references unknown lesson slug "${item.relatedLessonSlug}"`,
      ).toBeDefined();
    }
  });

  it('marks destructive/history-rewriting commands with appropriate safety badges', () => {
    const byCmd = (needle: string) =>
      COMMAND_REFERENCE.find((item) => item.command.toLowerCase() === needle.toLowerCase());

    expect(byCmd('git status')?.safety).toBe('safe');
    expect(byCmd('git push --force')?.safety).toBe('rewrites-history');
    expect(byCmd('git rebase -i')?.safety).toBe('rewrites-history');
    expect(byCmd('git push --force-with-lease')?.safety).toBe('caution');
  });
});

describe('fuzzyScore & searchCommands', () => {
  it('returns positive score for empty, exact, substring, and subsequence matches', () => {
    expect(fuzzyScore('', 'git status')).toBeGreaterThan(0);
    expect(fuzzyScore('rebase', 'git rebase')).toBeGreaterThan(fuzzyScore('rbs', 'git rebase'));
    expect(fuzzyScore('git status', 'git status')).toBeGreaterThan(fuzzyScore('stat', 'git status'));
    expect(fuzzyScore('xyzzy-nope', 'git status')).toBe(0);
  });

  it('ranks exact/prefix command matches first and returns all on empty query', () => {
    expect(searchCommands('')).toHaveLength(COMMAND_REFERENCE.length);
    expect(searchCommands('   ')).toHaveLength(COMMAND_REFERENCE.length);

    const reflogResults = searchCommands('reflog');
    expect(reflogResults.length).toBeGreaterThanOrEqual(1);
    expect(reflogResults[0]?.command).toContain('reflog');

    const leaseResults = searchCommands('force-with-lease');
    expect(leaseResults[0]?.command).toContain('force-with-lease');

    const noResults = searchCommands('definitely-not-a-git-command-zzz');
    expect(noResults).toHaveLength(0);
  });

  it('matches against mental model text and categories too', () => {
    const monorepoResults = searchCommands('Big Tech');
    expect(monorepoResults.length).toBeGreaterThanOrEqual(4);
    expect(monorepoResults.some((item) => item.command.includes('worktree'))).toBe(true);
  });
});
