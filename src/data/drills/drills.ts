import { createInitialRepo, executeGitCommand, getHeadCommitId } from '../../engine';
import type { GitRepoState } from '../../engine';
import type { IncidentDrill } from './types';

function collectAncestors(state: GitRepoState, tipId: string | undefined): Set<string> {
  const seen = new Set<string>();
  if (!tipId) return seen;
  const stack: string[] = [tipId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    const node = state.commits[id];
    if (!node) continue;
    seen.add(id);
    for (const parentId of node.parentIds) stack.push(parentId);
  }
  return seen;
}

export const INCIDENT_DRILLS: IncidentDrill[] = [
  {
    id: 'p0-bad-deploy-revert',
    slug: 'p0-bad-deploy-revert',
    title: 'Bad Deploy on main — Safe Revert',
    severity: 'P0',
    slaSeconds: 120,
    service: 'api-gateway',
    pagerAlert: 'ALERT [P0]: api-gateway 5xx rate spiked to 38% after deploy to origin/main.',
    briefing:
      'A broken refactor (`feat: refactor app bootstrap`) was already pushed to `origin/main` and is returning 500 errors in production. Restore `src/app.ts` by creating a forward revert commit on `main` and pushing cleanly — never force-push shared history.',
    preset: 'clean',
    setupCommands: [
      'edit src/app.ts "export const app = () => { throw new Error(\'500 Outage\'); };"',
      'git add src/app.ts',
      'git commit -m "feat: refactor app bootstrap"',
      'git push origin main',
    ],
    suggestedCommands: [
      'git status',
      'git log --oneline -n 3',
      'git revert HEAD',
      'git push origin main',
    ],
    solutionCommands: ['git revert HEAD', 'git push origin main'],
    hints: [
      'Check `git log --oneline -n 3` — the faulty commit is already on `origin/main`, so rewriting history with `git reset --hard` would break teammates and CI.',
      'Run `git revert HEAD` to create a new commit that cleanly undoes the breaking change while preserving audit history.',
      'Finish mitigation by running `git push origin main` so production deploys the revert commit.',
    ],
    runbookSteps: [
      'Confirm the bad commit is live on `origin/main` with `git log --oneline -n 3`.',
      'Create a safe inverse commit using `git revert HEAD` (keep the original commit in history).',
      'Publish the mitigation immediately via `git push origin main` — avoid `git push --force`.',
    ],
    bigTechLesson:
      'High-reliability teams treat `main` as append-only. Reverting forward leaves an auditable record for the postmortem, never orphans teammates’ branches, and allows CI/CD rollback jobs to run deterministically.',
    checkResolved: (state: GitRepoState): boolean => {
      const mainTip = state.branches.main;
      const originTip = state.remoteBranches['origin/main'];
      if (!mainTip || !originTip || mainTip !== originTip) return false;
      const tipCommit = state.commits[originTip];
      const appFile = tipCommit?.files['src/app.ts'];
      if (!appFile || appFile.includes('500 Outage') || !appFile.includes('hello')) return false;
      const history = collectAncestors(state, originTip);
      let sawBadCommit = false;
      let sawRevertCommit = false;
      for (const id of history) {
        const msg = state.commits[id]?.message ?? '';
        if (msg.includes('feat: refactor app bootstrap')) sawBadCommit = true;
        if (msg.startsWith('Revert ')) sawRevertCommit = true;
      }
      return sawBadCommit && sawRevertCommit;
    },
    debriefSummary:
      'You mitigated the outage on `origin/main` with a forward `git revert HEAD` and a fast-forward push, preserving full incident auditability with zero force-push risk.',
  },
  {
    id: 'p0-leaked-api-key',
    slug: 'p0-leaked-api-key',
    title: 'Leaked Secret in Local Commit',
    severity: 'P0',
    slaSeconds: 150,
    service: 'payments-worker',
    pagerAlert: 'ALERT [P0]: Pre-push secret scanner blocked feat/payments — .env live key detected in HEAD.',
    briefing:
      'You accidentally ran `git add .` and committed `.env` alongside `src/payments.ts` on `feat/payments`. Fortunately it has NOT been pushed yet. Rewrite that unpushed commit so `.env` is absent from HEAD and staging while keeping `src/payments.ts` committed.',
    preset: 'clean',
    setupCommands: [
      'git switch -c feat/payments',
      'edit src/payments.ts "export const charge = (n: number) => n;"',
      'edit .env "STRIPE_LIVE_KEY=sk_live_demo_9f8a"',
      'git add .',
      'git commit -m "feat: add payments client"',
    ],
    suggestedCommands: [
      'git status',
      'git reset --soft HEAD~1',
      'git restore --staged .env',
      'git commit -m "feat: add payments client"',
    ],
    solutionCommands: [
      'git reset --soft HEAD~1',
      'git restore --staged .env',
      'git commit -m "feat: add payments client"',
    ],
    hints: [
      'Because `feat/payments` has not been pushed yet, `git reset --soft HEAD~1` safely undoes the commit while keeping your files staged.',
      'Remove the secret from the index without deleting your local file by running `git restore --staged .env`.',
      'Re-commit only the clean code with `git commit -m "feat: add payments client"`.',
    ],
    runbookSteps: [
      'Move HEAD back one commit while preserving staged files using `git reset --soft HEAD~1`.',
      'Unstage the sensitive file via `git restore --staged .env` so it stays untracked locally.',
      'Re-create the clean commit with `git commit -m "feat: add payments client"` and confirm `.env` is absent.',
    ],
    bigTechLesson:
      'Unpushed local history is yours to clean up, but any secret that reaches a remote must be treated as compromised and rotated immediately — deleting it from a later commit never removes it from Git objects or clone mirrors.',
    checkResolved: (state: GitRepoState): boolean => {
      const headId = getHeadCommitId(state);
      const headCommit = headId ? state.commits[headId] : undefined;
      if (!headCommit) return false;
      if ('.env' in state.stagingArea) return false;
      if (!('src/payments.ts' in headCommit.files)) return false;
      if ('.env' in headCommit.files) return false;
      const history = collectAncestors(state, headId ?? undefined);
      for (const id of history) {
        if ('.env' in (state.commits[id]?.files ?? {})) return false;
      }
      return true;
    },
    debriefSummary:
      'You cleanly removed `.env` from the unpushed commit snapshot and index while preserving `src/payments.ts` on `feat/payments`. In production, still rotate any secret that touched disk or CI logs.',
  },
  {
    id: 'p1-bisect-checkout-regression',
    slug: 'p1-bisect-checkout-regression',
    title: 'Checkout Pricing Regression — Bisect Hunt',
    severity: 'P1',
    slaSeconds: 180,
    service: 'checkout-pricing',
    pagerAlert: 'ALERT [P1]: Checkout totals off by order of magnitude since release v1.0.',
    briefing:
      'Customers report `src/pricing.ts` is adding instead of multiplying (`unit + qty`). The bug was introduced somewhere between known-good tag `v1.0` and `HEAD`. Run `git bisect` to pinpoint the exact culprit commit in logarithmic steps.',
    preset: 'bisect-mystery',
    setupCommands: [],
    suggestedCommands: [
      'git bisect start',
      'git bisect bad',
      'git bisect good v1.0',
      'git diff HEAD~1',
      'git bisect good',
    ],
    solutionCommands: [
      'git bisect start',
      'git bisect bad',
      'git bisect good v1.0',
      'git bisect bad',
      'git bisect good',
      'git bisect good',
    ],
    hints: [
      'Start binary search with `git bisect start`, then mark boundaries: `git bisect bad` and `git bisect good v1.0`.',
      'On each checked-out commit, click the commit node in the DAG or inspect `git diff HEAD~1` — mark `git bisect bad` if `Optimize price rounding` or `unit + qty` is present, otherwise `git bisect good`.',
      'From the midpoint `Optimize price rounding` (bad), the next steps are `git bisect good` on tax calculation and `git bisect good` on currency formatting.',
    ],
    runbookSteps: [
      'Initialize the search window with `git bisect start`, `git bisect bad`, and `git bisect good v1.0`.',
      'Test each midpoint commit and label it `git bisect bad` or `git bisect good` to halve the suspect range.',
      'Capture the reported first bad commit (`is the first bad commit`) for the revert PR, then run `git bisect reset` afterwards.',
    ],
    bigTechLesson:
      'Large monorepos run automated `git bisect` bots across thousands of daily commits. Binary search finds a regression in O(log n) steps — 4 checks narrows down 16 commits, and 10 checks narrows down 1,000.',
    checkResolved: (state: GitRepoState): boolean => {
      const culpritId = state.bisect.culpritCommitId;
      return Boolean(culpritId && state.commits[culpritId]?.isBuggy === true);
    },
    debriefSummary:
      'Binary search isolated the exact offending commit (`Optimize price rounding`) in just a few probes without guessing through every PR since `v1.0`.',
  },
  {
    id: 'p0-release-train-hotfix',
    slug: 'p0-release-train-hotfix',
    title: 'Release Train Hotfix — Fix Forward',
    severity: 'P0',
    slaSeconds: 180,
    service: 'billing-invoicing',
    pagerAlert: 'ALERT [P0]: Release v1.2.0 truncates invoice cents using Math.floor in production.',
    briefing:
      'Production is pinned to `release/v1.2` (`v1.2.0`). Per Google’s fix-forward rule, the fix commit (`Fix invoice rounding bug` at `main~1`) was already landed on `main` FIRST. Switch to `release/v1.2`, `cherry-pick` only that fix without merging unreleased features from `main`, and tag `v1.2.1`.',
    preset: 'release-train',
    setupCommands: [],
    suggestedCommands: [
      'git log --oneline main',
      'git switch release/v1.2',
      'git cherry-pick main~1',
      'git tag v1.2.1',
    ],
    solutionCommands: [
      'git switch release/v1.2',
      'git cherry-pick main~1',
      'git tag v1.2.1',
    ],
    hints: [
      'Inspect `git log --oneline main` — `main~1` is `Fix invoice rounding bug`, while `main` already contains unreleased dashboards and analytics.',
      'Switch to the release branch with `git switch release/v1.2` and apply ONLY the fix using `git cherry-pick main~1`.',
      'Cut the patch release marker by running `git tag v1.2.1` on the updated `release/v1.2` tip.',
    ],
    runbookSteps: [
      'Verify the hotfix already landed on `main` first (`git log --oneline main`) so the next train keeps it.',
      'Switch to `release/v1.2` and run `git cherry-pick main~1` to backport only the invoice fix.',
      'Tag the patched release tip with `git tag v1.2.1` without merging unreleased `main` commits.',
    ],
    bigTechLesson:
      'Fix-forward eliminates forgotten hotfixes: patching `main` first and cherry-picking onto `release/v1.2` guarantees v1.3 never regresses the same bug, while keeping unreleased analytics and dashboards out of an emergency patch.',
    checkResolved: (state: GitRepoState): boolean => {
      const mainTip = state.branches.main;
      const releaseTip = state.branches['release/v1.2'];
      const tag = state.tags['v1.2.1'];
      if (!mainTip || !releaseTip || !tag) return false;
      if (tag.commitId !== releaseTip) return false;

      const mainInvoice = state.commits[mainTip]?.files['src/invoice.ts'] ?? '';
      const releaseFiles = state.commits[releaseTip]?.files ?? {};
      const releaseInvoice = releaseFiles['src/invoice.ts'] ?? '';

      if (!mainInvoice.includes('Math.round') || mainInvoice.includes('Math.floor')) return false;
      if (!releaseInvoice.includes('Math.round') || releaseInvoice.includes('Math.floor')) return false;
      if ('src/analytics.ts' in releaseFiles || 'src/dashboard.ts' in releaseFiles) return false;
      return true;
    },
    debriefSummary:
      'You followed the fix-forward release train workflow: the rounding fix stays on `main`, only that single commit landed on `release/v1.2`, and `v1.2.1` tags the clean patch release.',
  },
];

export function getIncidentDrillById(id: string): IncidentDrill | undefined {
  return INCIDENT_DRILLS.find((drill) => drill.id === id);
}

export function buildDrillInitialState(drill: IncidentDrill): GitRepoState {
  let state = createInitialRepo(drill.preset);
  for (const cmd of drill.setupCommands) {
    const result = executeGitCommand(state, cmd);
    if (result.error) {
      throw new Error(`Setup command failed for drill "${drill.id}": ${cmd}\n${result.error}`);
    }
    state = result.state;
  }
  state.commandHistory = [];
  return state;
}
