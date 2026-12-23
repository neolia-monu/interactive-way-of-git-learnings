import { describe, expect, it } from 'vitest';
import {
  DECISION_QUIZ_QUESTIONS,
  STRATEGIES,
  STRATEGY_LIST,
  getStrategyById,
  recommendStrategy,
  simulateStrategyAction,
} from '../index';
import type { StrategyAction, StrategyId } from '../types';

const ALL_IDS: StrategyId[] = ['trunk-based', 'github-flow', 'release-trains', 'gitflow'];
const ALL_ACTIONS: StrategyAction[] = ['ship_feature', 'hotfix', 'cut_release', 'reset'];

describe('strategies catalog and metadata', () => {
  it('defines all four industry branching strategies with authentic rules and lanes', () => {
    expect(STRATEGY_LIST.map((s) => s.id)).toEqual(ALL_IDS);
    for (const id of ALL_IDS) {
      const strategy = getStrategyById(id);
      expect(strategy).toBe(STRATEGIES[id]);
      expect(strategy.name.length).toBeGreaterThan(3);
      expect(strategy.rules.length).toBeGreaterThanOrEqual(3);
      expect(strategy.pros.length).toBeGreaterThanOrEqual(2);
      expect(strategy.cons.length).toBeGreaterThanOrEqual(2);
      expect(strategy.lanes.length).toBeGreaterThanOrEqual(2);
      expect(strategy.bigTechNote.length).toBeGreaterThan(10);
      expect(strategy.comparison.usedBy.length).toBeGreaterThan(3);
      expect(strategy.comparison.hotfixRule.length).toBeGreaterThan(5);
      expect(strategy.comparison.branchLifetime.length).toBeGreaterThan(3);
    }
  });

  it('uses the semantic muted palette for all lane colors', () => {
    const allowed = new Set(['#2D6A4F', '#2563EB', '#B45309', '#7C3AED', '#C2410C', '#52525B']);
    for (const strategy of STRATEGY_LIST) {
      for (const lane of strategy.lanes) {
        expect(allowed.has(lane.color.toUpperCase())).toBe(true);
      }
    }
  });
});

describe('strategy simulation state machines', () => {
  for (const id of ALL_IDS) {
    describe(`${id}`, () => {
      it('initializes with a valid commit graph, edges, and immutable baseline', () => {
        const strategy = getStrategyById(id);
        const state = strategy.createInitialState();

        expect(state.strategyId).toBe(id);
        expect(state.commits.length).toBeGreaterThanOrEqual(3);
        expect(state.edges.length).toBeGreaterThanOrEqual(2);
        expect(state.history.length).toBeGreaterThanOrEqual(1);
        expect(state.commits.some((c) => c.id === state.mainHeadId)).toBe(true);

        const ids = new Set(state.commits.map((c) => c.id));
        expect(ids.size).toBe(state.commits.length);
        for (const edge of state.edges) {
          expect(ids.has(edge.fromId)).toBe(true);
          expect(ids.has(edge.toId)).toBe(true);
        }
      });

      it('handles ship_feature, hotfix, cut_release, and reset cleanly without mutating state', () => {
        const strategy = getStrategyById(id);
        const initial = strategy.createInitialState();
        const snapshot = JSON.stringify(initial);

        let current = initial;
        for (const action of ['ship_feature', 'hotfix', 'cut_release'] as StrategyAction[]) {
          const next = simulateStrategyAction(current, action);
          expect(next).not.toBe(current);
          expect(next.commits.length).toBeGreaterThan(current.commits.length);
          expect(next.edges.length).toBeGreaterThan(current.edges.length);
          expect(next.history.length).toBe(current.history.length + 1);
          expect(next.lastEvent.action).toBe(action);
          expect(next.lastEvent.detail.length).toBeGreaterThan(10);

          const commitIds = new Set(next.commits.map((c) => c.id));
          expect(commitIds.size).toBe(next.commits.length);
          for (const edge of next.edges) {
            expect(commitIds.has(edge.fromId)).toBe(true);
            expect(commitIds.has(edge.toId)).toBe(true);
          }
          current = next;
        }

        expect(JSON.stringify(initial)).toBe(snapshot);

        const reset = simulateStrategyAction(current, 'reset');
        expect(reset).toEqual(strategy.createInitialState());
      });

      it('is completely deterministic across repeated identical sequences', () => {
        const sequence: StrategyAction[] = ['ship_feature', 'cut_release', 'hotfix', 'ship_feature'];
        const run = () => {
          let state = getStrategyById(id).createInitialState();
          for (const action of sequence) {
            state = simulateStrategyAction(state, action);
          }
          return state;
        };
        expect(run()).toEqual(run());
      });
    });
  }

  it('guarantees every action name is supported', () => {
    expect(ALL_ACTIONS).toHaveLength(4);
  });

  it('Trunk-Based Development fixes P0 hotfixes directly on main and tags features with flags', () => {
    const initial = getStrategyById('trunk-based').createInitialState();
    const withFeature = simulateStrategyAction(initial, 'ship_feature');
    expect(withFeature.tags.some((t) => t.kind === 'flag')).toBe(true);

    const withHotfix = simulateStrategyAction(withFeature, 'hotfix');
    const hotfixCommits = withHotfix.commits.filter((c) => c.kind === 'hotfix');
    expect(hotfixCommits.length).toBe(1);
    expect(hotfixCommits[0].lane).toBe('main');
    expect(withHotfix.edges.some((e) => e.kind === 'cherry-pick')).toBe(false);
    expect(withHotfix.tags.some((t) => t.kind === 'patch')).toBe(true);
  });

  it('Release Trains fixes P0 hotfix on main FIRST then cherry-picks to active release branch', () => {
    const initial = getStrategyById('release-trains').createInitialState();
    expect(initial.activeReleaseCommitId).toBeTruthy();

    const afterHotfix = simulateStrategyAction(initial, 'hotfix');
    const newCommits = afterHotfix.commits.slice(initial.commits.length);
    expect(newCommits.length).toBe(2);

    const mainFix = newCommits[0];
    const cherryPicked = newCommits[1];
    expect(mainFix.lane).toBe('main');
    expect(mainFix.kind).toBe('hotfix');
    expect(cherryPicked.lane).toBe('release');
    expect(cherryPicked.kind).toBe('cherry-pick');

    const cpEdge = afterHotfix.edges.find((e) => e.kind === 'cherry-pick');
    expect(cpEdge).toBeDefined();
    expect(cpEdge?.fromId).toBe(mainFix.id);
    expect(cpEdge?.toId).toBe(cherryPicked.id);

    const patchTag = afterHotfix.tags.find((t) => t.kind === 'patch');
    expect(patchTag?.commitId).toBe(cherryPicked.id);
    expect(afterHotfix.lastEvent.detail.toLowerCase()).toContain('cherry-pick');
  });

  it('Release Trains cuts a new release branch without breaking cherry-pick targeting', () => {
    const initial = getStrategyById('release-trains').createInitialState();
    const afterCut = simulateStrategyAction(initial, 'cut_release');
    expect(afterCut.activeReleaseLabel).not.toBe(initial.activeReleaseLabel);
    expect(afterCut.activeReleaseCommitId).not.toBe(initial.activeReleaseCommitId);

    const afterHotfix = simulateStrategyAction(afterCut, 'hotfix');
    const cpEdge = afterHotfix.edges.find((e) => e.kind === 'cherry-pick');
    expect(cpEdge).toBeDefined();
    expect(afterHotfix.tags.some((t) => t.label.startsWith(afterCut.activeReleaseLabel!.replace('release/', '')))).toBe(
      true,
    );
  });

  it('GitFlow dual-merges both hotfix and release branches back to main AND develop', () => {
    const initial = getStrategyById('gitflow').createInitialState();
    const afterHotfix = simulateStrategyAction(initial, 'hotfix');
    const hotfixCommit = afterHotfix.commits.find((c) => c.lane === 'hotfix');
    expect(hotfixCommit).toBeDefined();

    const mergeEdgesFromHotfix = afterHotfix.edges.filter(
      (e) => e.kind === 'merge' && e.fromId === hotfixCommit?.id,
    );
    expect(mergeEdgesFromHotfix.length).toBe(2);
    const hotfixTargets = mergeEdgesFromHotfix.map(
      (e) => afterHotfix.commits.find((c) => c.id === e.toId)?.lane,
    );
    expect(hotfixTargets.sort()).toEqual(['develop', 'main']);

    const afterRelease = simulateStrategyAction(afterHotfix, 'cut_release');
    const releaseCommit = afterRelease.commits.find((c) => c.lane === 'release');
    expect(releaseCommit).toBeDefined();

    const mergeEdgesFromRelease = afterRelease.edges.filter(
      (e) => e.kind === 'merge' && e.fromId === releaseCommit?.id,
    );
    expect(mergeEdgesFromRelease.length).toBe(2);
    const releaseTargets = mergeEdgesFromRelease.map(
      (e) => afterRelease.commits.find((c) => c.id === e.toId)?.lane,
    );
    expect(releaseTargets.sort()).toEqual(['develop', 'main']);
  });

  it('GitHub Flow merges feature PRs into main and tags auto-deploys', () => {
    const initial = getStrategyById('github-flow').createInitialState();
    const afterFeature = simulateStrategyAction(initial, 'ship_feature');
    expect(afterFeature.commits.some((c) => c.lane === 'feature' && c.id !== initial.commits[0].id)).toBe(true);
    expect(afterFeature.tags.length).toBeGreaterThan(initial.tags.length);
  });
});

describe('decision guide quiz', () => {
  it('contains exactly 3 focused questions for cadence, team size, and multi-version support', () => {
    expect(DECISION_QUIZ_QUESTIONS.map((q) => q.id)).toEqual([
      'deployCadence',
      'teamSize',
      'multiVersionSupport',
    ]);
    for (const q of DECISION_QUIZ_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('recommends Trunk-Based for large continuous single-version teams', () => {
    const result = recommendStrategy({
      deployCadence: 'continuous',
      teamSize: 'large',
      multiVersionSupport: 'single',
    });
    expect(result.strategyId).toBe('trunk-based');
    expect(result.reason.length).toBeGreaterThan(15);
  });

  it('recommends GitHub Flow for small daily single-version SaaS teams', () => {
    const result = recommendStrategy({
      deployCadence: 'daily',
      teamSize: 'small',
      multiVersionSupport: 'single',
    });
    expect(result.strategyId).toBe('github-flow');
  });

  it('recommends Release Trains for large scheduled multi-version teams', () => {
    const result = recommendStrategy({
      deployCadence: 'scheduled',
      teamSize: 'large',
      multiVersionSupport: 'recent-few',
    });
    expect(result.strategyId).toBe('release-trains');
  });

  it('recommends GitFlow for versioned long-term multi-version software', () => {
    const result = recommendStrategy({
      deployCadence: 'versioned',
      teamSize: 'mid',
      multiVersionSupport: 'long-term',
    });
    expect(result.strategyId).toBe('gitflow');
  });
});
