/** Deterministic starting repositories for the labs. No randomness, no wall-clock time. */
import { createCommit, finalize, hash7 } from './core';
import type { GitRepoState, PresetName } from './types';

function emptyRepo(): GitRepoState {
  return {
    commits: {},
    commitOrder: [],
    remoteOnlyCommitIds: [],
    branches: {},
    remoteBranches: {},
    tags: {},
    head: { type: 'branch', ref: 'main' },
    workingTree: {},
    stagingArea: {},
    conflicts: {},
    stash: [],
    reflog: [],
    bisect: { active: false, goodCommitIds: [], candidates: [] },
    worktrees: [],
    commandHistory: [],
  };
}

/** Adds a commit on top of `parent` whose tree is the parent's tree overlaid with `changes`. */
function addCommit(
  state: GitRepoState,
  parent: string | null,
  message: string,
  author: string,
  changes: Record<string, string>,
  isBuggy = false,
): string {
  const parentFiles = parent ? (state.commits[parent]?.files ?? {}) : {};
  return createCommit(state, {
    parentIds: parent ? [parent] : [],
    message,
    author,
    files: { ...parentFiles, ...changes },
    isBuggy,
  }).id;
}

/** Seals the repo: HEAD on `branch`, clean working tree, one reflog line, main worktree. */
function seal(state: GitRepoState, branch: string): GitRepoState {
  const tip = state.branches[branch] as string;
  state.head = { type: 'branch', ref: branch };
  state.workingTree = Object.fromEntries(
    Object.entries(state.commits[tip]?.files ?? {}).map(([path, content]) => [path, { content, status: 'clean' as const }]),
  );
  state.reflog = [{ index: 0, commitId: tip, action: 'clone', message: 'from origin' }];
  state.worktrees = [{ path: '.', branch, headCommitId: tip, isMain: true }];
  finalize(state);
  return state;
}

const README_V1 = '# GitAtlas Demo\n';
const README_V2 = '# GitAtlas Demo\n\nRun `pnpm dev` to start the app.\n';

function starter(state: GitRepoState): { c1: string; c2: string; c3: string } {
  const c1 = addCommit(state, null, 'Initial commit', 'Ada', { 'README.md': README_V1 });
  const c2 = addCommit(state, c1, 'Add app entry point', 'Linus', { 'src/app.ts': "export const app = () => 'hello';\n" });
  const c3 = addCommit(state, c2, 'Document usage', 'Grace', { 'README.md': README_V2 });
  return { c1, c2, c3 };
}

function clean(): GitRepoState {
  const state = emptyRepo();
  const { c3 } = starter(state);
  state.branches.main = c3;
  state.remoteBranches['origin/main'] = c3;
  return seal(state, 'main');
}

function divergedRemote(): GitRepoState {
  const state = emptyRepo();
  const { c3 } = starter(state);
  const l1 = addCommit(state, c3, 'Add search filter', 'You', { 'src/search.ts': 'export const search = (q: string) => q.trim();\n' });
  const l2 = addCommit(state, l1, 'Add search tests', 'You', { 'src/search.test.ts': "// search('  x ') === 'x'\n" });
  const r1 = addCommit(state, c3, 'Fix login redirect', 'Linus', { 'src/login.ts': "export const redirect = () => '/home';\n" });
  const r2 = addCommit(state, r1, 'Bump dependencies', 'Grace', { 'package.json': '{ "name": "demo", "version": "1.0.1" }\n' });
  state.branches.main = l2;
  state.remoteBranches['origin/main'] = c3;
  state.remoteOnlyCommitIds = [r1, r2];
  return seal(state, 'main');
}

const PRICING_OK = 'export const price = (unit: number, qty: number) => unit * qty;\n';
const PRICING_BUG = 'export const price = (unit: number, qty: number) => unit + qty; // BUG: adds instead of multiplying\n';

function bisectMystery(): GitRepoState {
  const state = emptyRepo();
  const steps: Array<[string, string, Record<string, string>, boolean?]> = [
    ['Initial commit', 'Ada', { 'README.md': '# Shop\n' }],
    ['Add pricing module', 'Linus', { 'src/pricing.ts': PRICING_OK }],
    ['Add cart totals', 'Grace', { 'src/cart.ts': 'export const cart: number[] = [];\n' }],
    ['Add discount codes', 'Ada', { 'src/discounts.ts': 'export const discount = 0.1;\n' }],
    ['Add tax calculation', 'Linus', { 'src/tax.ts': 'export const tax = 0.08;\n' }],
    ['Refactor currency formatting', 'Grace', { 'src/format.ts': 'export const fmt = (n: number) => `$${n.toFixed(2)}`;\n' }],
    ['Optimize price rounding', 'Ada', { 'src/pricing.ts': PRICING_BUG }, true],
    ['Add shipping estimator', 'Linus', { 'src/shipping.ts': 'export const shipping = 5;\n' }],
    ['Add order summary', 'Grace', { 'src/summary.ts': 'export const summary = () => "order";\n' }],
    ['Improve cart UI copy', 'Ada', { 'src/cart.ts': 'export const cart: number[] = []; // your cart\n' }],
    ['Add receipt export', 'Linus', { 'src/receipt.ts': 'export const receipt = () => "receipt";\n' }],
    ['Update changelog', 'Grace', { 'CHANGELOG.md': '# Changelog\n\n- Receipts\n' }],
  ];
  let parent: string | null = null;
  const ids: string[] = [];
  for (const [message, author, changes, buggy] of steps) {
    parent = addCommit(state, parent, message, author, changes, buggy === true);
    ids.push(parent);
  }
  state.branches.main = parent as string;
  state.remoteBranches['origin/main'] = parent as string;
  state.tags['v1.0'] = { commitId: ids[2] as string, message: 'Release 1.0' };
  return seal(state, 'main');
}

function stackedPrs(): GitRepoState {
  const state = emptyRepo();
  const m1 = addCommit(state, null, 'Initial commit', 'Ada', { 'README.md': '# Stacked PRs\n' });
  const m2 = addCommit(state, m1, 'Add project skeleton', 'Ada', { 'package.json': '{ "name": "stacked" }\n' });
  const schema = 'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);\n';
  const s1 = addCommit(state, m2, 'Add user schema', 'Linus', { 'db/schema.sql': schema });
  const s2 = addCommit(state, s1, 'Add users API', 'Linus', { 'src/api/users.ts': 'export const listUsers = () => [];\n' });
  const s3 = addCommit(state, s2, 'Add users page', 'Linus', { 'src/ui/UsersPage.tsx': 'export const UsersPage = () => null;\n' });
  const m3 = addCommit(state, m2, 'Squash-merge: Add user schema (#101)', 'Grace', { 'db/schema.sql': schema });
  state.branches.main = m3;
  state.branches['stack/1-schema'] = s1;
  state.branches['stack/2-api'] = s2;
  state.branches['stack/3-ui'] = s3;
  state.remoteBranches['origin/main'] = m3;
  state.remoteBranches['origin/stack/1-schema'] = s1;
  state.remoteBranches['origin/stack/2-api'] = s2;
  state.remoteBranches['origin/stack/3-ui'] = s3;
  return seal(state, 'stack/3-ui');
}

function conflictArena(): GitRepoState {
  const state = emptyRepo();
  const b1 = addCommit(state, null, 'Initial commit', 'Ada', { 'README.md': '# Checkout\n' });
  const b2 = addCommit(state, b1, 'Add checkout module', 'Ada', {
    'src/checkout.ts': 'export function total(items: number[]): number {\n  return items.reduce((sum, price) => sum + price, 0);\n}\n',
  });
  const m3 = addCommit(state, b2, 'Apply sales tax at checkout', 'Grace', {
    'src/checkout.ts':
      'export function total(items: number[]): number {\n  const subtotal = items.reduce((sum, price) => sum + price, 0);\n  return subtotal * 1.08; // sales tax\n}\n',
  });
  const f1 = addCommit(state, b2, 'Apply discount code at checkout', 'Linus', {
    'src/checkout.ts':
      'export function total(items: number[], discount = 0): number {\n  const subtotal = items.reduce((sum, price) => sum + price, 0);\n  return subtotal - discount;\n}\n',
  });
  const f2 = addCommit(state, f1, 'Add checkout tests', 'Linus', { 'src/checkout.test.ts': '// total([10, 20], 5) === 25\n' });
  state.branches.main = m3;
  state.branches['feature/checkout'] = f2;
  state.remoteBranches['origin/main'] = m3;
  state.remoteBranches['origin/feature/checkout'] = f2;
  return seal(state, 'main');
}

function releaseTrain(): GitRepoState {
  const state = emptyRepo();
  const r1 = addCommit(state, null, 'Initial commit', 'Ada', { 'README.md': '# Billing\n' });
  const r2 = addCommit(state, r1, 'Add billing module', 'Ada', { 'src/billing.ts': 'export const bill = (n: number) => n;\n' });
  const r3 = addCommit(state, r2, 'Add invoices', 'Linus', {
    'src/invoice.ts': 'export const invoiceTotal = (lines: number[]) => Math.floor(lines.reduce((a, b) => a + b, 0)); // rounds down\n',
  });
  const rel1 = addCommit(state, r3, 'Prepare release 1.2', 'Grace', { 'CHANGELOG.md': '# Changelog\n\n## 1.2.0\n- Invoices\n' });
  const m4 = addCommit(state, r3, 'Add usage analytics', 'Linus', { 'src/analytics.ts': 'export const track = (event: string) => event;\n' });
  const m5 = addCommit(state, m4, 'Fix invoice rounding bug', 'Grace', {
    'src/invoice.ts': 'export const invoiceTotal = (lines: number[]) => Math.round(lines.reduce((a, b) => a + b, 0)); // rounds correctly\n',
  });
  const m6 = addCommit(state, m5, 'Add dashboards', 'Ada', { 'src/dashboard.ts': 'export const dashboard = () => "dash";\n' });
  state.branches.main = m6;
  state.branches['release/v1.2'] = rel1;
  state.remoteBranches['origin/main'] = m6;
  state.remoteBranches['origin/release/v1.2'] = rel1;
  state.tags['v1.2.0'] = { commitId: rel1, message: 'Release 1.2.0' };
  return seal(state, 'main');
}

export function createInitialRepo(preset: PresetName = 'clean'): GitRepoState {
  switch (preset) {
    case 'diverged-remote':
      return divergedRemote();
    case 'bisect-mystery':
      return bisectMystery();
    case 'stacked-prs':
      return stackedPrs();
    case 'conflict-arena':
      return conflictArena();
    case 'release-train':
      return releaseTrain();
    default:
      return clean();
  }
}

export { hash7 };
