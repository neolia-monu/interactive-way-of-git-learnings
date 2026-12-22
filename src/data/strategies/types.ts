export type StrategyId = 'trunk-based' | 'github-flow' | 'release-trains' | 'gitflow';

export type StrategyAction = 'ship_feature' | 'hotfix' | 'cut_release' | 'reset';

export type LaneId = 'main' | 'develop' | 'release' | 'feature' | 'hotfix';

export interface BranchLane {
  id: LaneId;
  label: string;
  color: string;
  softColor: string;
  role: string;
}

export interface SwimlaneCommit {
  id: string;
  lane: LaneId;
  x: number;
  label: string;
  kind: 'base' | 'feature' | 'merge' | 'hotfix' | 'cherry-pick' | 'release' | 'flag';
  branchLabel?: string;
}

export interface SwimlaneEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: 'commit' | 'branch' | 'merge' | 'cherry-pick';
  color: string;
}

export interface SwimlaneTag {
  id: string;
  commitId: string;
  label: string;
  kind: 'release' | 'patch' | 'flag';
}

export interface SimulationLogEntry {
  id: string;
  action: StrategyAction;
  title: string;
  detail: string;
  badge?: string;
}

export interface StrategySimulationState {
  strategyId: StrategyId;
  tick: number;
  featureCount: number;
  hotfixCount: number;
  releaseMajor: number;
  releaseMinor: number;
  releasePatch: number;
  activeReleaseCommitId?: string;
  activeReleaseLabel?: string;
  mainHeadId: string;
  developHeadId?: string;
  commits: SwimlaneCommit[];
  edges: SwimlaneEdge[];
  tags: SwimlaneTag[];
  lastEvent: SimulationLogEntry;
  history: SimulationLogEntry[];
}

export interface StrategyComparisonMeta {
  branchLifetime: string;
  mergeCadence: string;
  releaseMechanism: string;
  hotfixRule: string;
  usedBy: string;
  bestFor: string;
  watchOutFor: string;
}

export interface StrategyDefinition {
  id: StrategyId;
  name: string;
  shortName: string;
  tagline: string;
  summary: string;
  bigTechNote: string;
  rules: string[];
  pros: string[];
  cons: string[];
  lanes: BranchLane[];
  comparison: StrategyComparisonMeta;
  createInitialState: () => StrategySimulationState;
  applyAction: (state: StrategySimulationState, action: StrategyAction) => StrategySimulationState;
}

export type DeployCadence = 'continuous' | 'daily' | 'scheduled' | 'versioned';
export type TeamSize = 'small' | 'mid' | 'large';
export type MultiVersionSupport = 'single' | 'recent-few' | 'long-term';

export interface QuizAnswers {
  deployCadence: DeployCadence;
  teamSize: TeamSize;
  multiVersionSupport: MultiVersionSupport;
}

export interface QuizQuestionOption<T extends string = string> {
  value: T;
  label: string;
  hint: string;
}

export interface QuizQuestion {
  id: keyof QuizAnswers;
  prompt: string;
  description: string;
  options: QuizQuestionOption[];
}

export interface QuizRecommendation {
  strategyId: StrategyId;
  confidence: 'Strong Match' | 'Good Fit';
  reason: string;
  runnerUpId: StrategyId;
  tradeOff: string;
}
