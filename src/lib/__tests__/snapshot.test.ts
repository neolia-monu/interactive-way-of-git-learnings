import { describe, expect, it } from 'vitest';
import { createInitialRepo, executeGitCommand } from '../../engine';
import {
  MAX_SNAPSHOT_URL_CHARS,
  buildShareUrl,
  decodeSharePayload,
  describePuzzleGoal,
  encodeSharePayload,
  evaluatePuzzleGoal,
  parseShareParam,
  reconstructRepoFromPayload,
} from '../snapshot';
import type { PuzzleGoal, PuzzleSharePayload, SnapshotSharePayload } from '../snapshot';

function encodeRawJson(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('snapshot URL encoding and decoding', () => {
  it('defines MAX_SNAPSHOT_URL_CHARS as 8192', () => {
    expect(MAX_SNAPSHOT_URL_CHARS).toBe(8192);
  });

  it('roundtrips snapshot payloads including UTF-8 characters', () => {
    const payload: SnapshotSharePayload = {
      v: 1,
      mode: 'snapshot',
      preset: 'clean',
      commands: [
        'git switch -c feat/café-日本語',
        'edit README.md "Hello 🚀 world — résumé"',
        'git add README.md',
        'git commit -m "feat: add UTF-8 greeting ✨"',
      ],
    };

    const encoded = encodeSharePayload(payload);
    expect(encoded).toMatch(/^[A-Za-z0-9\-_]+$/);

    const decoded = decodeSharePayload(encoded);
    expect(decoded).toEqual({ ok: true, payload });
  });

  it('roundtrips puzzle payloads including UTF-8 characters', () => {
    const payload: PuzzleSharePayload = {
      v: 1,
      mode: 'puzzle',
      title: 'Fix the release train 🚂',
      objective: 'Create branch hotfix/naïve and leave the tree clean — 頑張って!',
      preset: 'release-train',
      setupCommands: ['git switch release/v1.2'],
      goal: { type: 'branch-exists', branch: 'hotfix/naïve' },
    };

    const decoded = decodeSharePayload(encodeSharePayload(payload));
    expect(decoded).toEqual({ ok: true, payload });
  });

  it('rejects empty, malformed base64url, and invalid JSON inputs gracefully', () => {
    expect(decodeSharePayload('').ok).toBe(false);
    expect(decodeSharePayload('not!valid@base64').ok).toBe(false);
    expect(decodeSharePayload('abcde').ok).toBe(false); // length % 4 === 1
    expect(decodeSharePayload(btoa('not json').replace(/=+$/, '')).ok).toBe(false);
  });

  it('rejects invalid UTF-8 byte sequences gracefully', () => {
    // 0xFF 0xFE is not valid UTF-8
    const invalidUtf8 = btoa(String.fromCharCode(0xff, 0xfe))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const result = decodeSharePayload(invalidUtf8);
    expect(result.ok).toBe(false);
  });

  it('rejects wrong payload version', () => {
    const encoded = encodeRawJson({ v: 2, mode: 'snapshot', preset: 'clean', commands: [] });
    const result = decodeSharePayload(encoded);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/version/i);
    }
  });

  it('rejects unknown preset names', () => {
    const encoded = encodeRawJson({ v: 1, mode: 'snapshot', preset: 'unknown-preset', commands: [] });
    const result = decodeSharePayload(encoded);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/preset/i);
    }
  });

  it('rejects invalid modes, non-string command arrays, and malformed puzzle goals', () => {
    expect(decodeSharePayload(encodeRawJson({ v: 1, mode: 'other', preset: 'clean' })).ok).toBe(false);
    expect(decodeSharePayload(encodeRawJson({ v: 1, mode: 'snapshot', preset: 'clean', commands: [123] })).ok).toBe(false);
    expect(
      decodeSharePayload(
        encodeRawJson({
          v: 1,
          mode: 'puzzle',
          title: '',
          objective: 'desc',
          preset: 'clean',
          setupCommands: [],
          goal: { type: 'clean-working-tree' },
        }),
      ).ok,
    ).toBe(false);
    expect(
      decodeSharePayload(
        encodeRawJson({
          v: 1,
          mode: 'puzzle',
          title: 'Test',
          objective: 'desc',
          preset: 'clean',
          setupCommands: [],
          goal: { type: 'commit-count-min', min: 0 },
        }),
      ).ok,
    ).toBe(false);
    expect(
      decodeSharePayload(
        encodeRawJson({
          v: 1,
          mode: 'puzzle',
          title: 'Test',
          objective: 'desc',
          preset: 'clean',
          setupCommands: [],
          goal: { type: 'branch-exists', branch: '  ' },
        }),
      ).ok,
    ).toBe(false);
    expect(
      decodeSharePayload(
        encodeRawJson({
          v: 1,
          mode: 'puzzle',
          title: 'Test',
          objective: 'desc',
          preset: 'clean',
          setupCommands: [],
          goal: { type: 'unknown-goal' },
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects oversized encoded strings in decodeSharePayload', () => {
    const huge = 'a'.repeat(MAX_SNAPSHOT_URL_CHARS + 1);
    const result = decodeSharePayload(huge);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/8192|length|limit|exceed/i);
    }
  });
});

describe('buildShareUrl and parseShareParam', () => {
  it('builds a /playground?snapshot=... URL and reports its exact length', () => {
    const payload: SnapshotSharePayload = {
      v: 1,
      mode: 'snapshot',
      preset: 'diverged-remote',
      commands: ['git status'],
    };

    const built = buildShareUrl('https://gitatlas.example.com/learn?foo=bar#hash', payload);
    expect(built.ok).toBe(true);
    if (built.ok) {
      const parsedUrl = new URL(built.url);
      expect(parsedUrl.pathname).toBe('/playground');
      expect(parsedUrl.searchParams.has('snapshot')).toBe(true);
      expect(built.length).toBe(built.url.length);
      expect(parseShareParam(parsedUrl.search)).toEqual({ ok: true, payload });
    }
  });

  it('rejects URLs that exceed MAX_SNAPSHOT_URL_CHARS', () => {
    const payload: SnapshotSharePayload = {
      v: 1,
      mode: 'snapshot',
      preset: 'clean',
      commands: [`edit big.txt "${'x'.repeat(MAX_SNAPSHOT_URL_CHARS)}"`],
    };

    const built = buildShareUrl('https://gitatlas.example.com', payload);
    expect(built.ok).toBe(false);
    if (!built.ok) {
      expect(built.error).toMatch(/8192|exceed|limit/i);
    }
  });

  it('returns null from parseShareParam when no snapshot param is present', () => {
    expect(parseShareParam('')).toBeNull();
    expect(parseShareParam('?lesson=basics')).toBeNull();
  });

  it('returns an error object from parseShareParam when snapshot param is corrupt', () => {
    const result = parseShareParam('?snapshot=%%%corrupt%%%');
    expect(result).not.toBeNull();
    expect(result?.ok).toBe(false);
  });
});

describe('reconstructRepoFromPayload', () => {
  it('replays snapshot commands on top of the starting preset with no warnings on valid history', () => {
    const payload: SnapshotSharePayload = {
      v: 1,
      mode: 'snapshot',
      preset: 'clean',
      commands: ['git switch -c feat/share', 'touch src/share.ts', 'git add src/share.ts', 'git commit -m "feat: share"'],
    };

    const { state, warnings } = reconstructRepoFromPayload(payload);
    expect(warnings).toEqual([]);
    expect(state.head).toEqual({ type: 'branch', ref: 'feat/share' });
    expect(state.branches['feat/share']).toBeDefined();
    expect(state.commitOrder.length).toBe(4);
  });

  it('replays puzzle setupCommands and records non-fatal warnings for failing commands', () => {
    const payload: PuzzleSharePayload = {
      v: 1,
      mode: 'puzzle',
      title: 'Warning test',
      objective: 'Verify graceful recovery',
      preset: 'clean',
      setupCommands: ['git switch -c feat/ok', '', 'git checkout does-not-exist', 'git tag v0.1'],
      goal: { type: 'tag-exists', tag: 'v0.1' },
    };

    const { state, warnings } = reconstructRepoFromPayload(payload);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/does-not-exist/);
    expect(state.branches['feat/ok']).toBeDefined();
    expect(state.tags['v0.1']).toBeDefined();
  });
});

describe('evaluatePuzzleGoal and describePuzzleGoal', () => {
  it('evaluates branch-exists goal accurately', () => {
    const state = createInitialRepo('clean');
    const goal: PuzzleGoal = { type: 'branch-exists', branch: 'feat/login' };

    expect(evaluatePuzzleGoal(state, goal)).toBe(false);
    expect(describePuzzleGoal(goal)).toMatch(/branch/i);
    expect(describePuzzleGoal(goal)).toContain('feat/login');

    const next = executeGitCommand(state, 'git branch feat/login').state;
    expect(evaluatePuzzleGoal(next, goal)).toBe(true);
  });

  it('evaluates head-branch goal accurately', () => {
    const state = createInitialRepo('clean');
    const goal: PuzzleGoal = { type: 'head-branch', branch: 'hotfix/auth' };

    expect(evaluatePuzzleGoal(state, goal)).toBe(false);
    expect(describePuzzleGoal(goal)).toMatch(/HEAD/i);
    expect(describePuzzleGoal(goal)).toContain('hotfix/auth');

    const branched = executeGitCommand(state, 'git branch hotfix/auth').state;
    expect(evaluatePuzzleGoal(branched, goal)).toBe(false);

    const switched = executeGitCommand(branched, 'git switch hotfix/auth').state;
    expect(evaluatePuzzleGoal(switched, goal)).toBe(true);
  });

  it('evaluates tag-exists goal accurately', () => {
    const state = createInitialRepo('clean');
    const goal: PuzzleGoal = { type: 'tag-exists', tag: 'v1.0.0' };

    expect(evaluatePuzzleGoal(state, goal)).toBe(false);
    expect(describePuzzleGoal(goal)).toMatch(/tag/i);
    expect(describePuzzleGoal(goal)).toContain('v1.0.0');

    const tagged = executeGitCommand(state, 'git tag v1.0.0').state;
    expect(evaluatePuzzleGoal(tagged, goal)).toBe(true);
  });

  it('evaluates commit-count-min goal accurately', () => {
    const state = createInitialRepo('clean'); // 3 commits
    const goal: PuzzleGoal = { type: 'commit-count-min', min: 4 };

    expect(evaluatePuzzleGoal(state, goal)).toBe(false);
    expect(describePuzzleGoal(goal)).toContain('4');
    expect(describePuzzleGoal({ type: 'commit-count-min', min: 1 })).toMatch(/1 commit\b/);

    let next = executeGitCommand(state, 'touch a.ts').state;
    next = executeGitCommand(next, 'git add a.ts').state;
    next = executeGitCommand(next, 'git commit -m "add a"').state;
    expect(evaluatePuzzleGoal(next, goal)).toBe(true);
  });

  it('evaluates clean-working-tree goal accurately', () => {
    const state = createInitialRepo('clean');
    const goal: PuzzleGoal = { type: 'clean-working-tree' };

    expect(evaluatePuzzleGoal(state, goal)).toBe(true);
    expect(describePuzzleGoal(goal)).toMatch(/clean/i);

    const dirty = executeGitCommand(state, 'touch dirty.txt').state;
    expect(evaluatePuzzleGoal(dirty, goal)).toBe(false);

    const staged = executeGitCommand(dirty, 'git add dirty.txt').state;
    expect(evaluatePuzzleGoal(staged, goal)).toBe(false);

    const committed = executeGitCommand(staged, 'git commit -m "clean up"').state;
    expect(evaluatePuzzleGoal(committed, goal)).toBe(true);
  });
});
