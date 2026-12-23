import type { GitRepoState, PresetName } from '../../engine';

export type LessonTrackId = 'foundations' | 'day-to-day' | 'advanced' | 'big-tech';

export type LessonDifficulty = 'Beginner' | 'Intermediate' | 'Advanced' | 'Staff / Big Tech';

export type RepoPreset = PresetName;

export type LessonTrack = {
  id: LessonTrackId;
  label: string;
  shortLabel: string;
  description: string;
  tone: 'main' | 'cobalt' | 'plum' | 'ochre';
};

export type Lesson = {
  id: string;
  number: number;
  slug: string;
  title: string;
  track: LessonTrackId;
  trackLabel: string;
  difficulty: LessonDifficulty;
  estimatedMinutes: number;
  summary: string;
  mentalModel: string;
  bigTechNote: string;
  preset: RepoPreset;
  setupCommands?: string[];
  objective: string;
  suggestedCommands: string[];
  solutionCommands: string[];
  hints: string[];
  usesInteractiveRebase?: boolean;
  interactiveRebaseBase?: string;
  checkGoal: (state: GitRepoState) => boolean;
  successMessage: string;
};
