import { TRACK1_FOUNDATIONS } from './track1-foundations';
import { TRACK2_DAY_TO_DAY } from './track2-day-to-day';
import { TRACK3_ADVANCED } from './track3-advanced';
import { TRACK4_BIG_TECH } from './track4-big-tech';
import type { Lesson, LessonTrack } from './types';

export const LESSON_TRACKS: LessonTrack[] = [
  {
    id: 'foundations',
    label: 'Foundations',
    shortLabel: 'Foundations',
    description: 'Four zones, branch pointers, and polishing local commits.',
    tone: 'main',
  },
  {
    id: 'day-to-day',
    label: 'Day-to-Day Engineering',
    shortLabel: 'Day-to-Day',
    description: 'Stashing, conflict anatomy, safe reverts, and remote syncing.',
    tone: 'cobalt',
  },
  {
    id: 'advanced',
    label: 'Advanced Git Mastery',
    shortLabel: 'Advanced',
    description: 'Interactive rebase, rebase --onto, cherry-pick, reflog, and bisect.',
    tone: 'plum',
  },
  {
    id: 'big-tech',
    label: 'Big Tech & Google-Scale',
    shortLabel: 'Big Tech',
    description: 'Trunk-based dev, stacked CLs, merge queues, worktrees, and release trains.',
    tone: 'ochre',
  },
];

export const LESSONS: Lesson[] = [
  ...TRACK1_FOUNDATIONS,
  ...TRACK2_DAY_TO_DAY,
  ...TRACK3_ADVANCED,
  ...TRACK4_BIG_TECH,
];

export function getLessonBySlug(slug: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.slug === slug);
}

export function getLessonById(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

export type { Lesson, LessonDifficulty, LessonTrack, LessonTrackId, RepoPreset } from './types';
