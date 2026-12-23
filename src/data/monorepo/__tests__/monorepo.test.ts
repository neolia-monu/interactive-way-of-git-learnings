import { describe, expect, it } from 'vitest';
import {
  MONOREPO_DIRECTORIES,
  MONOREPO_LABS,
  MONOREPO_TOTAL_MB,
  MONOREPO_TOTAL_OBJECTS,
  TOOL_VS_PIPER_MATRIX,
  createInitialMonorepoState,
  executeMonorepoCommand,
  getMonorepoLabById,
} from '../index';
import type { MonorepoState } from '../index';

function runCommands(initial: MonorepoState, commands: string[]) {
  let state = initial;
  const outputs: string[][] = [];
  const errors: Array<string | undefined> = [];

  for (const cmd of commands) {
    const result = executeMonorepoCommand(state, cmd);
    state = result.state;
    outputs.push(result.output);
    errors.push(result.error);
  }

  return { state, outputs, errors };
}

function assertInvariants(state: MonorepoState) {
  expect(state.totalRepoMB).toBe(MONOREPO_TOTAL_MB);
  expect(state.downloadedMB).toBeGreaterThanOrEqual(0);
  expect(state.downloadedMB).toBeLessThanOrEqual(state.totalRepoMB);

  expect(state.blobsFetched).toBeGreaterThanOrEqual(0);
  expect(state.blobsDeferred).toBeGreaterThanOrEqual(0);
  expect(state.blobsFetched + state.blobsDeferred).toBe(MONOREPO_TOTAL_OBJECTS);

  expect(state.checkedOutFiles).toBeGreaterThanOrEqual(0);
  expect(state.checkedOutFiles).toBeLessThanOrEqual(state.totalFiles);
  expect(state.workingTreeMB).toBeGreaterThanOrEqual(0);
}

describe('monorepo simulator data & invariants', () => {
  it('models the 42,000 MB / 2,400,000-object enterprise monorepo with all 5 required directories', () => {
    const dirPaths = MONOREPO_DIRECTORIES.map((d) => d.path);
    expect(dirPaths).toEqual([
      'services/payments',
      'services/search',
      'apps/web',
      'libs/design-system',
      'vendor/crypto-sdk',
    ]);

    const historicalTotal = MONOREPO_DIRECTORIES.reduce((acc, d) => acc + d.historicalMB, 0);
    expect(historicalTotal).toBe(42_000);

    const submodule = MONOREPO_DIRECTORIES.find((d) => d.path === 'vendor/crypto-sdk');
    expect(submodule?.isSubmodule).toBe(true);

    const initial = createInitialMonorepoState();
    assertInvariants(initial);
    expect(initial.totalRepoMB).toBe(42_000);
    expect(initial.downloadedMB).toBe(42_000);
    expect(initial.blobsFetched).toBe(2_400_000);
    expect(initial.blobsDeferred).toBe(0);
  });

  it('orders clone download sizes monotonically: blobless+shallow < blobless < shallow < full', () => {
    const base = createInitialMonorepoState();
    const url = 'https://git.corp.internal/acme/monorepo.git';

    const full = executeMonorepoCommand(base, `git clone ${url}`).state;
    const shallow = executeMonorepoCommand(base, `git clone --depth=1 ${url}`).state;
    const blobless = executeMonorepoCommand(base, `git clone --filter=blob:none ${url}`).state;
    const both = executeMonorepoCommand(
      base,
      `git clone --filter=blob:none --depth=1 ${url}`,
    ).state;

    for (const s of [full, shallow, blobless, both]) {
      assertInvariants(s);
    }

    expect(both.downloadedMB).toBeLessThan(blobless.downloadedMB);
    expect(blobless.downloadedMB).toBeLessThan(shallow.downloadedMB);
    expect(shallow.downloadedMB).toBeLessThan(full.downloadedMB);
    expect(both.downloadedMB).toBeCloseTo(180, -1);
    expect(both.blobless).toBe(true);
    expect(both.shallowDepth).toBe(1);
    expect(both.blobsDeferred).toBeGreaterThan(2_000_000);
  });

  it('supports sparse-checkout cone init, set, list, and disable with exact file delta math', () => {
    const start = executeMonorepoCommand(
      createInitialMonorepoState(),
      'git clone --filter=blob:none --depth=1 https://git.corp.internal/acme/monorepo.git',
    ).state;

    const init = executeMonorepoCommand(start, 'git sparse-checkout init --cone');
    expect(init.error).toBeUndefined();
    expect(init.state.sparseMode).toBe('cone');
    assertInvariants(init.state);

    const setRes = executeMonorepoCommand(
      init.state,
      'git sparse-checkout set services/payments libs/design-system',
    );
    expect(setRes.error).toBeUndefined();
    expect(setRes.state.sparsePaths).toEqual(['services/payments', 'libs/design-system']);
    expect(setRes.state.checkedOutFiles).toBe(4200 + 3100);
    expect(setRes.state.workingTreeMB).toBe(620 + 410);
    assertInvariants(setRes.state);

    const listRes = executeMonorepoCommand(setRes.state, 'git sparse-checkout list');
    expect(listRes.error).toBeUndefined();
    expect(listRes.output.join('\n')).toContain('services/payments');
    expect(listRes.output.join('\n')).toContain('libs/design-system');

    const disableRes = executeMonorepoCommand(setRes.state, 'git sparse-checkout disable');
    expect(disableRes.error).toBeUndefined();
    expect(disableRes.state.sparseMode).toBe('disabled');
    expect(disableRes.state.sparsePaths).toEqual([]);
    expect(disableRes.state.checkedOutFiles).toBeGreaterThan(setRes.state.checkedOutFiles);
    assertInvariants(disableRes.state);
  });

  it('rejects sparse-checkout set when cone mode is not initialized or directory is unknown', () => {
    const base = createInitialMonorepoState();
    const notInit = executeMonorepoCommand(base, 'git sparse-checkout set services/payments');
    expect(notInit.error).toMatch(/init --cone/i);

    const inited = executeMonorepoCommand(base, 'git sparse-checkout init --cone').state;
    const unknown = executeMonorepoCommand(inited, 'git sparse-checkout set services/unknown');
    expect(unknown.error).toMatch(/unknown/i);
  });

  it('detects submodule detached-drift and recovers to pinned SHA on update --init --recursive', () => {
    const lab = getMonorepoLabById('submodule-pin-recovery');
    const initial = lab.createInitialState();
    const sub = initial.submodules[0];
    expect(sub.path).toBe('vendor/crypto-sdk');
    expect(sub.status).toBe('detached-drift');
    expect(sub.checkedOutSha).not.toBe(sub.pinnedSha);

    const statusRes = executeMonorepoCommand(initial, 'git submodule status');
    expect(statusRes.error).toBeUndefined();
    expect(statusRes.output.join('\n')).toContain('vendor/crypto-sdk');
    expect(statusRes.output.join('\n')).toMatch(/drift|\+/i);

    const updateRes = executeMonorepoCommand(
      statusRes.state,
      'git submodule update --init --recursive',
    );
    expect(updateRes.error).toBeUndefined();
    const fixed = updateRes.state.submodules[0];
    expect(fixed.status).toBe('synced');
    expect(fixed.checkedOutSha).toBe(fixed.pinnedSha);
    assertInvariants(updateRes.state);
  });

  it('supports commit signing config, commit -S, and verify-commit HEAD', () => {
    const initial = createInitialMonorepoState();

    // Verifying HEAD with no commits fails cleanly
    const earlyVerify = executeMonorepoCommand(initial, 'git verify-commit HEAD');
    expect(earlyVerify.error).toBeTruthy();

    // Unsigned commit fails verification
    const unsigned = executeMonorepoCommand(initial, 'git commit -m "chore: unsigned change"');
    expect(unsigned.error).toBeUndefined();
    expect(unsigned.state.signedCommits[0].signed).toBe(false);
    const badVerify = executeMonorepoCommand(unsigned.state, 'git verify-commit HEAD');
    expect(badVerify.error).toMatch(/no signature/i);
    expect(badVerify.state.lastVerifiedCommit).toBeNull();

    // Configure signing, create signed commit, verify HEAD
    const cfg = executeMonorepoCommand(unsigned.state, 'git config commit.gpgsign true');
    expect(cfg.error).toBeUndefined();
    expect(cfg.state.signingConfigured).toBe(true);

    const signed = executeMonorepoCommand(cfg.state, 'git commit -S -m "feat: signed payment fix"');
    expect(signed.error).toBeUndefined();
    const tip = signed.state.signedCommits[signed.state.signedCommits.length - 1];
    expect(tip.signed).toBe(true);

    const goodVerify = executeMonorepoCommand(signed.state, 'git verify-commit HEAD');
    expect(goodVerify.error).toBeUndefined();
    expect(goodVerify.state.lastVerifiedCommit).toBe(tip.sha);
    expect(goodVerify.output.join('\n')).toMatch(/good .*signature/i);
  });

  it('supports du -sh and status inspection commands and rejects unsupported commands cleanly', () => {
    const state = executeMonorepoCommand(
      createInitialMonorepoState(),
      'git clone --filter=blob:none --depth=1 https://git.corp.internal/acme/monorepo.git',
    ).state;

    const du = executeMonorepoCommand(state, 'du -sh');
    expect(du.error).toBeUndefined();
    expect(du.output.join('\n')).toContain('180');

    const status = executeMonorepoCommand(state, 'status');
    expect(status.error).toBeUndefined();
    expect(status.output.join('\n')).toMatch(/blobless/i);

    const invalid = executeMonorepoCommand(state, 'git rebase --magic');
    expect(invalid.error).toMatch(/unsupported/i);
  });

  it('exports TOOL_VS_PIPER_MATRIX covering all 5 tools vs Piper/CitC conventions', () => {
    expect(TOOL_VS_PIPER_MATRIX).toHaveLength(5);
    const names = TOOL_VS_PIPER_MATRIX.map((row) => row.tool).join(' ');
    expect(names).toMatch(/Partial Clone/i);
    expect(names).toMatch(/Shallow Clone/i);
    expect(names).toMatch(/Sparse Checkout/i);
    expect(names).toMatch(/Submodules/i);
    expect(names).toMatch(/Signed Commits/i);
    for (const row of TOOL_VS_PIPER_MATRIX) {
      expect(row.piperEquivalent.length).toBeGreaterThan(5);
      expect(row.whenToUse.length).toBeGreaterThan(5);
    }
  });
});

describe('4 interactive monorepo scaling labs golden paths', () => {
  it('defines the exact 4 required lab IDs', () => {
    expect(MONOREPO_LABS.map((l) => l.id)).toEqual([
      'partial-shallow-clone',
      'sparse-checkout-cone',
      'submodule-pin-recovery',
      'signed-commits-supply-chain',
    ]);
  });

  for (const lab of MONOREPO_LABS) {
    it(`lab "${lab.id}": initial=false, solution=true with zero errors and valid invariants`, () => {
      const initial = lab.createInitialState();
      assertInvariants(initial);
      expect(lab.checkGoal(initial)).toBe(false);

      const { state: solved, errors } = runCommands(initial, lab.solutionCommands);
      for (const err of errors) {
        expect(err).toBeUndefined();
      }
      assertInvariants(solved);
      expect(lab.checkGoal(solved)).toBe(true);
    });
  }
});
