import { describe, expect, it } from 'vitest';
import { createInitialRepo, executeGitCommand } from '../../../engine';
import type { GitRepoState } from '../../../engine';
import { INCIDENT_DRILLS, buildDrillInitialState, getIncidentDrillById } from '../index';
import type { IncidentDrill } from '../types';

function runSequence(start: GitRepoState, commands: string[]): { state: GitRepoState; errors: string[] } {
  let state = start;
  const errors: string[] = [];
  for (const cmd of commands) {
    const result = executeGitCommand(state, cmd);
    if (result.error) errors.push(`${cmd}: ${result.error}`);
    state = result.state;
  }
  return { state, errors };
}

function requireDrill(id: string): IncidentDrill {
  const drill = getIncidentDrillById(id);
  if (!drill) throw new Error(`Missing drill: ${id}`);
  return drill;
}

describe('incident fire-drills catalog', () => {
  it('defines all 4 realistic on-call drills with expected severities and SLAs', () => {
    expect(INCIDENT_DRILLS.map((d) => ({ id: d.id, severity: d.severity, slaSeconds: d.slaSeconds }))).toEqual([
      { id: 'p0-bad-deploy-revert', severity: 'P0', slaSeconds: 120 },
      { id: 'p0-leaked-api-key', severity: 'P0', slaSeconds: 150 },
      { id: 'p1-bisect-checkout-regression', severity: 'P1', slaSeconds: 180 },
      { id: 'p0-release-train-hotfix', severity: 'P0', slaSeconds: 180 },
    ]);

    for (const drill of INCIDENT_DRILLS) {
      expect(drill.slug).toBe(drill.id);
      expect(drill.title.length).toBeGreaterThan(5);
      expect(drill.service.length).toBeGreaterThan(2);
      expect(drill.pagerAlert.length).toBeGreaterThan(10);
      expect(drill.briefing.length).toBeGreaterThan(20);
      expect(drill.suggestedCommands.length).toBeGreaterThanOrEqual(2);
      expect(drill.solutionCommands.length).toBeGreaterThanOrEqual(2);
      expect(drill.hints.length).toBeGreaterThanOrEqual(2);
      expect(drill.runbookSteps.length).toBeGreaterThanOrEqual(2);
      expect(drill.bigTechLesson.length).toBeGreaterThan(20);
      expect(drill.debriefSummary.length).toBeGreaterThan(20);
      expect(getIncidentDrillById(drill.id)).toBe(drill);
    }

    expect(getIncidentDrillById('does-not-exist')).toBeUndefined();
  });

  for (const expectedId of [
    'p0-bad-deploy-revert',
    'p0-leaked-api-key',
    'p1-bisect-checkout-regression',
    'p0-release-train-hotfix',
  ]) {
    describe(`drill: ${expectedId}`, () => {
      it('runs setupCommands cleanly and starts unresolved', () => {
        const drill = requireDrill(expectedId);
        const setupResult = runSequence(createInitialRepo(drill.preset), drill.setupCommands);
        expect(setupResult.errors).toEqual([]);

        const initial = buildDrillInitialState(drill);
        expect(drill.checkResolved(initial)).toBe(false);
        expect(initial.commandHistory).toEqual([]);
      });

      it('resolves cleanly with zero errors when running solutionCommands', () => {
        const drill = requireDrill(expectedId);
        const initial = buildDrillInitialState(drill);

        let state = initial;
        for (let i = 0; i < drill.solutionCommands.length; i += 1) {
          const cmd = drill.solutionCommands[i]!;
          const result = executeGitCommand(state, cmd);
          expect(result.error, `Error running "${cmd}" in ${drill.id}`).toBeUndefined();
          state = result.state;
          if (i < drill.solutionCommands.length - 1) {
            expect(
              drill.checkResolved(state),
              `Drill ${drill.id} resolved prematurely after step ${i + 1}: "${cmd}"`,
            ).toBe(false);
          }
        }

        expect(drill.checkResolved(state)).toBe(true);
      });
    });
  }
});

describe('incident fire-drill safety guardrails', () => {
  it('p0-bad-deploy-revert rejects local revert without push and rejects force-push reset', () => {
    const drill = requireDrill('p0-bad-deploy-revert');
    const initial = buildDrillInitialState(drill);

    const localOnly = runSequence(initial, ['git revert HEAD']);
    expect(localOnly.errors).toEqual([]);
    expect(drill.checkResolved(localOnly.state)).toBe(false);

    const forcePush = runSequence(initial, ['git reset --hard HEAD~1', 'git push --force origin main']);
    expect(forcePush.errors).toEqual([]);
    expect(drill.checkResolved(forcePush.state)).toBe(false);
  });

  it('p0-leaked-api-key ensures .env is absent from HEAD snapshot and staging area while keeping src/payments.ts', () => {
    const drill = requireDrill('p0-leaked-api-key');
    const initial = buildDrillInitialState(drill);

    // Committing without unstaging .env still leaves secret in HEAD.
    const stillLeaked = runSequence(initial, ['git reset --soft HEAD~1', 'git commit -m "retry commit"']);
    expect(stillLeaked.errors).toEqual([]);
    expect(drill.checkResolved(stillLeaked.state)).toBe(false);

    const fixed = runSequence(initial, drill.solutionCommands);
    expect(fixed.errors).toEqual([]);
    const tip = fixed.state.branches['feat/payments'];
    expect(tip).toBeTruthy();
    const headFiles = fixed.state.commits[tip!]?.files ?? {};
    expect('.env' in headFiles).toBe(false);
    expect('src/payments.ts' in headFiles).toBe(true);
    expect('.env' in fixed.state.stagingArea).toBe(false);
  });

  it('p1-bisect-checkout-regression identifies the actual buggy commit', () => {
    const drill = requireDrill('p1-bisect-checkout-regression');
    const initial = buildDrillInitialState(drill);
    expect(initial.bisect.culpritCommitId).toBeUndefined();

    const fixed = runSequence(initial, drill.solutionCommands);
    expect(fixed.errors).toEqual([]);
    const culpritId = fixed.state.bisect.culpritCommitId;
    expect(culpritId).toBeTruthy();
    expect(fixed.state.commits[culpritId!]?.isBuggy).toBe(true);
  });

  it('p0-release-train-hotfix rejects merging all of main into release/v1.2 and requires v1.2.1 tag', () => {
    const drill = requireDrill('p0-release-train-hotfix');
    const initial = buildDrillInitialState(drill);

    // Merging all of main drags in unreleased analytics/dashboard features.
    const mergedMain = runSequence(initial, ['git switch release/v1.2', 'git merge main', 'git tag v1.2.1']);
    expect(mergedMain.errors).toEqual([]);
    expect(drill.checkResolved(mergedMain.state)).toBe(false);

    // Cherry-picking without tagging v1.2.1 is incomplete.
    const untagged = runSequence(initial, ['git switch release/v1.2', 'git cherry-pick main~1']);
    expect(untagged.errors).toEqual([]);
    expect(drill.checkResolved(untagged.state)).toBe(false);

    const fixed = runSequence(initial, drill.solutionCommands);
    const releaseTip = fixed.state.branches['release/v1.2']!;
    const releaseFiles = fixed.state.commits[releaseTip]!.files;
    expect(releaseFiles['src/invoice.ts']).toContain('Math.round');
    expect('src/analytics.ts' in releaseFiles).toBe(false);
    expect(fixed.state.tags['v1.2.1']?.commitId).toBe(releaseTip);
  });
});
