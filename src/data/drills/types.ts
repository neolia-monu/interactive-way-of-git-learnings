import type { GitRepoState, PresetName } from '../../engine';

export type IncidentSeverity = 'P0' | 'P1';

export type IncidentDrill = {
  id: string;
  slug: string;
  title: string;
  severity: IncidentSeverity;
  slaSeconds: number;
  service: string;
  pagerAlert: string;
  briefing: string;
  preset: PresetName;
  setupCommands: string[];
  suggestedCommands: string[];
  solutionCommands: string[];
  hints: string[];
  runbookSteps: string[];
  bigTechLesson: string;
  checkResolved: (state: GitRepoState) => boolean;
  debriefSummary: string;
};
