import { describe, expect, it } from 'vitest';
import { computeDagLayout, executeGitCommand, getHeadCommitId } from '../../../engine';
import type { GitRepoState } from '../../../engine';
import { DEVELOPER_PALETTE, STORIES, getStoryBySlug } from '../index';

const EXPECTED_SLUGS = [
  'race-to-main',
  'same-file-collision',
  'force-push-disaster',
  'semantic-conflict-queue',
  'google-release-train',
] as const;

function cloneState(state: GitRepoState): GitRepoState {
  return JSON.parse(JSON.stringify(state)) as GitRepoState;
}

function runSequence(initial: GitRepoState, commands: string[]): GitRepoState {
  let current = cloneState(initial);
  for (const cmd of commands) {
    const res = executeGitCommand(current, cmd);
    expect(res.error, `Command "${cmd}" failed: ${res.error}`).toBeUndefined();
    current = res.state;
  }
  return current;
}

describe('Story Mode data catalog', () => {
  it('defines the canonical multi-developer palette', () => {
    expect(DEVELOPER_PALETTE.maya.color).toBe('#2563EB');
    expect(DEVELOPER_PALETTE.leo.color).toBe('#B45309');
    expect(DEVELOPER_PALETTE.priya.color).toBe('#7C3AED');
    expect(DEVELOPER_PALETTE.remote.color).toBe('#2D6A4F');
  });

  it('exports all 5 expected story chapters in order', () => {
    expect(STORIES.map((story) => story.slug)).toEqual([...EXPECTED_SLUGS]);
    for (const slug of EXPECTED_SLUGS) {
      expect(getStoryBySlug(slug)?.slug).toBe(slug);
    }
    expect(getStoryBySlug('does-not-exist')).toBeUndefined();
  });

  it('gives every chapter 5-8 steps with valid metadata and DAG snapshots', () => {
    const validActors = new Set(['maya', 'leo', 'priya', 'remote', 'all']);
    const validCi = new Set(['idle', 'running', 'passing', 'failing', 'conflict']);

    for (const story of STORIES) {
      expect(story.title.length).toBeGreaterThan(3);
      expect(story.summary.length).toBeGreaterThan(10);
      expect(story.concepts.length).toBeGreaterThan(0);
      expect(story.steps.length).toBeGreaterThanOrEqual(5);
      expect(story.steps.length).toBeLessThanOrEqual(8);

      const stepIds = new Set<string>();
      for (const step of story.steps) {
        expect(stepIds.has(step.id), `Duplicate step id ${step.id} in ${story.slug}`).toBe(false);
        stepIds.add(step.id);

        expect(step.title.length).toBeGreaterThan(2);
        expect(step.narration.length).toBeGreaterThan(15);
        expect(step.whatToWatch.length).toBeGreaterThan(10);
        expect(step.ciNote.length).toBeGreaterThan(3);
        expect(validActors.has(step.activeDev)).toBe(true);
        expect(validCi.has(step.ciStatus)).toBe(true);

        const expectedDevCount = story.slug === 'google-release-train' ? 3 : 2;
        expect(step.developers.length).toBe(expectedDevCount);

        for (const dev of step.developers) {
          expect(dev.name.length).toBeGreaterThan(0);
          expect(dev.role.length).toBeGreaterThan(0);
          expect(dev.statusLabel.length).toBeGreaterThan(0);
          expect(dev.color).toBe(DEVELOPER_PALETTE[dev.id].color);
          expect(Object.keys(dev.state.commits).length).toBeGreaterThan(0);
          const layout = computeDagLayout(dev.state);
          expect(layout.nodes.length).toBe(Object.keys(dev.state.commits).length);
          expect(Number.isFinite(layout.width)).toBe(true);
          expect(Number.isFinite(layout.height)).toBe(true);
        }

        expect(Object.keys(step.remoteState.commits).length).toBeGreaterThan(0);
        const remoteLayout = computeDagLayout(step.remoteState);
        expect(remoteLayout.nodes.length).toBe(Object.keys(step.remoteState.commits).length);
      }
    }
  });

  it('includes at least one verified interactive checkpoint per chapter', () => {
    for (const story of STORIES) {
      const checkpoints = story.steps.filter((step) => step.checkpoint !== undefined);
      expect(checkpoints.length, `${story.slug} should have at least 1 checkpoint`).toBeGreaterThanOrEqual(1);

      for (const step of checkpoints) {
        const cp = step.checkpoint!;
        const dev = step.developers.find((d) => d.id === cp.developerId);
        expect(dev, `Checkpoint developer ${cp.developerId} missing in ${step.id}`).toBeDefined();
        expect(cp.prompt.length).toBeGreaterThan(10);
        expect(cp.hint.length).toBeGreaterThan(5);
        expect(cp.suggestedCommands.length).toBeGreaterThan(0);
        expect(cp.solutionCommands.length).toBeGreaterThan(0);
        expect(cp.successMessage.length).toBeGreaterThan(5);

        expect(cp.checkSolved(dev!.state), `${step.id} initial state must not already be solved`).toBe(false);

        const solvedA = runSequence(dev!.state, cp.solutionCommands);
        const solvedB = runSequence(dev!.state, cp.solutionCommands);

        expect(cp.checkSolved(solvedA), `${step.id} solutionCommands must solve checkpoint`).toBe(true);
        expect(solvedA.commitOrder).toEqual(solvedB.commitOrder);
      }
    }
  });

  it('models chapter 1 (race-to-main) rejected push and linear rebase recovery', () => {
    const story = getStoryBySlug('race-to-main')!;
    const rejectedStep = story.steps.find((s) => s.ciStatus === 'failing' || s.id.includes('rejected'));
    expect(rejectedStep).toBeDefined();
    const leoAtReject = rejectedStep!.developers.find((d) => d.id === 'leo')!;
    expect(leoAtReject.state.remoteOnlyCommitIds.length).toBeGreaterThan(0);

    const cpStep = story.steps.find((s) => s.checkpoint)!;
    const leo = cpStep.developers.find((d) => d.id === 'leo')!;
    const solved = runSequence(leo.state, cpStep.checkpoint!.solutionCommands);
    const headId = getHeadCommitId(solved)!;
    expect(solved.remoteOnlyCommitIds).toHaveLength(0);
    expect(solved.branches.main).toBe(solved.remoteBranches['origin/main']);
    expect(solved.commits[headId]?.parentIds.length).toBe(1);
  });

  it('models chapter 2 (same-file-collision) conflict in src/checkout.ts and clean resolution', () => {
    const story = getStoryBySlug('same-file-collision')!;
    const conflictStep = story.steps.find((s) => s.ciStatus === 'conflict');
    expect(conflictStep).toBeDefined();
    const cpStep = story.steps.find((s) => s.checkpoint)!;
    const dev = cpStep.developers.find((d) => d.id === cpStep.checkpoint!.developerId)!;
    expect(dev.state.conflicts['src/checkout.ts']).toBeDefined();

    const solved = runSequence(dev.state, cpStep.checkpoint!.solutionCommands);
    expect(Object.keys(solved.conflicts)).toHaveLength(0);
    expect(solved.mergeInProgress).toBeUndefined();
    const headId = getHeadCommitId(solved)!;
    expect(solved.commits[headId]?.parentIds.length).toBe(2);
  });

  it('models chapter 3 (force-push-disaster) orphaned commit and reflog rescue', () => {
    const story = getStoryBySlug('force-push-disaster')!;
    const cpStep = story.steps.find((s) => s.checkpoint)!;
    const maya = cpStep.developers.find((d) => d.id === 'maya')!;
    const orphanedCommits = Object.values(maya.state.commits).filter((c) => c.orphaned);
    expect(orphanedCommits.length).toBeGreaterThan(0);
    expect(maya.state.reflog.length).toBeGreaterThanOrEqual(2);

    const solved = runSequence(maya.state, cpStep.checkpoint!.solutionCommands);
    const headId = getHeadCommitId(solved)!;
    expect(solved.commits[headId]?.files['src/webhook.ts']).toBeDefined();
    expect(solved.commits[headId]?.orphaned).toBeUndefined();
  });

  it('models chapter 4 (semantic-conflict-queue) silent semantic break caught by merge queue', () => {
    const story = getStoryBySlug('semantic-conflict-queue')!;
    const failStep = story.steps.find((s) => s.ciStatus === 'failing');
    expect(failStep).toBeDefined();

    const cpStep = story.steps.find((s) => s.checkpoint)!;
    const leo = cpStep.developers.find((d) => d.id === 'leo')!;
    const solved = runSequence(leo.state, cpStep.checkpoint!.solutionCommands);
    const headId = getHeadCommitId(solved)!;
    expect(solved.commits[headId]?.files['src/tax.ts']).toContain('computeTax');
    expect(solved.commits[headId]?.files['src/summary.ts']).toContain('computeTax');
    expect(solved.commits[headId]?.files['src/summary.ts']).not.toContain('calculateTax');
  });

  it('models chapter 5 (google-release-train) with 3 devs, stacked rebase --onto, cherry-pick, and v2.1.1 tag', () => {
    const story = getStoryBySlug('google-release-train')!;
    expect(story.developers.map((d) => d.id)).toEqual(['leo', 'maya', 'priya']);

    const checkpoints = story.steps.filter((s) => s.checkpoint);
    expect(checkpoints.length).toBeGreaterThanOrEqual(2);

    const rebaseCp = checkpoints.find((s) => s.checkpoint!.developerId === 'leo')!;
    const leoSolved = runSequence(
      rebaseCp.developers.find((d) => d.id === 'leo')!.state,
      rebaseCp.checkpoint!.solutionCommands,
    );
    expect(leoSolved.commits[leoSolved.branches['stack/3-ui']!]?.files['db/schema.sql']).toBeDefined();
    expect(leoSolved.commits[leoSolved.branches['stack/3-ui']!]?.files['src/api/orders.ts']).toBeDefined();
    expect(leoSolved.commits[leoSolved.branches['stack/3-ui']!]?.files['src/ui/OrdersPage.tsx']).toBeDefined();

    const releaseCp = checkpoints.find((s) => s.checkpoint!.developerId === 'priya')!;
    const priyaSolved = runSequence(
      releaseCp.developers.find((d) => d.id === 'priya')!.state,
      releaseCp.checkpoint!.solutionCommands,
    );
    expect(priyaSolved.tags['v2.1.1']).toBeDefined();
    expect(priyaSolved.branches['release/v2.1']).toBe(priyaSolved.tags['v2.1.1']?.commitId);
  });
});
