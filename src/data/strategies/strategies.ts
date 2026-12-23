import type {
  BranchLane,
  QuizAnswers,
  QuizQuestion,
  QuizRecommendation,
  SimulationLogEntry,
  StrategyAction,
  StrategyDefinition,
  StrategyId,
  StrategySimulationState,
} from './types';

const PALETTE = {
  main: { color: '#2D6A4F', soft: '#ECFDF5' },
  feature: { color: '#2563EB', soft: '#EFF6FF' },
  develop: { color: '#B45309', soft: '#FFFBEB' },
  release: { color: '#7C3AED', soft: '#F5F3FF' },
  hotfix: { color: '#C2410C', soft: '#FEF2F2' },
} as const;

const LANE_DEFS: Record<BranchLane['id'], BranchLane> = {
  main: {
    id: 'main',
    label: 'main',
    color: PALETTE.main.color,
    softColor: PALETTE.main.soft,
    role: 'Primary integration & production source of truth',
  },
  develop: {
    id: 'develop',
    label: 'develop',
    color: PALETTE.develop.color,
    softColor: PALETTE.develop.soft,
    role: 'Long-lived integration branch for next release',
  },
  release: {
    id: 'release',
    label: 'release/*',
    color: PALETTE.release.color,
    softColor: PALETTE.release.soft,
    role: 'Periodic stabilization & patch cut branch',
  },
  feature: {
    id: 'feature',
    label: 'feature/*',
    color: PALETTE.feature.color,
    softColor: PALETTE.feature.soft,
    role: 'Short or medium-lived feature work branch',
  },
  hotfix: {
    id: 'hotfix',
    label: 'hotfix/*',
    color: PALETTE.hotfix.color,
    softColor: PALETTE.hotfix.soft,
    role: 'Urgent production patch branch',
  },
};

function appendLog(
  state: StrategySimulationState,
  entry: Omit<SimulationLogEntry, 'id'>,
  nextTick: number,
): { lastEvent: SimulationLogEntry; history: SimulationLogEntry[] } {
  const lastEvent: SimulationLogEntry = {
    id: `${state.strategyId}-log-${nextTick}`,
    ...entry,
  };
  return {
    lastEvent,
    history: [...state.history, lastEvent],
  };
}

function nextX(state: StrategySimulationState, step = 1): number {
  const maxX = state.commits.reduce((acc, c) => Math.max(acc, c.x), 0);
  return maxX + step;
}

// ---------------------------------------------------------------------------
// 1. Trunk-Based Development
// ---------------------------------------------------------------------------

function createTrunkBasedInitial(): StrategySimulationState {
  const initLog: SimulationLogEntry = {
    id: 'trunk-based-log-0',
    action: 'reset',
    title: 'Baseline initialized',
    detail: 'Single main trunk with continuous deploys. Unfinished code sits behind feature flags instead of long branches.',
    badge: 'TRUNK',
  };

  return {
    strategyId: 'trunk-based',
    tick: 3,
    featureCount: 1,
    hotfixCount: 0,
    releaseMajor: 1,
    releaseMinor: 0,
    releasePatch: 0,
    mainHeadId: 'tb-3',
    commits: [
      { id: 'tb-1', lane: 'main', x: 0, label: 'init', kind: 'base' },
      { id: 'tb-2', lane: 'main', x: 1, label: 'core', kind: 'release' },
      { id: 'tb-3', lane: 'main', x: 2, label: 'flag', kind: 'flag' },
    ],
    edges: [
      { id: 'tb-e1', fromId: 'tb-1', toId: 'tb-2', kind: 'commit', color: PALETTE.main.color },
      { id: 'tb-e2', fromId: 'tb-2', toId: 'tb-3', kind: 'commit', color: PALETTE.main.color },
    ],
    tags: [
      { id: 'tb-t1', commitId: 'tb-2', label: 'v1.0.0', kind: 'release' },
      { id: 'tb-t2', commitId: 'tb-3', label: 'flag: ui-v2', kind: 'flag' },
    ],
    lastEvent: initLog,
    history: [initLog],
  };
}

function applyTrunkBasedAction(
  state: StrategySimulationState,
  action: StrategyAction,
): StrategySimulationState {
  if (action === 'reset') return createTrunkBasedInitial();

  if (action === 'ship_feature') {
    const tick = state.tick + 2;
    const featureNum = state.featureCount + 1;
    const branchId = `tb-${tick - 1}`;
    const mergeId = `tb-${tick}`;
    const xStart = nextX(state, 1);
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `Short-lived PR merged to main (#${featureNum})`,
        detail: `Branched for <1 day, merged quickly to main behind flag: feat-${featureNum} so CI stays green and deploys never wait.`,
        badge: '<1 DAY BRANCH',
      },
      tick,
    );

    return {
      ...state,
      tick,
      featureCount: featureNum,
      mainHeadId: mergeId,
      commits: [
        ...state.commits,
        {
          id: branchId,
          lane: 'feature',
          x: xStart,
          label: `f${featureNum}`,
          kind: 'feature',
          branchLabel: `feat/${featureNum}`,
        },
        { id: mergeId, lane: 'main', x: xStart + 1, label: `m${featureNum}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `tb-eb-${tick}`, fromId: state.mainHeadId, toId: branchId, kind: 'branch', color: PALETTE.feature.color },
        { id: `tb-em-${tick}`, fromId: branchId, toId: mergeId, kind: 'merge', color: PALETTE.feature.color },
        { id: `tb-ec-${tick}`, fromId: state.mainHeadId, toId: mergeId, kind: 'commit', color: PALETTE.main.color },
      ],
      tags: [
        ...state.tags,
        { id: `tb-tf-${tick}`, commitId: mergeId, label: `flag: feat-${featureNum}`, kind: 'flag' },
      ],
      lastEvent,
      history,
    };
  }

  if (action === 'hotfix') {
    const tick = state.tick + 1;
    const hotfixNum = state.hotfixCount + 1;
    const patch = state.releasePatch + 1;
    const fixId = `tb-${tick}`;
    const tag = `v${state.releaseMajor}.${state.releaseMinor}.${patch}`;
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `P0 fix-forward committed directly on main (${tag})`,
        detail: 'No hotfix branch or cherry-pick needed: fix lands directly on trunk, CI verifies, and production rolls forward within minutes.',
        badge: 'FIX FORWARD',
      },
      tick,
    );

    return {
      ...state,
      tick,
      hotfixCount: hotfixNum,
      releasePatch: patch,
      mainHeadId: fixId,
      commits: [
        ...state.commits,
        { id: fixId, lane: 'main', x: nextX(state, 1), label: `p0-${hotfixNum}`, kind: 'hotfix' },
      ],
      edges: [
        ...state.edges,
        { id: `tb-eh-${tick}`, fromId: state.mainHeadId, toId: fixId, kind: 'commit', color: PALETTE.hotfix.color },
      ],
      tags: [
        ...state.tags,
        { id: `tb-th-${tick}`, commitId: fixId, label: tag, kind: 'patch' },
      ],
      lastEvent,
      history,
    };
  }

  // cut_release
  const tick = state.tick + 1;
  const minor = state.releaseMinor + 1;
  const relId = `tb-${tick}`;
  const tag = `v${state.releaseMajor}.${minor}.0`;
  const { lastEvent, history } = appendLog(
    state,
    {
      action,
      title: `Continuous release tagged on main (${tag})`,
      detail: 'Releases are just immutable tags on main — zero code freeze, zero long-lived release branch overhead.',
      badge: 'TAG ON MAIN',
    },
    tick,
  );

  return {
    ...state,
    tick,
    releaseMinor: minor,
    releasePatch: 0,
    mainHeadId: relId,
    commits: [
      ...state.commits,
      { id: relId, lane: 'main', x: nextX(state, 1), label: `r${minor}`, kind: 'release' },
    ],
    edges: [
      ...state.edges,
      { id: `tb-er-${tick}`, fromId: state.mainHeadId, toId: relId, kind: 'commit', color: PALETTE.main.color },
    ],
    tags: [
      ...state.tags,
      { id: `tb-tr-${tick}`, commitId: relId, label: tag, kind: 'release' },
    ],
    lastEvent,
    history,
  };
}

// ---------------------------------------------------------------------------
// 2. GitHub Flow
// ---------------------------------------------------------------------------

function createGitHubFlowInitial(): StrategySimulationState {
  const initLog: SimulationLogEntry = {
    id: 'github-flow-log-0',
    action: 'reset',
    title: 'Baseline initialized',
    detail: 'main is always deployable. Every change travels through a reviewed PR branch with preview deploy before auto-deploying on merge.',
    badge: 'PR DEPLOY',
  };

  return {
    strategyId: 'github-flow',
    tick: 4,
    featureCount: 1,
    hotfixCount: 0,
    releaseMajor: 1,
    releaseMinor: 0,
    releasePatch: 0,
    mainHeadId: 'gf-4',
    commits: [
      { id: 'gf-1', lane: 'main', x: 0, label: 'init', kind: 'base' },
      { id: 'gf-2', lane: 'feature', x: 1, label: 'pr101', kind: 'feature', branchLabel: 'feature/pr-101' },
      { id: 'gf-3', lane: 'main', x: 2, label: 'm101', kind: 'merge' },
      { id: 'gf-4', lane: 'main', x: 3, label: 'live', kind: 'release' },
    ],
    edges: [
      { id: 'gf-e1', fromId: 'gf-1', toId: 'gf-2', kind: 'branch', color: PALETTE.feature.color },
      { id: 'gf-e2', fromId: 'gf-2', toId: 'gf-3', kind: 'merge', color: PALETTE.feature.color },
      { id: 'gf-e3', fromId: 'gf-1', toId: 'gf-3', kind: 'commit', color: PALETTE.main.color },
      { id: 'gf-e4', fromId: 'gf-3', toId: 'gf-4', kind: 'commit', color: PALETTE.main.color },
    ],
    tags: [{ id: 'gf-t1', commitId: 'gf-4', label: 'deploy-1', kind: 'release' }],
    lastEvent: initLog,
    history: [initLog],
  };
}

function applyGitHubFlowAction(
  state: StrategySimulationState,
  action: StrategyAction,
): StrategySimulationState {
  if (action === 'reset') return createGitHubFlowInitial();

  if (action === 'ship_feature') {
    const tick = state.tick + 2;
    const featureNum = state.featureCount + 1;
    const prNum = 100 + featureNum;
    const prId = `gf-${tick - 1}`;
    const mergeId = `gf-${tick}`;
    const xStart = nextX(state, 1);
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `PR #${prNum} reviewed & auto-deployed`,
        detail: `feature/pr-${prNum} passed checks on a preview URL, merged into main, and automatically shipped as deploy-${featureNum}.`,
        badge: 'AUTO DEPLOY',
      },
      tick,
    );

    return {
      ...state,
      tick,
      featureCount: featureNum,
      mainHeadId: mergeId,
      commits: [
        ...state.commits,
        {
          id: prId,
          lane: 'feature',
          x: xStart,
          label: `pr${prNum}`,
          kind: 'feature',
          branchLabel: `feature/pr-${prNum}`,
        },
        { id: mergeId, lane: 'main', x: xStart + 1, label: `d${featureNum}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `gf-eb-${tick}`, fromId: state.mainHeadId, toId: prId, kind: 'branch', color: PALETTE.feature.color },
        { id: `gf-em-${tick}`, fromId: prId, toId: mergeId, kind: 'merge', color: PALETTE.feature.color },
        { id: `gf-ec-${tick}`, fromId: state.mainHeadId, toId: mergeId, kind: 'commit', color: PALETTE.main.color },
      ],
      tags: [
        ...state.tags,
        { id: `gf-td-${tick}`, commitId: mergeId, label: `deploy-${featureNum}`, kind: 'release' },
      ],
      lastEvent,
      history,
    };
  }

  if (action === 'hotfix') {
    const tick = state.tick + 2;
    const hotfixNum = state.hotfixCount + 1;
    const patch = state.releasePatch + 1;
    const hfBranchId = `gf-${tick - 1}`;
    const mergeId = `gf-${tick}`;
    const tag = `v${state.releaseMajor}.${state.releaseMinor}.${patch}`;
    const xStart = nextX(state, 1);
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `Fast hotfix merged into main (${tag})`,
        detail: `Opened hotfix/p0-${hotfixNum} directly from main, fast-tracked PR review, merged to main, and auto-deployed ${tag}.`,
        badge: 'FAST PR FIX',
      },
      tick,
    );

    return {
      ...state,
      tick,
      hotfixCount: hotfixNum,
      releasePatch: patch,
      mainHeadId: mergeId,
      commits: [
        ...state.commits,
        {
          id: hfBranchId,
          lane: 'hotfix',
          x: xStart,
          label: `hf${hotfixNum}`,
          kind: 'hotfix',
          branchLabel: `hotfix/p0-${hotfixNum}`,
        },
        { id: mergeId, lane: 'main', x: xStart + 1, label: `p${patch}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `gf-ehb-${tick}`, fromId: state.mainHeadId, toId: hfBranchId, kind: 'branch', color: PALETTE.hotfix.color },
        { id: `gf-ehm-${tick}`, fromId: hfBranchId, toId: mergeId, kind: 'merge', color: PALETTE.hotfix.color },
        { id: `gf-ehc-${tick}`, fromId: state.mainHeadId, toId: mergeId, kind: 'commit', color: PALETTE.main.color },
      ],
      tags: [
        ...state.tags,
        { id: `gf-th-${tick}`, commitId: mergeId, label: tag, kind: 'patch' },
      ],
      lastEvent,
      history,
    };
  }

  // cut_release
  const tick = state.tick + 1;
  const minor = state.releaseMinor + 1;
  const relId = `gf-${tick}`;
  const tag = `v${state.releaseMajor}.${minor}.0`;
  const { lastEvent, history } = appendLog(
    state,
    {
      action,
      title: `Milestone release tagged on main (${tag})`,
      detail: 'Because main is already deployed on every merge, cutting a release simply marks the current commit with a semantic tag.',
      badge: 'MILESTONE TAG',
    },
    tick,
  );

  return {
    ...state,
    tick,
    releaseMinor: minor,
    releasePatch: 0,
    mainHeadId: relId,
    commits: [
      ...state.commits,
      { id: relId, lane: 'main', x: nextX(state, 1), label: `v1.${minor}`, kind: 'release' },
    ],
    edges: [
      ...state.edges,
      { id: `gf-er-${tick}`, fromId: state.mainHeadId, toId: relId, kind: 'commit', color: PALETTE.main.color },
    ],
    tags: [
      ...state.tags,
      { id: `gf-tr-${tick}`, commitId: relId, label: tag, kind: 'release' },
    ],
    lastEvent,
    history,
  };
}

// ---------------------------------------------------------------------------
// 3. Release Trains (Google Chrome / Android / Enterprise style)
// ---------------------------------------------------------------------------

function createReleaseTrainsInitial(): StrategySimulationState {
  const initLog: SimulationLogEntry = {
    id: 'release-trains-log-0',
    action: 'reset',
    title: 'Active release/v1.2 train ready',
    detail: 'Engineers land work on main continuously while release/v1.2 stabilizes independently. P0 fixes land on main FIRST, then cherry-pick to release/v1.2.',
    badge: 'RELEASE TRAIN',
  };

  return {
    strategyId: 'release-trains',
    tick: 4,
    featureCount: 0,
    hotfixCount: 0,
    releaseMajor: 1,
    releaseMinor: 2,
    releasePatch: 0,
    activeReleaseCommitId: 'rt-4',
    activeReleaseLabel: 'release/v1.2',
    mainHeadId: 'rt-3',
    commits: [
      { id: 'rt-1', lane: 'main', x: 0, label: 'init', kind: 'base' },
      { id: 'rt-2', lane: 'main', x: 1, label: 'cut', kind: 'base' },
      { id: 'rt-3', lane: 'main', x: 2, label: 'next', kind: 'base' },
      {
        id: 'rt-4',
        lane: 'release',
        x: 2,
        label: '1.2.0',
        kind: 'release',
        branchLabel: 'release/v1.2',
      },
    ],
    edges: [
      { id: 'rt-e1', fromId: 'rt-1', toId: 'rt-2', kind: 'commit', color: PALETTE.main.color },
      { id: 'rt-e2', fromId: 'rt-2', toId: 'rt-3', kind: 'commit', color: PALETTE.main.color },
      { id: 'rt-e3', fromId: 'rt-2', toId: 'rt-4', kind: 'branch', color: PALETTE.release.color },
    ],
    tags: [{ id: 'rt-t1', commitId: 'rt-4', label: 'v1.2.0', kind: 'release' }],
    lastEvent: initLog,
    history: [initLog],
  };
}

function applyReleaseTrainsAction(
  state: StrategySimulationState,
  action: StrategyAction,
): StrategySimulationState {
  if (action === 'reset') return createReleaseTrainsInitial();

  if (action === 'ship_feature') {
    const tick = state.tick + 2;
    const featureNum = state.featureCount + 1;
    const featId = `rt-${tick - 1}`;
    const mergeId = `rt-${tick}`;
    const xStart = nextX(state, 1);
    const activeRel = state.activeReleaseLabel ?? `release/v${state.releaseMajor}.${state.releaseMinor}`;
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `Feature #${featureNum} merged to main (awaits next train)`,
        detail: `New work ships on main without risking ${activeRel}. It will ride the next scheduled release branch cut automatically.`,
        badge: 'MAIN ONLY',
      },
      tick,
    );

    return {
      ...state,
      tick,
      featureCount: featureNum,
      mainHeadId: mergeId,
      commits: [
        ...state.commits,
        {
          id: featId,
          lane: 'feature',
          x: xStart,
          label: `f${featureNum}`,
          kind: 'feature',
          branchLabel: `feat/${featureNum}`,
        },
        { id: mergeId, lane: 'main', x: xStart + 1, label: `m${featureNum}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `rt-eb-${tick}`, fromId: state.mainHeadId, toId: featId, kind: 'branch', color: PALETTE.feature.color },
        { id: `rt-em-${tick}`, fromId: featId, toId: mergeId, kind: 'merge', color: PALETTE.feature.color },
        { id: `rt-ec-${tick}`, fromId: state.mainHeadId, toId: mergeId, kind: 'commit', color: PALETTE.main.color },
      ],
      lastEvent,
      history,
    };
  }

  if (action === 'hotfix') {
    const tick = state.tick + 2;
    const hotfixNum = state.hotfixCount + 1;
    const patch = state.releasePatch + 1;
    const mainFixId = `rt-${tick - 1}`;
    const cherryId = `rt-${tick}`;
    const activeRel = state.activeReleaseLabel ?? `release/v${state.releaseMajor}.${state.releaseMinor}`;
    const patchTag = `v${state.releaseMajor}.${state.releaseMinor}.${patch}`;
    const xPos = nextX(state, 1);

    const edges = [
      ...state.edges,
      { id: `rt-eh-main-${tick}`, fromId: state.mainHeadId, toId: mainFixId, kind: 'commit' as const, color: PALETTE.hotfix.color },
      ...(state.activeReleaseCommitId
        ? [
            {
              id: `rt-eh-rel-${tick}`,
              fromId: state.activeReleaseCommitId,
              toId: cherryId,
              kind: 'commit' as const,
              color: PALETTE.release.color,
            },
          ]
        : []),
      {
        id: `rt-eh-cp-${tick}`,
        fromId: mainFixId,
        toId: cherryId,
        kind: 'cherry-pick' as const,
        color: PALETTE.hotfix.color,
      },
    ];

    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `P0 fixed on main, then cherry-picked to ${activeRel} (${patchTag})`,
        detail: `Google/Chrome rule: fix lands on main FIRST so it never regresses in future trains, then a cherry-pick brings just that commit onto ${activeRel} and tags ${patchTag}.`,
        badge: 'CHERRY-PICK',
      },
      tick,
    );

    return {
      ...state,
      tick,
      hotfixCount: hotfixNum,
      releasePatch: patch,
      mainHeadId: mainFixId,
      activeReleaseCommitId: cherryId,
      commits: [
        ...state.commits,
        { id: mainFixId, lane: 'main', x: xPos, label: `p0-${hotfixNum}`, kind: 'hotfix' },
        {
          id: cherryId,
          lane: 'release',
          x: xPos,
          label: `cp-${patch}`,
          kind: 'cherry-pick',
          branchLabel: activeRel,
        },
      ],
      edges,
      tags: [
        ...state.tags,
        { id: `rt-th-${tick}`, commitId: cherryId, label: patchTag, kind: 'patch' },
      ],
      lastEvent,
      history,
    };
  }

  // cut_release
  const tick = state.tick + 1;
  const minor = state.releaseMinor + 1;
  const relId = `rt-${tick}`;
  const branchName = `release/v${state.releaseMajor}.${minor}`;
  const relTag = `v${state.releaseMajor}.${minor}.0`;
  const { lastEvent, history } = appendLog(
    state,
    {
      action,
      title: `Cut new train ${branchName} from main (${relTag})`,
      detail: `All commits accumulated on main are frozen onto ${branchName}. Main stays completely open for next milestone development.`,
      badge: 'TRAIN CUT',
    },
    tick,
  );

  return {
    ...state,
    tick,
    releaseMinor: minor,
    releasePatch: 0,
    activeReleaseCommitId: relId,
    activeReleaseLabel: branchName,
    commits: [
      ...state.commits,
      {
        id: relId,
        lane: 'release',
        x: nextX(state, 1),
        label: `${state.releaseMajor}.${minor}.0`,
        kind: 'release',
        branchLabel: branchName,
      },
    ],
    edges: [
      ...state.edges,
      { id: `rt-er-${tick}`, fromId: state.mainHeadId, toId: relId, kind: 'branch', color: PALETTE.release.color },
    ],
    tags: [
      ...state.tags,
      { id: `rt-tr-${tick}`, commitId: relId, label: relTag, kind: 'release' },
    ],
    lastEvent,
    history,
  };
}

// ---------------------------------------------------------------------------
// 4. GitFlow
// ---------------------------------------------------------------------------

function createGitFlowInitial(): StrategySimulationState {
  const initLog: SimulationLogEntry = {
    id: 'gitflow-log-0',
    action: 'reset',
    title: 'Baseline initialized',
    detail: 'Dual long-lived branches (main + develop). Features merge into develop; releases and hotfixes dual-merge back into BOTH main and develop.',
    badge: 'DUAL-BRANCH',
  };

  return {
    strategyId: 'gitflow',
    tick: 4,
    featureCount: 1,
    hotfixCount: 0,
    releaseMajor: 1,
    releaseMinor: 0,
    releasePatch: 0,
    mainHeadId: 'fl-1',
    developHeadId: 'fl-4',
    commits: [
      { id: 'fl-1', lane: 'main', x: 0, label: '1.0', kind: 'release' },
      { id: 'fl-2', lane: 'develop', x: 1, label: 'dev', kind: 'base' },
      { id: 'fl-3', lane: 'feature', x: 2, label: 'f1', kind: 'feature', branchLabel: 'feature/auth' },
      { id: 'fl-4', lane: 'develop', x: 3, label: 'm1', kind: 'merge' },
    ],
    edges: [
      { id: 'fl-e1', fromId: 'fl-1', toId: 'fl-2', kind: 'branch', color: PALETTE.develop.color },
      { id: 'fl-e2', fromId: 'fl-2', toId: 'fl-3', kind: 'branch', color: PALETTE.feature.color },
      { id: 'fl-e3', fromId: 'fl-3', toId: 'fl-4', kind: 'merge', color: PALETTE.feature.color },
      { id: 'fl-e4', fromId: 'fl-2', toId: 'fl-4', kind: 'commit', color: PALETTE.develop.color },
    ],
    tags: [{ id: 'fl-t1', commitId: 'fl-1', label: 'v1.0.0', kind: 'release' }],
    lastEvent: initLog,
    history: [initLog],
  };
}

function applyGitFlowAction(
  state: StrategySimulationState,
  action: StrategyAction,
): StrategySimulationState {
  if (action === 'reset') return createGitFlowInitial();

  const developHead = state.developHeadId ?? state.mainHeadId;

  if (action === 'ship_feature') {
    const tick = state.tick + 2;
    const featureNum = state.featureCount + 1;
    const featId = `fl-${tick - 1}`;
    const mergeId = `fl-${tick}`;
    const xStart = nextX(state, 1);
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `feature/f-${featureNum} merged into develop`,
        detail: 'Feature work branches from develop and merges strictly back into develop — main stays untouched until a release branch completes.',
        badge: 'TO DEVELOP',
      },
      tick,
    );

    return {
      ...state,
      tick,
      featureCount: featureNum,
      developHeadId: mergeId,
      commits: [
        ...state.commits,
        {
          id: featId,
          lane: 'feature',
          x: xStart,
          label: `f${featureNum}`,
          kind: 'feature',
          branchLabel: `feature/f-${featureNum}`,
        },
        { id: mergeId, lane: 'develop', x: xStart + 1, label: `d${featureNum}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `fl-eb-${tick}`, fromId: developHead, toId: featId, kind: 'branch', color: PALETTE.feature.color },
        { id: `fl-em-${tick}`, fromId: featId, toId: mergeId, kind: 'merge', color: PALETTE.feature.color },
        { id: `fl-ec-${tick}`, fromId: developHead, toId: mergeId, kind: 'commit', color: PALETTE.develop.color },
      ],
      lastEvent,
      history,
    };
  }

  if (action === 'hotfix') {
    const tick = state.tick + 3;
    const hotfixNum = state.hotfixCount + 1;
    const patch = state.releasePatch + 1;
    const hfId = `fl-${tick - 2}`;
    const mainMergeId = `fl-${tick - 1}`;
    const devMergeId = `fl-${tick}`;
    const tag = `v${state.releaseMajor}.${state.releaseMinor}.${patch}`;
    const xStart = nextX(state, 1);
    const { lastEvent, history } = appendLog(
      state,
      {
        action,
        title: `hotfix/${tag} dual-merged to main & develop`,
        detail: `Branched from main, patched production (${tag}), then dual-merged back into BOTH main and develop so the fix isn't lost on the next release.`,
        badge: 'DUAL MERGE',
      },
      tick,
    );

    return {
      ...state,
      tick,
      hotfixCount: hotfixNum,
      releasePatch: patch,
      mainHeadId: mainMergeId,
      developHeadId: devMergeId,
      commits: [
        ...state.commits,
        {
          id: hfId,
          lane: 'hotfix',
          x: xStart,
          label: `hf${hotfixNum}`,
          kind: 'hotfix',
          branchLabel: `hotfix/${tag}`,
        },
        { id: mainMergeId, lane: 'main', x: xStart + 1, label: `p${patch}`, kind: 'merge' },
        { id: devMergeId, lane: 'develop', x: xStart + 1, label: `dm${hotfixNum}`, kind: 'merge' },
      ],
      edges: [
        ...state.edges,
        { id: `fl-ehb-${tick}`, fromId: state.mainHeadId, toId: hfId, kind: 'branch', color: PALETTE.hotfix.color },
        { id: `fl-ehm-main-${tick}`, fromId: hfId, toId: mainMergeId, kind: 'merge', color: PALETTE.hotfix.color },
        { id: `fl-ehm-dev-${tick}`, fromId: hfId, toId: devMergeId, kind: 'merge', color: PALETTE.hotfix.color },
        { id: `fl-ehc-main-${tick}`, fromId: state.mainHeadId, toId: mainMergeId, kind: 'commit', color: PALETTE.main.color },
        { id: `fl-ehc-dev-${tick}`, fromId: developHead, toId: devMergeId, kind: 'commit', color: PALETTE.develop.color },
      ],
      tags: [
        ...state.tags,
        { id: `fl-th-${tick}`, commitId: mainMergeId, label: tag, kind: 'patch' },
      ],
      lastEvent,
      history,
    };
  }

  // cut_release
  const tick = state.tick + 3;
  const minor = state.releaseMinor + 1;
  const relBranchId = `fl-${tick - 2}`;
  const mainMergeId = `fl-${tick - 1}`;
  const devMergeId = `fl-${tick}`;
  const branchName = `release/v${state.releaseMajor}.${minor}`;
  const tag = `v${state.releaseMajor}.${minor}.0`;
  const xStart = nextX(state, 1);
  const { lastEvent, history } = appendLog(
    state,
    {
      action,
      title: `${branchName} stabilized & dual-merged (${tag})`,
      detail: `Cut ${branchName} from develop for QA/version bumps, then dual-merged into main (tagged ${tag}) and back into develop to retain release fixes.`,
      badge: 'RELEASE DUAL-MERGE',
    },
    tick,
  );

  return {
    ...state,
    tick,
    releaseMinor: minor,
    releasePatch: 0,
    mainHeadId: mainMergeId,
    developHeadId: devMergeId,
    activeReleaseCommitId: relBranchId,
    activeReleaseLabel: branchName,
    commits: [
      ...state.commits,
      {
        id: relBranchId,
        lane: 'release',
        x: xStart,
        label: `r${minor}`,
        kind: 'release',
        branchLabel: branchName,
      },
      { id: mainMergeId, lane: 'main', x: xStart + 1, label: `v1.${minor}`, kind: 'merge' },
      { id: devMergeId, lane: 'develop', x: xStart + 1, label: `sd${minor}`, kind: 'merge' },
    ],
    edges: [
      ...state.edges,
      { id: `fl-erb-${tick}`, fromId: developHead, toId: relBranchId, kind: 'branch', color: PALETTE.release.color },
      { id: `fl-erm-main-${tick}`, fromId: relBranchId, toId: mainMergeId, kind: 'merge', color: PALETTE.release.color },
      { id: `fl-erm-dev-${tick}`, fromId: relBranchId, toId: devMergeId, kind: 'merge', color: PALETTE.release.color },
      { id: `fl-erc-main-${tick}`, fromId: state.mainHeadId, toId: mainMergeId, kind: 'commit', color: PALETTE.main.color },
      { id: `fl-erc-dev-${tick}`, fromId: developHead, toId: devMergeId, kind: 'commit', color: PALETTE.develop.color },
    ],
    tags: [
      ...state.tags,
      { id: `fl-tr-${tick}`, commitId: mainMergeId, label: tag, kind: 'release' },
    ],
    lastEvent,
    history,
  };
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export const STRATEGY_LIST: StrategyDefinition[] = [
  {
    id: 'trunk-based',
    name: 'Trunk-Based Development',
    shortName: 'Trunk-Based',
    tagline: 'One main trunk, sub-day branches, feature flags, continuous delivery.',
    summary:
      'Every engineer integrates into a single shared main branch at least daily. Incomplete work is hidden behind feature flags rather than living on long-running branches.',
    bigTechNote:
      'Used at Google, Meta, and Stripe at massive scale. Eliminates merge hell by forcing tiny CLs/PRs, fast automated CI, and instant roll-forward or flag kill-switches.',
    rules: [
      'Feature branches live < 1 day (or commit directly via small reviewed CLs).',
      'Hide unfinished behavior behind runtime feature flags instead of branches.',
      'Fix P0 bugs forward directly on main — avoid long-lived hotfix branches.',
      'Tag commits on main for release auditing and rapid rollback.',
    ],
    pros: [
      'Virtually eliminates painful multi-day merge conflicts.',
      'Fastest feedback loop and shortest lead time to production.',
      'Scales smoothly to thousands of engineers with strong CI.',
    ],
    cons: [
      'Requires disciplined automated testing and CI speed.',
      'Feature flag hygiene is mandatory to avoid stale flag debt.',
      'Harder if customers require parallel long-term LTS versions.',
    ],
    lanes: [LANE_DEFS.main, LANE_DEFS.feature],
    comparison: {
      branchLifetime: '< 1 day (hours)',
      mergeCadence: 'Multiple times / day',
      releaseMechanism: 'Continuous deploy + tag on main',
      hotfixRule: 'Fix forward directly on main',
      usedBy: 'Google, Meta, Stripe',
      bestFor: 'Continuous SaaS & large monorepos',
      watchOutFor: 'Weak test coverage or stale flags',
    },
    createInitialState: createTrunkBasedInitial,
    applyAction: applyTrunkBasedAction,
  },
  {
    id: 'github-flow',
    name: 'GitHub Flow',
    shortName: 'GitHub Flow',
    tagline: 'main is always deployable; ship via reviewed PRs and preview deploys.',
    summary:
      'The lightweight standard for modern web teams. Branch off main for any feature or fix, open a Pull Request for review and preview deployment, merge, and auto-deploy.',
    bigTechNote:
      'Popularized by GitHub, Vercel, and Linear. Strikes an ideal balance between simplicity and code review rigor for web apps with a single live version.',
    rules: [
      'Anything in main must always be tested and deployable.',
      'Create a descriptive PR branch off main for every feature or fix.',
      'Run CI checks and preview deploys inside the Pull Request.',
      'Merge to main triggers automatic deployment; revert or fast hotfix if broken.',
    ],
    pros: [
      'Simple mental model that new hires learn in minutes.',
      'Built-in PR preview URLs catch visual regressions early.',
      'Low ceremony while preserving clean review history.',
    ],
    cons: [
      'Assumes one production version (no parallel LTS branches).',
      'Long-running PRs can still drift and create merge friction.',
      'Requires reliable CI/CD deployment rollback paths.',
    ],
    lanes: [LANE_DEFS.main, LANE_DEFS.feature, LANE_DEFS.hotfix],
    comparison: {
      branchLifetime: '1–3 days (per PR)',
      mergeCadence: 'Daily / per PR',
      releaseMechanism: 'Merge to main auto-deploys',
      hotfixRule: 'Fast hotfix PR off main (or revert)',
      usedBy: 'GitHub, Linear, Vercel',
      bestFor: 'Web apps, SaaS & startups',
      watchOutFor: 'PRs lingering open for weeks',
    },
    createInitialState: createGitHubFlowInitial,
    applyAction: applyGitHubFlowAction,
  },
  {
    id: 'release-trains',
    name: 'Release Trains',
    shortName: 'Release Trains',
    tagline: 'Trunk-first main with periodic release/vX.Y cuts and cherry-picked P0 fixes.',
    summary:
      'Development always flows into main on a steady cadence. Every week or month a release/vX.Y branch is cut, frozen for stabilization, and shipped on schedule — missing a train simply means riding the next one.',
    bigTechNote:
      'The battle-tested model behind Google Chrome, Android, and large mobile/enterprise apps. Crucially, P0 bugs are fixed on main FIRST, then cherry-picked into the active release branch so regressions never reappear.',
    rules: [
      'All feature work lands on main — never directly on release branches.',
      'Cut release/vX.Y on a predictable clock (weekly, biweekly, or monthly).',
      'Fix P0 bugs on main FIRST, then cherry-pick the commit to release/vX.Y.',
      'Tag every patch release (vX.Y.1, vX.Y.2) directly on the release branch.',
    ],
    pros: [
      'Predictable ship dates without blocking ongoing trunk work.',
      'Fix-first-on-main guarantees bugs never return next release.',
      'Cleanly supports staged rollouts and recent release patches.',
    ],
    cons: [
      'Requires strict discipline to cherry-pick only critical fixes.',
      'Extra branch maintenance if too many trains stay active.',
      'Cherry-pick conflicts can arise when main diverges rapidly.',
    ],
    lanes: [LANE_DEFS.main, LANE_DEFS.release, LANE_DEFS.feature],
    comparison: {
      branchLifetime: '1–6 weeks per train',
      mergeCadence: 'Daily to main; periodic cut',
      releaseMechanism: 'Cut release/vX.Y branch + tag',
      hotfixRule: 'Fix on main FIRST, cherry-pick to release/*',
      usedBy: 'Chrome, Android, Shopify Mobile',
      bestFor: 'Mobile, browsers & enterprise SaaS',
      watchOutFor: 'Patching release/* directly & skipping main',
    },
    createInitialState: createReleaseTrainsInitial,
    applyAction: applyReleaseTrainsAction,
  },
  {
    id: 'gitflow',
    name: 'GitFlow',
    shortName: 'GitFlow',
    tagline: 'Structured dual-branch model with main, develop, release/*, and hotfix/*.',
    summary:
      'A strict branching taxonomy designed for scheduled, versioned software packages. Ongoing work integrates on develop while main strictly mirrors released production versions.',
    bigTechNote:
      'Historically popular for desktop software, on-prem appliances, and libraries supporting multiple LTS majors. Its creator later noted that teams doing continuous web delivery should prefer simpler flows like GitHub Flow or Trunk-Based.',
    rules: [
      'main only receives tagged production releases; develop holds upcoming work.',
      'Feature branches branch from and merge strictly back into develop.',
      'Cut release/* from develop for QA; dual-merge to main AND develop.',
      'Branch hotfix/* from main; dual-merge back to BOTH main AND develop.',
    ],
    pros: [
      'Clear separation between released versions and in-flight work.',
      'Well-suited to strict compliance gates and scheduled packaging.',
      'Explicit naming rules make branch purpose immediately visible.',
    ],
    cons: [
      'High merge overhead — every hotfix/release must dual-merge.',
      'Easy to forget syncing hotfixes back into develop.',
      'Slows down continuous delivery web teams unnecessarily.',
    ],
    lanes: [LANE_DEFS.main, LANE_DEFS.hotfix, LANE_DEFS.release, LANE_DEFS.develop, LANE_DEFS.feature],
    comparison: {
      branchLifetime: 'Days to weeks',
      mergeCadence: 'Per feature to develop; gated release',
      releaseMechanism: 'release/* dual-merged to main & develop',
      hotfixRule: 'hotfix/* dual-merged to main & develop',
      usedBy: 'On-prem enterprise, packaged SDKs',
      bestFor: 'Multi-version LTS & strict release gates',
      watchOutFor: 'Forgotten back-merges & heavy overhead',
    },
    createInitialState: createGitFlowInitial,
    applyAction: applyGitFlowAction,
  },
];

export const STRATEGIES: Record<StrategyId, StrategyDefinition> = {
  'trunk-based': STRATEGY_LIST[0],
  'github-flow': STRATEGY_LIST[1],
  'release-trains': STRATEGY_LIST[2],
  gitflow: STRATEGY_LIST[3],
};

export function getStrategyById(id: StrategyId): StrategyDefinition {
  return STRATEGIES[id];
}

export function simulateStrategyAction(
  state: StrategySimulationState,
  action: StrategyAction,
): StrategySimulationState {
  return STRATEGIES[state.strategyId].applyAction(state, action);
}

// ---------------------------------------------------------------------------
// Interactive Decision Guide Quiz
// ---------------------------------------------------------------------------

export const DECISION_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'deployCadence',
    prompt: 'How often do you ship to production?',
    description: 'Faster cadences punish heavy branch ceremonies.',
    options: [
      { value: 'continuous', label: 'Continuous (hourly+)', hint: 'CI/CD deploys automatically on merge' },
      { value: 'daily', label: 'Daily', hint: 'Small reviewed PRs deployed each day' },
      { value: 'scheduled', label: 'Scheduled Trains', hint: 'Weekly / biweekly / app store cycles' },
      { value: 'versioned', label: 'Versioned Releases', hint: 'Formal major/minor packages & QA gates' },
    ],
  },
  {
    id: 'teamSize',
    prompt: 'How large is the engineering team sharing this repo?',
    description: 'Merge conflict risk compounds quickly with headcount.',
    options: [
      { value: 'small', label: '1–10 engineers', hint: 'Fast communication, low coordination cost' },
      { value: 'mid', label: '11–49 engineers', hint: 'Multiple squads shipping concurrently' },
      { value: 'large', label: '50+ engineers', hint: 'High commit velocity, needs strict trunk hygiene' },
    ],
  },
  {
    id: 'multiVersionSupport',
    prompt: 'How many versions must stay supported in production?',
    description: 'Parallel live versions require dedicated release/patch branches.',
    options: [
      { value: 'single', label: 'Single live version', hint: 'Everyone runs the latest web deployment' },
      { value: 'recent-few', label: 'Recent 2–3 versions', hint: 'Active mobile/browser rollouts or beta tracks' },
      { value: 'long-term', label: 'Long-term LTS', hint: 'Customers pinned to older majors for months/years' },
    ],
  },
];

const RECOMMENDATION_COPY: Record<StrategyId, { reason: string; tradeOff: string }> = {
  'trunk-based': {
    reason:
      'Your continuous cadence and scale reward tiny, short-lived integrations directly onto main paired with feature flags — eliminating merge hell and minimizing lead time.',
    tradeOff:
      'Invest early in fast automated CI checks and disciplined feature-flag cleanup so main never breaks.',
  },
  'github-flow': {
    reason:
      'With a single live version and fast daily PRs, GitHub Flow gives you the cleanest ratio of code review safety and preview-deploy speed without extra branch overhead.',
    tradeOff:
      'If you later adopt parallel mobile or LTS versions, you will want to add periodic release/* cut branches.',
  },
  'release-trains': {
    reason:
      'Scheduled cycles across multiple recent versions match Release Trains best: keep main moving continuously, cut release/vX.Y on schedule, and fix P0 bugs on main first before cherry-picking.',
    tradeOff:
      'Enforce the fix-on-main-first rule strictly so emergency patches never silently disappear in the next train.',
  },
  gitflow: {
    reason:
      'Supporting versioned packages and long-term LTS customers calls for explicit separation between main, develop, release/*, and hotfix/* branches.',
    tradeOff:
      'Accept higher ceremony: every hotfix and release branch must be dual-merged back into both main and develop.',
  },
};

export function recommendStrategy(answers: QuizAnswers): QuizRecommendation {
  const scores: Record<StrategyId, number> = {
    'trunk-based': 0,
    'github-flow': 0,
    'release-trains': 0,
    gitflow: 0,
  };

  // Cadence scoring
  if (answers.deployCadence === 'continuous') {
    scores['trunk-based'] += 4;
    scores['github-flow'] += 2;
  } else if (answers.deployCadence === 'daily') {
    scores['github-flow'] += 4;
    scores['trunk-based'] += 2;
  } else if (answers.deployCadence === 'scheduled') {
    scores['release-trains'] += 5;
    scores.gitflow += 1;
  } else {
    scores.gitflow += 5;
    scores['release-trains'] += 2;
  }

  // Team size scoring
  if (answers.teamSize === 'small') {
    scores['github-flow'] += 2;
    scores['trunk-based'] += 1;
  } else if (answers.teamSize === 'mid') {
    scores['github-flow'] += 1;
    scores['trunk-based'] += 1;
    scores['release-trains'] += 1;
    scores.gitflow += 1;
  } else {
    scores['trunk-based'] += 3;
    scores['release-trains'] += 3;
  }

  // Multi-version support scoring
  if (answers.multiVersionSupport === 'single') {
    scores['trunk-based'] += 2;
    scores['github-flow'] += 2;
  } else if (answers.multiVersionSupport === 'recent-few') {
    scores['release-trains'] += 4;
    scores.gitflow += 1;
  } else {
    scores.gitflow += 4;
    scores['release-trains'] += 2;
  }

  const ranked = (Object.keys(scores) as StrategyId[]).sort((a, b) => scores[b] - scores[a]);
  const winner = ranked[0];
  const runnerUp = ranked[1];
  const margin = scores[winner] - scores[runnerUp];

  return {
    strategyId: winner,
    confidence: margin >= 2 ? 'Strong Match' : 'Good Fit',
    reason: RECOMMENDATION_COPY[winner].reason,
    runnerUpId: runnerUp,
    tradeOff: RECOMMENDATION_COPY[winner].tradeOff,
  };
}
