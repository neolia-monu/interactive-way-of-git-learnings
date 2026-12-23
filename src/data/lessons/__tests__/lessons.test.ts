import { describe, expect, it } from 'vitest';
import {
  applyInteractiveRebase,
  createInitialRepo,
  executeGitCommand,
  getHeadCommitId,
  type GitRepoState,
  type InteractiveRebaseStep,
} from '../../../engine';
import { getLessonById, getLessonBySlug, LESSONS, LESSON_TRACKS } from '../index';
import type { Lesson } from '../types';

function runCommands(initial: GitRepoState, commands: string[], label: string): GitRepoState {
  let state = initial;
  for (const command of commands) {
    const result = executeGitCommand(state, command);
    expect(result.error, `[${label}] command "${command}" failed: ${result.error}`).toBeUndefined();
    state = result.state;
  }
  return state;
}

function buildInitialState(lesson: Lesson): GitRepoState {
  const base = createInitialRepo(lesson.preset);
  if (!lesson.setupCommands || lesson.setupCommands.length === 0) return base;
  return runCommands(base, lesson.setupCommands, `${lesson.slug} setup`);
}

function buildSquashPlan(state: GitRepoState, baseRef: string): InteractiveRebaseStep[] {
  const baseId = state.branches[baseRef] ?? state.remoteBranches[baseRef] ?? baseRef;
  const headId = getHeadCommitId(state);
  if (!headId) throw new Error('Expected HEAD commit');

  const baseAncestors = new Set<string>();
  const baseStack = [baseId];
  while (baseStack.length > 0) {
    const cur = baseStack.pop() as string;
    if (baseAncestors.has(cur)) continue;
    baseAncestors.add(cur);
    for (const p of state.commits[cur]?.parentIds ?? []) baseStack.push(p);
  }

  const headAncestors = new Set<string>();
  const headStack = [headId];
  while (headStack.length > 0) {
    const cur = headStack.pop() as string;
    if (headAncestors.has(cur)) continue;
    headAncestors.add(cur);
    for (const p of state.commits[cur]?.parentIds ?? []) headStack.push(p);
  }

  const range = state.commitOrder.filter((id) => headAncestors.has(id) && !baseAncestors.has(id));
  if (range.length < 2) {
    throw new Error(`Expected at least 2 commits to squash on top of ${baseRef}, got ${range.length}`);
  }

  return range.map((commitId, index) =>
    index === 0
      ? { commitId, action: 'reword', newMessage: 'feat(profile): add avatar upload and validation' }
      : { commitId, action: 'fixup' },
  );
}

describe('GitAtlas guided curriculum (17 labs)', () => {
  it('contains exactly 17 sequentially numbered labs weighted 3 / 4 / 5 / 5', () => {
    expect(LESSONS).toHaveLength(17);
    expect(LESSONS.map((l) => l.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
    ]);

    const uniqueIds = new Set(LESSONS.map((l) => l.id));
    const uniqueSlugs = new Set(LESSONS.map((l) => l.slug));
    expect(uniqueIds.size).toBe(17);
    expect(uniqueSlugs.size).toBe(17);

    const counts = {
      foundations: LESSONS.filter((l) => l.track === 'foundations').length,
      'day-to-day': LESSONS.filter((l) => l.track === 'day-to-day').length,
      advanced: LESSONS.filter((l) => l.track === 'advanced').length,
      'big-tech': LESSONS.filter((l) => l.track === 'big-tech').length,
    };
    expect(counts).toEqual({
      foundations: 3,
      'day-to-day': 4,
      advanced: 5,
      'big-tech': 5,
    });
    expect(LESSON_TRACKS.map((t) => t.id)).toEqual([
      'foundations',
      'day-to-day',
      'advanced',
      'big-tech',
    ]);
  });

  it('provides rich editorial metadata, hints, and lookup helpers for every lab', () => {
    for (const lesson of LESSONS) {
      expect(lesson.title.trim().length).toBeGreaterThan(4);
      expect(lesson.trackLabel.trim().length).toBeGreaterThan(3);
      expect(lesson.summary.trim().length).toBeGreaterThan(20);
      expect(lesson.mentalModel.trim().length).toBeGreaterThan(30);
      expect(lesson.bigTechNote.trim().length).toBeGreaterThan(20);
      expect(lesson.objective.trim().length).toBeGreaterThan(15);
      expect(lesson.successMessage.trim().length).toBeGreaterThan(15);
      expect(lesson.estimatedMinutes).toBeGreaterThanOrEqual(3);
      expect(lesson.suggestedCommands.length).toBeGreaterThanOrEqual(1);
      expect(lesson.hints.length).toBeGreaterThanOrEqual(2);
      expect(lesson.solutionCommands.length).toBeGreaterThanOrEqual(1);
      expect(getLessonById(lesson.id)).toBe(lesson);
      expect(getLessonBySlug(lesson.slug)).toBe(lesson);
    }
    expect(getLessonBySlug('does-not-exist')).toBeUndefined();
    expect(getLessonById('does-not-exist')).toBeUndefined();
  });

  describe('golden-path verification for all 17 labs', () => {
    for (const slug of [
      '01-four-zones',
      '02-branches-as-pointers',
      '03-amend-and-clean-commits',
      '04-stash-context-switch',
      '05-merge-conflict-anatomy',
      '06-safe-undo-revert-vs-reset',
      '07-remote-sync-rebase-force-with-lease',
      '08-interactive-rebase-squash',
      '09-surgical-rebase-onto',
      '10-cherry-pick-backport',
      '11-reflog-time-travel-rescue',
      '12-bisect-bug-hunt',
      '13-trunk-based-dev',
      '14-stacked-diffs-cls',
      '15-merge-queue-semantic-conflict',
      '16-parallel-worktrees',
      '17-release-train-fix-forward',
    ]) {
      it(`lab ${slug} starts unsolved and passes checkGoal after golden path`, () => {
        const lesson = getLessonBySlug(slug);
        expect(lesson, `Missing lesson with slug "${slug}"`).toBeDefined();
        if (!lesson) return;

        const initial = buildInitialState(lesson);
        expect(lesson.checkGoal(initial), `[${slug}] initial state should NOT pass checkGoal`).toBe(
          false,
        );

        let finalState = runCommands(initial, lesson.solutionCommands, `${slug} solution`);
        if (lesson.usesInteractiveRebase) {
          const baseRef = lesson.interactiveRebaseBase ?? 'main';
          const plan = buildSquashPlan(finalState, baseRef);
          const rebased = applyInteractiveRebase(finalState, baseRef, plan);
          expect(rebased.error, `[${slug}] interactive rebase failed: ${rebased.error}`).toBeUndefined();
          finalState = rebased.state;
        }

        expect(lesson.checkGoal(finalState), `[${slug}] final state should pass checkGoal`).toBe(true);
      });
    }
  });

  it('uses real buggy commit detection in lab 12 (git bisect)', () => {
    const lesson = getLessonBySlug('12-bisect-bug-hunt');
    expect(lesson).toBeDefined();
    if (!lesson) return;

    const initial = buildInitialState(lesson);
    const finalState = runCommands(initial, lesson.solutionCommands, '12-bisect-bug-hunt');
    expect(finalState.bisect.culpritCommitId).toBeDefined();
    const culprit = finalState.commits[finalState.bisect.culpritCommitId as string];
    expect(culprit?.isBuggy).toBe(true);
  });

  it('leaves no unresolved conflicts after lab 05 and squashes WIP commits in lab 08', () => {
    const conflictLab = getLessonBySlug('05-merge-conflict-anatomy')!;
    const conflictFinal = runCommands(
      buildInitialState(conflictLab),
      conflictLab.solutionCommands,
      '05-merge-conflict-anatomy',
    );
    expect(Object.keys(conflictFinal.conflicts)).toHaveLength(0);
    expect(conflictFinal.mergeInProgress).toBeUndefined();

    const rebaseLab = getLessonBySlug('08-interactive-rebase-squash')!;
    const beforeRebase = runCommands(
      buildInitialState(rebaseLab),
      rebaseLab.solutionCommands,
      '08-interactive-rebase-squash pre-rebase',
    );
    const mainId = beforeRebase.branches.main as string;
    const beforeHead = getHeadCommitId(beforeRebase) as string;
    const beforeChainCount = beforeRebase.commitOrder.filter(
      (id) => id !== mainId && beforeRebase.commits[id]?.parentIds[0] !== undefined,
    ).length;
    const plan = buildSquashPlan(beforeRebase, 'main');
    const afterRebase = applyInteractiveRebase(beforeRebase, 'main', plan);
    expect(afterRebase.error).toBeUndefined();
    const afterHead = getHeadCommitId(afterRebase.state) as string;
    expect(afterHead).not.toBe(beforeHead);
    expect(afterRebase.state.commits[afterHead]?.parentIds).toEqual([mainId]);
    expect(beforeChainCount).toBeGreaterThanOrEqual(2);
  });
});
