import type { GitRepoState } from '../../engine';

export type DeveloperId = 'maya' | 'leo' | 'priya';

export type ActiveActor = DeveloperId | 'remote' | 'all';

export type CiStatus = 'idle' | 'running' | 'passing' | 'failing' | 'conflict';

export interface DeveloperMeta {
  id: DeveloperId;
  name: string;
  role: string;
  color: string;
}

export interface PaletteEntry {
  name: string;
  color: string;
  soft: string;
}

export const DEVELOPER_PALETTE: Record<DeveloperId | 'remote', PaletteEntry> = {
  maya: {
    name: 'Maya',
    color: '#2563EB',
    soft: '#EFF6FF',
  },
  leo: {
    name: 'Leo',
    color: '#B45309',
    soft: '#FFFBEB',
  },
  priya: {
    name: 'Priya',
    color: '#7C3AED',
    soft: '#F5F3FF',
  },
  remote: {
    name: 'Remote origin / CI',
    color: '#2D6A4F',
    soft: '#ECFDF5',
  },
};

export interface StoryDeveloperState {
  id: DeveloperId;
  name: string;
  role: string;
  color: string;
  state: GitRepoState;
  lastCommand?: string;
  statusLabel: string;
}

export interface StoryCheckpoint {
  developerId: DeveloperId;
  prompt: string;
  hint: string;
  suggestedCommands: string[];
  solutionCommands: string[];
  checkSolved: (state: GitRepoState) => boolean;
  successMessage: string;
}

export interface StoryStep {
  id: string;
  title: string;
  activeDev: ActiveActor;
  narration: string;
  whatToWatch: string;
  ciStatus: CiStatus;
  ciNote: string;
  developers: StoryDeveloperState[];
  remoteState: GitRepoState;
  checkpoint?: StoryCheckpoint;
}

export interface StoryChapter {
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  difficulty: 'Core' | 'Intermediate' | 'Advanced' | 'Google-Scale';
  estimatedMinutes: number;
  developers: DeveloperMeta[];
  concepts: string[];
  steps: StoryStep[];
}
