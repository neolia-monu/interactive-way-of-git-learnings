import { createInitialRepo, executeGitCommand } from '../engine';
import type { GitRepoState, PresetName } from '../engine';

export const MAX_SNAPSHOT_URL_CHARS = 8192;

export type PuzzleGoal =
  | { type: 'branch-exists'; branch: string }
  | { type: 'head-branch'; branch: string }
  | { type: 'tag-exists'; tag: string }
  | { type: 'commit-count-min'; min: number }
  | { type: 'clean-working-tree' };

export type SnapshotSharePayload = {
  v: 1;
  mode: 'snapshot';
  preset: PresetName;
  commands: string[];
};

export type PuzzleSharePayload = {
  v: 1;
  mode: 'puzzle';
  title: string;
  objective: string;
  preset: PresetName;
  setupCommands: string[];
  goal: PuzzleGoal;
};

export type SharePayload = SnapshotSharePayload | PuzzleSharePayload;

export type DecodeShareResult =
  | { ok: true; payload: SharePayload }
  | { ok: false; error: string };

export type BuildShareUrlResult =
  | { ok: true; url: string; length: number }
  | { ok: false; error: string };

const VALID_PRESETS = new Set<PresetName>([
  'clean',
  'diverged-remote',
  'bisect-mystery',
  'stacked-prs',
  'conflict-arena',
  'release-train',
]);

const BASE64_URL_PATTERN = /^[A-Za-z0-9\-_]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidPreset(value: unknown): value is PresetName {
  return typeof value === 'string' && VALID_PRESETS.has(value as PresetName);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(encoded: string): Uint8Array | null {
  if (encoded.length === 0 || !BASE64_URL_PATTERN.test(encoded)) {
    return null;
  }
  const remainder = encoded.length % 4;
  if (remainder === 1) {
    return null;
  }
  const padding = remainder === 0 ? '' : '='.repeat(4 - remainder);
  const standardBase64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + padding;

  try {
    const binary = atob(standardBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function validateGoal(value: unknown): { ok: true; goal: PuzzleGoal } | { ok: false; error: string } {
  if (!isPlainObject(value) || typeof value.type !== 'string') {
    return { ok: false, error: 'Puzzle goal must be an object with a valid type.' };
  }

  switch (value.type) {
    case 'branch-exists': {
      if (typeof value.branch !== 'string' || value.branch.trim().length === 0) {
        return { ok: false, error: 'Goal "branch-exists" requires a non-empty branch name.' };
      }
      return { ok: true, goal: { type: 'branch-exists', branch: value.branch.trim() } };
    }
    case 'head-branch': {
      if (typeof value.branch !== 'string' || value.branch.trim().length === 0) {
        return { ok: false, error: 'Goal "head-branch" requires a non-empty branch name.' };
      }
      return { ok: true, goal: { type: 'head-branch', branch: value.branch.trim() } };
    }
    case 'tag-exists': {
      if (typeof value.tag !== 'string' || value.tag.trim().length === 0) {
        return { ok: false, error: 'Goal "tag-exists" requires a non-empty tag name.' };
      }
      return { ok: true, goal: { type: 'tag-exists', tag: value.tag.trim() } };
    }
    case 'commit-count-min': {
      if (typeof value.min !== 'number' || !Number.isInteger(value.min) || value.min < 1) {
        return { ok: false, error: 'Goal "commit-count-min" requires an integer of at least 1.' };
      }
      return { ok: true, goal: { type: 'commit-count-min', min: value.min } };
    }
    case 'clean-working-tree':
      return { ok: true, goal: { type: 'clean-working-tree' } };
    default:
      return { ok: false, error: `Unsupported puzzle goal type: "${value.type}".` };
  }
}

function validatePayload(value: unknown): DecodeShareResult {
  if (!isPlainObject(value)) {
    return { ok: false, error: 'Snapshot payload must be a JSON object.' };
  }

  if (value.v !== 1) {
    return { ok: false, error: `Unsupported snapshot version: ${String(value.v)}. Expected version 1.` };
  }

  if (!isValidPreset(value.preset)) {
    return { ok: false, error: `Unknown repository preset: "${String(value.preset)}".` };
  }

  if (value.mode === 'snapshot') {
    if (!isStringArray(value.commands)) {
      return { ok: false, error: 'Snapshot "commands" must be an array of strings.' };
    }
    return {
      ok: true,
      payload: {
        v: 1,
        mode: 'snapshot',
        preset: value.preset,
        commands: [...value.commands],
      },
    };
  }

  if (value.mode === 'puzzle') {
    if (typeof value.title !== 'string' || value.title.trim().length === 0) {
      return { ok: false, error: 'Puzzle "title" must be a non-empty string.' };
    }
    if (typeof value.objective !== 'string' || value.objective.trim().length === 0) {
      return { ok: false, error: 'Puzzle "objective" must be a non-empty string.' };
    }
    if (!isStringArray(value.setupCommands)) {
      return { ok: false, error: 'Puzzle "setupCommands" must be an array of strings.' };
    }
    const goalCheck = validateGoal(value.goal);
    if (!goalCheck.ok) {
      return goalCheck;
    }
    return {
      ok: true,
      payload: {
        v: 1,
        mode: 'puzzle',
        title: value.title.trim(),
        objective: value.objective.trim(),
        preset: value.preset,
        setupCommands: [...value.setupCommands],
        goal: goalCheck.goal,
      },
    };
  }

  return { ok: false, error: 'Invalid share mode. Expected "snapshot" or "puzzle".' };
}

export function encodeSharePayload(payload: SharePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeSharePayload(encoded: string): DecodeShareResult {
  if (typeof encoded !== 'string' || encoded.length === 0) {
    return { ok: false, error: 'Snapshot link data is empty.' };
  }

  if (encoded.length > MAX_SNAPSHOT_URL_CHARS) {
    return {
      ok: false,
      error: `Encoded snapshot exceeds maximum allowed length (${MAX_SNAPSHOT_URL_CHARS} characters).`,
    };
  }

  const bytes = base64UrlToBytes(encoded);
  if (!bytes) {
    return { ok: false, error: 'Snapshot link is not valid base64url data.' };
  }

  let json: string;
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, error: 'Snapshot link contains invalid UTF-8 bytes.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Snapshot link contains malformed JSON.' };
  }

  return validatePayload(parsed);
}

export function buildShareUrl(baseUrl: string, payload: SharePayload): BuildShareUrlResult {
  const validation = validatePayload(payload);
  if (!validation.ok) {
    return validation;
  }

  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return { ok: false, error: 'Invalid base URL for snapshot link.' };
  }

  const encoded = encodeSharePayload(validation.payload);
  url.pathname = '/playground';
  url.search = '';
  url.hash = '';
  url.searchParams.set('snapshot', encoded);

  const fullUrl = url.toString();
  if (fullUrl.length > MAX_SNAPSHOT_URL_CHARS) {
    return {
      ok: false,
      error: `Share URL is ${fullUrl.length} characters, exceeding the ${MAX_SNAPSHOT_URL_CHARS}-character limit.`,
    };
  }

  return { ok: true, url: fullUrl, length: fullUrl.length };
}

export function parseShareParam(search: string): DecodeShareResult | null {
  const params = new URLSearchParams(search);
  const raw = params.get('snapshot');
  if (raw === null) {
    return null;
  }
  return decodeSharePayload(raw);
}

export function reconstructRepoFromPayload(payload: SharePayload): {
  state: GitRepoState;
  warnings: string[];
} {
  let state = createInitialRepo(payload.preset);
  const commands = payload.mode === 'snapshot' ? payload.commands : payload.setupCommands;
  const warnings: string[] = [];

  for (const rawCommand of commands) {
    const command = rawCommand.trim();
    if (!command) continue;

    const result = executeGitCommand(state, command);
    state = result.state;
    if (result.error) {
      warnings.push(`Command "${command}" failed: ${result.error}`);
    }
  }

  return { state, warnings };
}

export function evaluatePuzzleGoal(state: GitRepoState, goal: PuzzleGoal): boolean {
  switch (goal.type) {
    case 'branch-exists':
      return Boolean(state.branches[goal.branch]);
    case 'head-branch':
      return state.head.type === 'branch' && state.head.ref === goal.branch;
    case 'tag-exists':
      return Boolean(state.tags[goal.tag]);
    case 'commit-count-min':
      return state.commitOrder.length >= goal.min;
    case 'clean-working-tree':
      return (
        Object.keys(state.stagingArea).length === 0 &&
        Object.keys(state.conflicts).length === 0 &&
        Object.values(state.workingTree).every((file) => file.status === 'clean')
      );
  }
}

export function describePuzzleGoal(goal: PuzzleGoal): string {
  switch (goal.type) {
    case 'branch-exists':
      return `Create branch "${goal.branch}"`;
    case 'head-branch':
      return `Have HEAD on branch "${goal.branch}"`;
    case 'tag-exists':
      return `Create tag "${goal.tag}"`;
    case 'commit-count-min':
      return `Reach at least ${goal.min} ${goal.min === 1 ? 'commit' : 'commits'}`;
    case 'clean-working-tree':
      return 'Leave the working tree and staging area clean';
  }
}
