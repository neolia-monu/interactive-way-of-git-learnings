import {
  MONOREPO_DEFAULT_URL,
  createInitialMonorepoState,
} from './simulator';
import type { MonorepoLab, MonorepoLabId, ToolComparisonRow } from './types';

export const MONOREPO_LABS: readonly MonorepoLab[] = [
  {
    id: 'partial-shallow-clone',
    number: 1,
    title: 'Partial + Shallow Clone',
    shortTitle: '1. Partial Clone',
    tagline: 'Slash a 42 GB enterprise clone down to ~180 MB in one command.',
    objective:
      'Run a blobless shallow clone (--filter=blob:none --depth=1) to download commit/tree metadata while deferring over 2.3 million historical blobs on the remote.',
    mentalModel:
      'Full clones pull every version of every file ever committed. Adding --filter=blob:none skips historical file contents (fetched lazily only when needed), and --depth=1 truncates the commit graph to the tip snapshot.',
    bigTechNote:
      'GitHub, Microsoft (Scalar), and Stripe rely on blobless clones by default so new engineers and CI runners reach a usable checkout in seconds instead of waiting 30+ minutes.',
    suggestedCommands: [
      `git clone --filter=blob:none --depth=1 ${MONOREPO_DEFAULT_URL}`,
      `git clone --filter=blob:none ${MONOREPO_DEFAULT_URL}`,
      `git clone --depth=1 ${MONOREPO_DEFAULT_URL}`,
      'du -sh',
    ],
    solutionCommands: [`git clone --filter=blob:none --depth=1 ${MONOREPO_DEFAULT_URL}`],
    successMessage:
      'Clone slashed from 42,000 MB to 180 MB (99.6% reduction) while deferring 2,376,000 blobs on the remote.',
    createInitialState: () =>
      createInitialMonorepoState({
        cloned: true,
        blobless: false,
        shallowDepth: null,
      }),
    checkGoal: (state) => state.blobless && state.shallowDepth === 1 && state.downloadedMB <= 250,
  },
  {
    id: 'sparse-checkout-cone',
    number: 2,
    title: 'Sparse Checkout (Cone Mode)',
    shortTitle: '2. Sparse Checkout',
    tagline: 'Materialize only the service folder you own — skip the rest.',
    objective:
      'Initialize sparse-checkout in cone mode and materialize only services/payments so apps/web, services/search, and other unrelated directories stay skipped on disk.',
    mentalModel:
      'Partial clone reduces what crosses the network; sparse-checkout reduces what lives in your working tree and slows down git status, ripgrep, and your IDE indexer. Cone mode matches whole directories in O(1) hash lookups.',
    bigTechNote:
      'Meta (EdenFS/Sapling) and Microsoft (Scalar + VFS for Git) pair cone-mode sparse checkouts with Watchman/FSMonitor so git status stays sub-second across millions of files.',
    suggestedCommands: [
      'git sparse-checkout init --cone',
      'git sparse-checkout set services/payments',
      'git sparse-checkout list',
      'git sparse-checkout disable',
    ],
    solutionCommands: [
      'git sparse-checkout init --cone',
      'git sparse-checkout set services/payments',
    ],
    successMessage:
      'Working tree focused on services/payments only! Unrelated apps and services are safely sparse-skipped, keeping git status and IDE indexing instantaneous.',
    createInitialState: () =>
      createInitialMonorepoState({
        cloned: true,
        blobless: true,
        shallowDepth: 1,
        sparseMode: 'disabled',
        sparsePaths: [],
      }),
    checkGoal: (state) =>
      state.sparseMode === 'cone' &&
      state.sparsePaths.includes('services/payments') &&
      state.checkedOutFiles < state.totalFiles,
  },
  {
    id: 'submodule-pin-recovery',
    number: 3,
    title: 'Submodule Pin Recovery',
    shortTitle: '3. Submodule Drift',
    tagline: 'Diagnose and fix a drifted vendor submodule SHA before release.',
    objective:
      'Inspect vendor/crypto-sdk with git submodule status to confirm detached SHA drift, then restore the exact pinned commit using git submodule update --init --recursive.',
    mentalModel:
      'The parent repo stores only a 40-character gitlink SHA for each submodule. A "+" prefix in git submodule status means the checked-out commit drifted away from what the parent commit pinned — causing "works on my machine" breaks.',
    bigTechNote:
      'Google avoids Git submodules inside Piper because every dependency lives at HEAD in one atomic trunk. Teams on Git use submodules only for strict external pin boundaries or frozen vendor SDKs.',
    suggestedCommands: [
      'git submodule status',
      'git submodule update --init --recursive',
      'status',
    ],
    solutionCommands: ['git submodule status', 'git submodule update --init --recursive'],
    successMessage:
      'Submodule drift resolved! vendor/crypto-sdk is synced back to its exact pinned SHA a1b2c3d4e5f67890.',
    createInitialState: () =>
      createInitialMonorepoState({
        cloned: true,
        blobless: true,
        shallowDepth: 1,
        submodules: [
          {
            path: 'vendor/crypto-sdk',
            url: 'https://git.corp.internal/acme/crypto-sdk.git',
            pinnedSha: 'a1b2c3d4e5f67890',
            checkedOutSha: 'deadbeef00112233',
            status: 'detached-drift',
          },
        ],
      }),
    checkGoal: (state) =>
      state.submoduleInspected &&
      state.submodules.length > 0 &&
      state.submodules.every((s) => s.status === 'synced' && s.checkedOutSha === s.pinnedSha),
  },
  {
    id: 'signed-commits-supply-chain',
    number: 4,
    title: 'Signed Commits & Supply Chain',
    shortTitle: '4. Signed Commits',
    tagline: 'Cryptographically prove commit authorship before code hits trunk.',
    objective:
      'Enable commit signing (or pass -S), create a signed commit, and verify HEAD with git verify-commit HEAD to satisfy branch-protection supply-chain checks.',
    mentalModel:
      'Git author emails are plain text anyone can spoof with git commit --author. Signing commits with SSH/GPG keys binds every commit hash to a verified identity stored in your forge or hardware security key.',
    bigTechNote:
      'SLSA Level 3 pipelines at Google, GitHub, and regulated fintechs verify commit signatures alongside reproducible build attestations before allowing artifacts into production.',
    suggestedCommands: [
      'git config commit.gpgsign true',
      'git commit -S -m "feat(payments): enforce idempotency key"',
      'git verify-commit HEAD',
      'status',
    ],
    solutionCommands: [
      'git config commit.gpgsign true',
      'git commit -S -m "feat(payments): enforce idempotency key"',
      'git verify-commit HEAD',
    ],
    successMessage:
      'Supply-chain check green! HEAD is cryptographically signed and verified with a trusted key.',
    createInitialState: () =>
      createInitialMonorepoState({
        cloned: true,
        blobless: true,
        shallowDepth: 1,
        signingConfigured: false,
        signedCommits: [],
        lastVerifiedCommit: null,
      }),
    checkGoal: (state) =>
      state.signedCommits.some((c) => c.signed && c.sha === state.lastVerifiedCommit),
  },
];

export function getMonorepoLabById(id: MonorepoLabId): MonorepoLab {
  const found = MONOREPO_LABS.find((lab) => lab.id === id);
  if (!found) {
    throw new Error(`Unknown monorepo lab: ${id}`);
  }
  return found;
}

export const TOOL_VS_PIPER_MATRIX: readonly ToolComparisonRow[] = [
  {
    id: 'partial-clone',
    tool: 'Partial Clone',
    gitCommand: 'git clone --filter=blob:none',
    problemSolved: 'Avoids downloading gigabytes of historical file blobs on clone.',
    piperEquivalent: 'CitC virtual filesystem streams files on read from Piper servers.',
    whenToUse: 'Default clone strategy for any Git repo larger than ~1 GB.',
    caveat: 'Offline history lookups (e.g. git blame on unvisited files) require network access.',
  },
  {
    id: 'shallow-clone',
    tool: 'Shallow Clone',
    gitCommand: 'git clone --depth=1',
    problemSolved: 'Skips deep commit history for ultra-fast CI builds and fresh workspaces.',
    piperEquivalent: 'Workspaces sync to a single snapshot CL instead of cloning full history.',
    whenToUse: 'Ephemeral CI jobs, container builds, and read-only audits.',
    caveat: 'Cannot run deep git bisect or full git log until you unshallow.',
  },
  {
    id: 'sparse-checkout',
    tool: 'Sparse Checkout',
    gitCommand: 'git sparse-checkout set <dir>',
    problemSolved: 'Shrinks materialized disk usage, git status latency, and IDE indexing load.',
    piperEquivalent: 'CitC exposes only paths you read/edit while hiding untouched directories.',
    whenToUse: 'Large monorepos where engineers work inside 1–3 service directories.',
    caveat: 'Cross-cutting refactors require temporarily adding sibling directories to the cone.',
  },
  {
    id: 'submodules',
    tool: 'Submodules',
    gitCommand: 'git submodule update --init --recursive',
    problemSolved: 'Pins an external Git repository to an exact immutable commit SHA.',
    piperEquivalent: 'Avoided internally — Piper builds all deps at HEAD inside one trunk.',
    whenToUse: 'Third-party vendor repos or strict license/security release boundaries.',
    caveat: 'Easy to cause detached-HEAD drift; prefer monorepo dirs or versioned packages first.',
  },
  {
    id: 'signed-commits',
    tool: 'Signed Commits',
    gitCommand: 'git commit -S / git verify-commit HEAD',
    problemSolved: 'Prevents spoofed commit authorship and strengthens supply-chain trust.',
    piperEquivalent: 'Hardware-backed SSO identity & CL attestation enforced by Piper server.',
    whenToUse: 'Production branches, open-source maintainers, and regulated fintech repos.',
    caveat: 'Requires key rotation hygiene; pair with branch-protection signature checks.',
  },
] as const;
