import type {
  CommandResult,
  MonorepoDirectory,
  MonorepoMetrics,
  MonorepoState,
  SparseMode,
  SubmoduleState,
} from './types';

export const MONOREPO_DEFAULT_URL = 'https://git.corp.internal/acme/monorepo.git';
export const MONOREPO_TOTAL_MB = 42_000;
export const MONOREPO_TOTAL_OBJECTS = 2_400_000;

export const MONOREPO_DIRECTORIES: readonly MonorepoDirectory[] = [
  {
    path: 'services/payments',
    label: 'Payments Service',
    description: 'Checkout, ledger, and PCI payment gateway services',
    fileCount: 4_200,
    sizeMB: 620,
    historicalMB: 8_400,
  },
  {
    path: 'services/search',
    label: 'Search Service',
    description: 'Indexing pipeline, ranking models, and query API',
    fileCount: 6_800,
    sizeMB: 1_180,
    historicalMB: 11_200,
  },
  {
    path: 'apps/web',
    label: 'Web App',
    description: 'Customer-facing web application, SSR shell, and assets',
    fileCount: 9_500,
    sizeMB: 1_450,
    historicalMB: 12_800,
  },
  {
    path: 'libs/design-system',
    label: 'Design System',
    description: 'Shared React tokens, icons, and accessible UI primitives',
    fileCount: 3_100,
    sizeMB: 410,
    historicalMB: 5_200,
  },
  {
    path: 'vendor/crypto-sdk',
    label: 'Crypto SDK (Submodule)',
    description: 'Pinned hardware-backed cryptography SDK repository',
    fileCount: 400,
    sizeMB: 140,
    historicalMB: 4_400,
    isSubmodule: true,
  },
] as const;

export const MONOREPO_TOTAL_FILES = MONOREPO_DIRECTORIES.reduce(
  (sum, dir) => sum + dir.fileCount,
  0,
);
export const MONOREPO_WORKING_TREE_MAX_MB = MONOREPO_DIRECTORIES.reduce(
  (sum, dir) => sum + dir.sizeMB,
  0,
);

const HISTORY_METADATA_MB = 1_200;
const HISTORY_METADATA_OBJECTS = 180_000;
const SHALLOW_METADATA_MB = 180;
const SHALLOW_METADATA_OBJECTS = 24_000;
const SHALLOW_FULL_OBJECTS = 240_000;

const KNOWN_DIR_MAP = new Map<string, MonorepoDirectory>(
  MONOREPO_DIRECTORIES.map((d) => [d.path, d]),
);

const COMMIT_SHAS = [
  'c8f91a2',
  'd4e5b6c',
  'e7a12f0',
  'f9b34d1',
  'a2c56e8',
  'b6d78a3',
  '91e23c4',
  '73f45b9',
];

export type DirectoryMaterializationStatus =
  | 'materialized'
  | 'sparse-skipped'
  | 'submodule-synced'
  | 'submodule-drifted'
  | 'submodule-uninitialized';

export function getDirectoryStatus(
  state: MonorepoState,
  dir: MonorepoDirectory,
): DirectoryMaterializationStatus {
  if (dir.isSubmodule) {
    const sub = state.submodules.find((s) => s.path === dir.path);
    if (!sub || sub.status === 'uninitialized') {
      return 'submodule-uninitialized';
    }
    return sub.status === 'detached-drift' ? 'submodule-drifted' : 'submodule-synced';
  }
  if (state.sparseMode === 'cone' && !state.sparsePaths.includes(dir.path)) {
    return 'sparse-skipped';
  }
  return 'materialized';
}

export function createDefaultSubmodules(): SubmoduleState[] {
  return [
    {
      path: 'vendor/crypto-sdk',
      url: 'https://git.corp.internal/acme/crypto-sdk.git',
      pinnedSha: 'a1b2c3d4e5f67890',
      checkedOutSha: null,
      status: 'uninitialized',
    },
  ];
}

export function computeMonorepoMetrics(params: {
  cloned: boolean;
  blobless: boolean;
  shallowDepth: number | null;
  sparseMode: SparseMode;
  sparsePaths: string[];
  submodules: SubmoduleState[];
}): MonorepoMetrics {
  const { cloned, blobless, shallowDepth, sparseMode, sparsePaths, submodules } = params;

  if (!cloned) {
    return {
      downloadedMB: 0,
      totalRepoMB: MONOREPO_TOTAL_MB,
      blobsFetched: 0,
      blobsDeferred: MONOREPO_TOTAL_OBJECTS,
      checkedOutFiles: 0,
      totalFiles: MONOREPO_TOTAL_FILES,
      workingTreeMB: 0,
    };
  }

  let checkedOutFiles = 0;
  let workingTreeMB = 0;

  for (const dir of MONOREPO_DIRECTORIES) {
    if (dir.isSubmodule) {
      const sub = submodules.find((s) => s.path === dir.path);
      const isCheckedOut = sub && sub.status !== 'uninitialized';
      if (isCheckedOut && (sparseMode === 'disabled' || sparsePaths.includes(dir.path))) {
        checkedOutFiles += dir.fileCount;
        workingTreeMB += dir.sizeMB;
      }
      continue;
    }

    if (sparseMode === 'disabled' || sparsePaths.includes(dir.path)) {
      checkedOutFiles += dir.fileCount;
      workingTreeMB += dir.sizeMB;
    }
  }

  const isShallow = shallowDepth !== null && shallowDepth > 0;

  let downloadedMB: number;
  let blobsFetched: number;

  if (blobless && isShallow) {
    downloadedMB = SHALLOW_METADATA_MB;
    blobsFetched = SHALLOW_METADATA_OBJECTS;
  } else if (blobless) {
    downloadedMB = HISTORY_METADATA_MB;
    blobsFetched = HISTORY_METADATA_OBJECTS;
  } else if (isShallow) {
    downloadedMB = MONOREPO_WORKING_TREE_MAX_MB;
    blobsFetched = SHALLOW_FULL_OBJECTS;
  } else {
    downloadedMB = MONOREPO_TOTAL_MB;
    blobsFetched = MONOREPO_TOTAL_OBJECTS;
  }

  // When a blobless clone activates sparse-checkout cone and selects dirs,
  // simulate on-demand blob hydration for just the materialized paths.
  if (blobless && sparseMode === 'cone' && sparsePaths.length > 0) {
    const fileRatio = checkedOutFiles / MONOREPO_TOTAL_FILES;
    downloadedMB = Math.min(MONOREPO_TOTAL_MB, downloadedMB + workingTreeMB);
    blobsFetched = Math.min(
      MONOREPO_TOTAL_OBJECTS,
      blobsFetched + Math.round(fileRatio * (MONOREPO_TOTAL_OBJECTS - blobsFetched) * 0.15),
    );
  }

  return {
    downloadedMB,
    totalRepoMB: MONOREPO_TOTAL_MB,
    blobsFetched,
    blobsDeferred: MONOREPO_TOTAL_OBJECTS - blobsFetched,
    checkedOutFiles,
    totalFiles: MONOREPO_TOTAL_FILES,
    workingTreeMB,
  };
}

export function createInitialMonorepoState(
  overrides: Partial<
    Pick<
      MonorepoState,
      | 'repoUrl'
      | 'cloned'
      | 'blobless'
      | 'shallowDepth'
      | 'sparseMode'
      | 'sparsePaths'
      | 'submodules'
      | 'submoduleInspected'
      | 'signingConfigured'
      | 'signedCommits'
      | 'lastVerifiedCommit'
    >
  > = {},
): MonorepoState {
  const repoUrl = overrides.repoUrl ?? MONOREPO_DEFAULT_URL;
  const cloned = overrides.cloned ?? true;
  const blobless = overrides.blobless ?? false;
  const shallowDepth = overrides.shallowDepth ?? null;
  const sparseMode = overrides.sparseMode ?? 'disabled';
  const sparsePaths = overrides.sparsePaths ? [...overrides.sparsePaths] : [];
  const submodules = overrides.submodules
    ? overrides.submodules.map((s) => ({ ...s }))
    : createDefaultSubmodules();
  const submoduleInspected = overrides.submoduleInspected ?? false;
  const signingConfigured = overrides.signingConfigured ?? false;
  const signedCommits = overrides.signedCommits ? overrides.signedCommits.map((c) => ({ ...c })) : [];
  const lastVerifiedCommit = overrides.lastVerifiedCommit ?? null;

  const metrics = computeMonorepoMetrics({
    cloned,
    blobless,
    shallowDepth,
    sparseMode,
    sparsePaths,
    submodules,
  });

  return {
    repoUrl,
    cloned,
    blobless,
    shallowDepth,
    sparseMode,
    sparsePaths,
    submodules,
    submoduleInspected,
    signingConfigured,
    signedCommits,
    lastVerifiedCommit,
    ...metrics,
    commandLog: [],
  };
}

function appendLog(
  state: MonorepoState,
  command: string,
  output: string[],
  error?: string,
): MonorepoState {
  const nextId = state.commandLog.length + 1;
  return {
    ...state,
    commandLog: [...state.commandLog, { id: nextId, command, output, error }],
  };
}

function normalizeDirPath(rawPath: string): string {
  return rawPath.trim().replace(/^\.\//, '').replace(/\/+$/, '');
}

function tokenize(raw: string): string[] {
  const tokens: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function withMetrics(next: Omit<MonorepoState, keyof MonorepoMetrics>): MonorepoState {
  const metrics = computeMonorepoMetrics({
    cloned: next.cloned,
    blobless: next.blobless,
    shallowDepth: next.shallowDepth,
    sparseMode: next.sparseMode,
    sparsePaths: next.sparsePaths,
    submodules: next.submodules,
  });
  return { ...next, ...metrics };
}

function makeCommitSha(index: number): string {
  if (index < COMMIT_SHAS.length) {
    return COMMIT_SHAS[index];
  }
  return `a${(index + 1).toString(16).padStart(6, '0')}`;
}

export function executeMonorepoCommand(state: MonorepoState, raw: string): CommandResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    const error = 'Enter a Git or inspection command (e.g. "status" or "du -sh").';
    return { state: appendLog(state, raw, [], error), output: [], error };
  }

  const tokens = tokenize(trimmed);
  const head = tokens[0];

  // du -sh inspection
  if (head === 'du' && tokens.includes('-sh')) {
    const output = [
      `${state.downloadedMB.toLocaleString('en-US')} MB\t.git/ (downloaded object database)`,
      `${state.workingTreeMB.toLocaleString('en-US')} MB\t./ (materialized working tree, ${state.checkedOutFiles.toLocaleString('en-US')} files)`,
      `${(state.totalRepoMB - state.downloadedMB).toLocaleString('en-US')} MB\tdeferred on remote`,
    ];
    return { state: appendLog(state, trimmed, output), output };
  }

  // status convenience inspection (supports `status` or `git status`)
  if (head === 'status' || (head === 'git' && tokens[1] === 'status')) {
    const cloneMode = state.blobless
      ? state.shallowDepth !== null
        ? `blobless + shallow (depth=${state.shallowDepth})`
        : 'blobless (--filter=blob:none)'
      : state.shallowDepth !== null
        ? `shallow (depth=${state.shallowDepth})`
        : 'full clone (all history & blobs)';
    const sparseSummary =
      state.sparseMode === 'cone'
        ? `cone (${state.sparsePaths.length > 0 ? state.sparsePaths.join(', ') : 'root only'})`
        : 'disabled (all directories materialized)';
    const subSummary = state.submodules
      .map((s) => `${s.path}: ${s.status}`)
      .join('; ');
    const output = [
      `Clone mode: ${cloneMode}`,
      `Downloaded: ${state.downloadedMB.toLocaleString('en-US')} MB / ${state.totalRepoMB.toLocaleString('en-US')} MB (${state.blobsDeferred.toLocaleString('en-US')} blobs deferred)`,
      `Sparse checkout: ${sparseSummary} (${state.checkedOutFiles.toLocaleString('en-US')} / ${state.totalFiles.toLocaleString('en-US')} files)`,
      `Submodules: ${subSummary}`,
      `Commit signing: ${state.signingConfigured ? 'enabled (commit.gpgsign=true)' : 'disabled'} | verified HEAD: ${state.lastVerifiedCommit ?? 'none'}`,
    ];
    return { state: appendLog(state, trimmed, output), output };
  }

  if (head !== 'git') {
    const error = `Unsupported command: "${trimmed}". Try git clone, git sparse-checkout, git submodule, git config, git commit, git verify-commit, du -sh, or status.`;
    return { state: appendLog(state, trimmed, [], error), output: [], error };
  }

  const subcommand = tokens[1];

  // git clone [--filter=blob:none] [--depth=1] <url>
  if (subcommand === 'clone') {
    let blobless = false;
    let shallowDepth: number | null = null;
    let url: string | null = null;

    for (let i = 2; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (tok === '--filter=blob:none') {
        blobless = true;
      } else if (tok.startsWith('--depth=')) {
        const parsed = Number.parseInt(tok.slice('--depth='.length), 10);
        if (!Number.isFinite(parsed) || parsed < 1) {
          const error = `Invalid depth value in "${tok}". Expected a positive integer.`;
          return { state: appendLog(state, trimmed, [], error), output: [], error };
        }
        shallowDepth = parsed;
      } else if (tok === '--depth') {
        const nextTok = tokens[i + 1];
        const parsed = Number.parseInt(nextTok ?? '', 10);
        if (!Number.isFinite(parsed) || parsed < 1) {
          const error = 'Missing or invalid value for --depth. Example: --depth=1';
          return { state: appendLog(state, trimmed, [], error), output: [], error };
        }
        shallowDepth = parsed;
        i += 1;
      } else if (tok.startsWith('-')) {
        const error = `Unsupported clone flag "${tok}". Supported flags: --filter=blob:none, --depth=1.`;
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      } else {
        url = tok;
      }
    }

    if (!url) {
      const error = `Usage: git clone [--filter=blob:none] [--depth=1] ${MONOREPO_DEFAULT_URL}`;
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }

    const updated = withMetrics({
      ...state,
      repoUrl: url,
      cloned: true,
      blobless,
      shallowDepth,
      sparseMode: 'disabled',
      sparsePaths: [],
      submodules: createDefaultSubmodules(),
    });

    const pctSaved = (
      ((updated.totalRepoMB - updated.downloadedMB) / updated.totalRepoMB) *
      100
    ).toFixed(1);
    const output = [
      `Cloning into 'monorepo' from ${url}...`,
      blobless
        ? 'Negotiated promisor remote filter: blob:none (historical blobs deferred).'
        : 'Downloading all blobs for requested commit range.',
      shallowDepth !== null
        ? `Applying shallow history boundary: depth=${shallowDepth}.`
        : 'Downloading complete commit history.',
      `Done. Downloaded ${updated.downloadedMB.toLocaleString('en-US')} MB (${pctSaved}% smaller than 42,000 MB full clone; ${updated.blobsDeferred.toLocaleString('en-US')} blobs deferred).`,
    ];
    return { state: appendLog(updated, trimmed, output), output };
  }

  // git sparse-checkout <init --cone | set <dir...> | list | disable>
  if (subcommand === 'sparse-checkout') {
    const action = tokens[2];

    if (action === 'init') {
      if (!tokens.includes('--cone')) {
        const error = 'Use cone mode for monorepo performance: git sparse-checkout init --cone';
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      }
      const updated = withMetrics({
        ...state,
        sparseMode: 'cone',
        sparsePaths: [],
      });
      const output = [
        'Initialized sparse-checkout in cone mode.',
        `Working tree pruned to root metadata (${updated.checkedOutFiles.toLocaleString('en-US')} / ${updated.totalFiles.toLocaleString('en-US')} directory files materialized).`,
        'Next: run "git sparse-checkout set services/payments" to materialize a directory.',
      ];
      return { state: appendLog(updated, trimmed, output), output };
    }

    if (action === 'set') {
      if (state.sparseMode !== 'cone') {
        const error =
          'Sparse checkout cone mode is not active. Run "git sparse-checkout init --cone" first.';
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      }
      const requested = tokens.slice(3).map(normalizeDirPath).filter(Boolean);
      if (requested.length === 0) {
        const error =
          'Specify at least one directory, e.g. "git sparse-checkout set services/payments".';
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      }
      const invalid = requested.filter((dir) => !KNOWN_DIR_MAP.has(dir));
      if (invalid.length > 0) {
        const validList = MONOREPO_DIRECTORIES.map((d) => d.path).join(', ');
        const error = `Unknown monorepo directory: ${invalid.join(', ')}. Known directories: ${validList}.`;
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      }
      const deduped = Array.from(new Set(requested));
      const updated = withMetrics({
        ...state,
        sparsePaths: deduped,
      });
      const output = [
        `Updated sparse-checkout cone: ${deduped.join(', ')}`,
        `Materialized ${updated.checkedOutFiles.toLocaleString('en-US')} / ${updated.totalFiles.toLocaleString('en-US')} files (${updated.workingTreeMB.toLocaleString('en-US')} MB on disk).`,
      ];
      return { state: appendLog(updated, trimmed, output), output };
    }

    if (action === 'list') {
      if (state.sparseMode !== 'cone') {
        const output = ['sparse-checkout is disabled (entire repository is materialized).'];
        return { state: appendLog(state, trimmed, output), output };
      }
      const output =
        state.sparsePaths.length > 0
          ? [...state.sparsePaths]
          : ['(no directories selected yet — run git sparse-checkout set <dir>)'];
      return { state: appendLog(state, trimmed, output), output };
    }

    if (action === 'disable') {
      const updated = withMetrics({
        ...state,
        sparseMode: 'disabled',
        sparsePaths: [],
      });
      const output = [
        'Disabled sparse-checkout.',
        `Restored full working tree: ${updated.checkedOutFiles.toLocaleString('en-US')} / ${updated.totalFiles.toLocaleString('en-US')} files (${updated.workingTreeMB.toLocaleString('en-US')} MB).`,
      ];
      return { state: appendLog(updated, trimmed, output), output };
    }

    const error =
      'Unsupported sparse-checkout subcommand. Use: init --cone, set <dir...>, list, or disable.';
    return { state: appendLog(state, trimmed, [], error), output: [], error };
  }

  // git submodule <status | update --init --recursive>
  if (subcommand === 'submodule') {
    const action = tokens[2];

    if (action === 'status') {
      const output = state.submodules.map((sub) => {
        if (sub.status === 'uninitialized') {
          return `-${sub.pinnedSha} ${sub.path} (uninitialized)`;
        }
        if (sub.status === 'detached-drift') {
          return `+${sub.checkedOutSha} ${sub.path} (drift: pinned ${sub.pinnedSha})`;
        }
        return ` ${sub.pinnedSha} ${sub.path} (synced)`;
      });
      const updated: MonorepoState = { ...state, submoduleInspected: true };
      return { state: appendLog(updated, trimmed, output), output };
    }

    if (action === 'update') {
      if (!tokens.includes('--init') || !tokens.includes('--recursive')) {
        const error =
          'Use full recovery flags: git submodule update --init --recursive';
        return { state: appendLog(state, trimmed, [], error), output: [], error };
      }
      const nextSubmodules: SubmoduleState[] = state.submodules.map((sub) => ({
        ...sub,
        checkedOutSha: sub.pinnedSha,
        status: 'synced',
      }));
      const updated = withMetrics({
        ...state,
        submodules: nextSubmodules,
      });
      const output = nextSubmodules.map(
        (sub) =>
          `Submodule path '${sub.path}': checked out pinned SHA '${sub.pinnedSha}' (synced).`,
      );
      return { state: appendLog(updated, trimmed, output), output };
    }

    const error =
      'Unsupported submodule command. Use: git submodule status or git submodule update --init --recursive.';
    return { state: appendLog(state, trimmed, [], error), output: [], error };
  }

  // git config commit.gpgsign <true|false>
  if (subcommand === 'config' && tokens[2] === 'commit.gpgsign') {
    const value = tokens[3];
    if (value !== 'true' && value !== 'false') {
      const error = 'Usage: git config commit.gpgsign <true|false>';
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }
    const enabled = value === 'true';
    const updated: MonorepoState = { ...state, signingConfigured: enabled };
    const output = [
      `Set commit.gpgsign = ${value}`,
      enabled
        ? 'Future commits will be signed by default.'
        : 'Automatic commit signing disabled.',
    ];
    return { state: appendLog(updated, trimmed, output), output };
  }

  // git commit [-S] -m "<message>"
  if (subcommand === 'commit') {
    const hasSignFlag = tokens.includes('-S') || tokens.includes('--gpg-sign');
    const msgIdx = tokens.indexOf('-m');
    const message = msgIdx !== -1 ? tokens[msgIdx + 1] : undefined;
    if (!message) {
      const error = 'Usage: git commit -S -m "<message>"';
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }
    const sha = makeCommitSha(state.signedCommits.length);
    const signed = hasSignFlag || state.signingConfigured;
    const nextCommits = [
      ...state.signedCommits,
      { sha, message, signed, verified: false },
    ];
    const updated: MonorepoState = {
      ...state,
      signedCommits: nextCommits,
    };
    const output = [
      `[main ${sha}] ${message}`,
      signed
        ? 'Commit signed with key ED25519:dev@acme.corp (run "git verify-commit HEAD" to attest).'
        : 'Warning: commit is UNSIGNED — supply-chain policy requires signed commits (-S).',
    ];
    return { state: appendLog(updated, trimmed, output), output };
  }

  // git verify-commit HEAD
  if (subcommand === 'verify-commit') {
    const target = tokens[2];
    if (target !== 'HEAD') {
      const error = 'Usage: git verify-commit HEAD';
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }
    const tip = state.signedCommits[state.signedCommits.length - 1];
    if (!tip) {
      const error = "fatal: ambiguous argument 'HEAD': no local commits yet.";
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }
    if (!tip.signed) {
      const error = `error: ${tip.sha}: no signature found. Sign commits with "git commit -S -m \\"...\\"".`;
      return { state: appendLog(state, trimmed, [], error), output: [], error };
    }
    const nextCommits = state.signedCommits.map((c) =>
      c.sha === tip.sha ? { ...c, verified: true } : c,
    );
    const updated: MonorepoState = {
      ...state,
      signedCommits: nextCommits,
      lastVerifiedCommit: tip.sha,
    };
    const output = [
      `Good "git" signature for dev@acme.corp with ED25519 key SHA256:9f8e7d6c5b4a...`,
      `Verified HEAD (${tip.sha}): "${tip.message}"`,
    ];
    return { state: appendLog(updated, trimmed, output), output };
  }

  const error = `Unsupported git command: "${trimmed}". Try clone, sparse-checkout, submodule, config, commit, verify-commit, or status.`;
  return { state: appendLog(state, trimmed, [], error), output: [], error };
}
