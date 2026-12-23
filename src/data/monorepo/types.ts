export type SparseMode = 'disabled' | 'cone';

export type SubmoduleStatus = 'uninitialized' | 'synced' | 'detached-drift';

export type MonorepoLabId =
  | 'partial-shallow-clone'
  | 'sparse-checkout-cone'
  | 'submodule-pin-recovery'
  | 'signed-commits-supply-chain';

export interface MonorepoDirectory {
  path: string;
  label: string;
  description: string;
  fileCount: number;
  sizeMB: number;
  historicalMB: number;
  isSubmodule?: boolean;
}

export interface SubmoduleState {
  path: string;
  url: string;
  pinnedSha: string;
  checkedOutSha: string | null;
  status: SubmoduleStatus;
}

export interface CommitRecord {
  sha: string;
  message: string;
  signed: boolean;
  verified: boolean;
}

export interface CommandLogEntry {
  id: number;
  command: string;
  output: string[];
  error?: string;
}

export interface MonorepoMetrics {
  downloadedMB: number;
  totalRepoMB: number;
  blobsFetched: number;
  blobsDeferred: number;
  checkedOutFiles: number;
  totalFiles: number;
  workingTreeMB: number;
}

export interface MonorepoState extends MonorepoMetrics {
  repoUrl: string;
  cloned: boolean;
  blobless: boolean;
  shallowDepth: number | null;
  sparseMode: SparseMode;
  sparsePaths: string[];
  submodules: SubmoduleState[];
  submoduleInspected: boolean;
  signingConfigured: boolean;
  signedCommits: CommitRecord[];
  lastVerifiedCommit: string | null;
  commandLog: CommandLogEntry[];
}

export interface CommandResult {
  state: MonorepoState;
  output: string[];
  error?: string;
}

export interface MonorepoLab {
  id: MonorepoLabId;
  number: number;
  title: string;
  shortTitle: string;
  tagline: string;
  objective: string;
  mentalModel: string;
  bigTechNote: string;
  suggestedCommands: string[];
  solutionCommands: string[];
  successMessage: string;
  createInitialState: () => MonorepoState;
  checkGoal: (state: MonorepoState) => boolean;
}

export interface ToolComparisonRow {
  id: string;
  tool: string;
  gitCommand: string;
  problemSolved: string;
  piperEquivalent: string;
  whenToUse: string;
  caveat: string;
}
