import { branchTipFiles, isAncestor } from './helpers';
import type { Lesson } from './types';

export const TRACK4_BIG_TECH: Lesson[] = [
  {
    id: 'lesson-13',
    number: 13,
    slug: '13-trunk-based-dev',
    title: 'Trunk-Based Development & Feature Flags',
    track: 'big-tech',
    trackLabel: 'Big Tech & Google-Scale',
    difficulty: 'Staff / Big Tech',
    estimatedMinutes: 7,
    summary:
      'Ship incomplete work safely to `main` behind a dark-launch feature flag on a tiny short-lived branch, merge it, delete the branch, and push.',
    mentalModel:
      'Long-lived feature branches rot quickly and cause brutal merge conflicts. Trunk-Based Development flips the model: everyone integrates tiny atomic changes into `main` daily. Unfinished features stay safely dark behind a boolean feature flag (`newCheckout: false`) so `main` is always releasable.',
    bigTechNote:
      'This is how Google, Meta, and Netflix deploy continuously from a single trunk. Branch lifetime is measured in hours — not sprints — and risk is decoupled from deployment via runtime flags.',
    preset: 'clean',
    objective:
      'Create a short-lived branch `tbd/checkout-flag`, commit `src/flags.ts` with `newCheckout: false`, merge it into `main` with `--no-ff`, delete the branch, and push to `origin`.',
    suggestedCommands: [
      'git switch -c tbd/checkout-flag',
      'edit src/flags.ts "export const flags = { newCheckout: false };"',
      'git add src/flags.ts',
      'git commit -m "feat(flags): gate new checkout behind dark launch flag"',
      'git switch main',
      'git merge --no-ff tbd/checkout-flag -m "Land dark-launched checkout flag"',
      'git branch -d tbd/checkout-flag',
      'git push',
    ],
    solutionCommands: [
      'git switch -c tbd/checkout-flag',
      'edit src/flags.ts "export const flags = { newCheckout: false };"',
      'git add src/flags.ts',
      'git commit -m "feat(flags): gate new checkout behind dark launch flag"',
      'git switch main',
      'git merge --no-ff tbd/checkout-flag -m "Land dark-launched checkout flag"',
      'git branch -d tbd/checkout-flag',
      'git push',
    ],
    hints: [
      'Branch off `main` with `git switch -c tbd/checkout-flag` and add `src/flags.ts` with `newCheckout: false`.',
      'Switch back to `main` and merge using `git merge --no-ff tbd/checkout-flag -m "Land dark-launched checkout flag"`.',
      'Keep the branch list spotless with `git branch -d tbd/checkout-flag`, then run `git push`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      return (
        state.head.type === 'branch' &&
        state.head.ref === 'main' &&
        (files['src/flags.ts'] ?? '').includes('newCheckout: false') &&
        state.branches['tbd/checkout-flag'] === undefined &&
        Boolean(mainTip) &&
        state.remoteBranches['origin/main'] === mainTip
      );
    },
    successMessage:
      'Trunk-based mastery! Your dark-launched flag landed safely on `main`, the short-lived branch is gone, and `origin/main` stays always-deployable.',
  },
  {
    id: 'lesson-14',
    number: 14,
    slug: '14-stacked-diffs-cls',
    title: 'Stacked Diffs / Chained CLs Cascade',
    track: 'big-tech',
    trackLabel: 'Big Tech & Google-Scale',
    difficulty: 'Staff / Big Tech',
    estimatedMinutes: 11,
    summary:
      'Address code-review feedback in layer 1 of a 3-PR stack (`stack/1-schema`), then cascade `rebase --onto` up through `stack/2-api` and `stack/3-ui` like Google Critique or Graphite.',
    mentalModel:
      'Instead of sending a single 1,500-line PR, senior engineers split a feature into a stack of small, dependent reviews: schema -> API -> UI. When a reviewer asks for a column change in layer 1, you commit the update on `stack/1-schema` and cascade-rebase every branch above it so the whole stack inherits the new schema cleanly.',
    bigTechNote:
      'Google’s Critique, Meta’s Phabricator/Sapling, and tools like Graphite automate this exact cascade. Knowing the underlying `git rebase --onto` mechanics lets you unstick any broken stack in seconds.',
    preset: 'stacked-prs',
    objective:
      'Update `db/schema.sql` on `stack/1-schema` to add `created_at`, commit it, then cascade `stack/2-api` and `stack/3-ui` on top so all three branches carry the updated schema.',
    suggestedCommands: [
      'git switch stack/1-schema',
      'edit db/schema.sql "CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, created_at TEXT NOT NULL);"',
      'git add db/schema.sql',
      'git commit -m "feat(schema): add created_at column per review"',
      'git rebase --onto stack/1-schema stack/1-schema~1 stack/2-api',
      'git rebase --onto stack/2-api stack/3-ui~1 stack/3-ui',
    ],
    solutionCommands: [
      'git switch stack/1-schema',
      'edit db/schema.sql "CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, created_at TEXT NOT NULL);"',
      'git add db/schema.sql',
      'git commit -m "feat(schema): add created_at column per review"',
      'git rebase --onto stack/1-schema stack/1-schema~1 stack/2-api',
      'git rebase --onto stack/2-api stack/3-ui~1 stack/3-ui',
    ],
    hints: [
      'Switch to `stack/1-schema`, edit `db/schema.sql` to add `created_at TEXT NOT NULL`, stage, and commit.',
      'Re-parent layer 2 using `git rebase --onto stack/1-schema stack/1-schema~1 stack/2-api`.',
      'Cascade layer 3 using `git rebase --onto stack/2-api stack/3-ui~1 stack/3-ui` (note `stack/3-ui~1` marks the old API commit).',
    ],
    checkGoal: (state) => {
      const s1 = state.branches['stack/1-schema'];
      const s2 = state.branches['stack/2-api'];
      const s3 = state.branches['stack/3-ui'];
      const s1Schema = branchTipFiles(state, 'stack/1-schema')['db/schema.sql'] ?? '';
      const s3Schema = branchTipFiles(state, 'stack/3-ui')['db/schema.sql'] ?? '';
      return (
        s1Schema.includes('created_at') &&
        s3Schema.includes('created_at') &&
        isAncestor(state, s1, s2) &&
        isAncestor(state, s2, s3)
      );
    },
    successMessage:
      'Stack cascaded cleanly! Layer 1, layer 2, and layer 3 form one unbroken chain, and `created_at` flows all the way up to `stack/3-ui`.',
  },
  {
    id: 'lesson-15',
    number: 15,
    slug: '15-merge-queue-semantic-conflict',
    title: 'Merge Queue & Semantic Conflicts',
    track: 'big-tech',
    trackLabel: 'Big Tech & Google-Scale',
    difficulty: 'Staff / Big Tech',
    estimatedMinutes: 10,
    summary:
      'Two branches pass CI on stale `main` with zero Git text conflicts — yet break together at compile time. Replay how a Merge Queue tests them sequentially onto latest `main`.',
    mentalModel:
      'A semantic conflict happens when PR #1 renames `calculateTax()` to `computeTax()` in `src/tax.ts` and PR #2 calls `calculateTax()` from a brand-new `src/summary.ts`. Git sees different files, so text merging succeeds silently — while the build fails! A Merge Queue merges PR #1 first, then rebases PR #2 onto the new `main` and re-runs CI before PR #2 can land.',
    bigTechNote:
      'GitHub Merge Queue, Google Submit Queue, and Uber’s SubmitQueue exist specifically to guarantee `main` never breaks from semantic conflicts between independently green PRs.',
    preset: 'clean',
    setupCommands: [
      'git switch -c feat/rename-tax',
      'edit src/tax.ts "export const computeTax = (n: number) => n * 0.08;"',
      'git add src/tax.ts',
      'git commit -m "refactor: rename calculateTax to computeTax"',
      'git switch main',
      'git switch -c feat/checkout-summary',
      'edit src/summary.ts "import { calculateTax } from \'./tax\';\\nexport const total = (n: number) => n + calculateTax(n);"',
      'git add src/summary.ts',
      'git commit -m "feat: add checkout summary total"',
      'git switch main',
    ],
    objective:
      'Land `feat/rename-tax` into `main` first. Then rebase `feat/checkout-summary` onto updated `main`, fix `src/summary.ts` to call `computeTax`, and merge it into `main`.',
    suggestedCommands: [
      'git merge --no-ff feat/rename-tax -m "Merge queue #1: rename calculateTax"',
      'git switch feat/checkout-summary',
      'git rebase main',
      'edit src/summary.ts "import { computeTax } from \'./tax\';\\nexport const total = (n: number) => n + computeTax(n);"',
      'git add src/summary.ts',
      'git commit -m "fix: update summary to call computeTax"',
      'git switch main',
      'git merge --no-ff feat/checkout-summary -m "Merge queue #2: checkout summary"',
    ],
    solutionCommands: [
      'git merge --no-ff feat/rename-tax -m "Merge queue #1: rename calculateTax"',
      'git switch feat/checkout-summary',
      'git rebase main',
      'edit src/summary.ts "import { computeTax } from \'./tax\';\\nexport const total = (n: number) => n + computeTax(n);"',
      'git add src/summary.ts',
      'git commit -m "fix: update summary to call computeTax"',
      'git switch main',
      'git merge --no-ff feat/checkout-summary -m "Merge queue #2: checkout summary"',
    ],
    hints: [
      'First land PR #1: `git merge --no-ff feat/rename-tax -m "Merge queue #1: rename calculateTax"`.',
      'Switch to `feat/checkout-summary` and run `git rebase main` — now you can see `src/tax.ts` renamed `calculateTax` to `computeTax`.',
      'Update `src/summary.ts` to import and call `computeTax`, commit the fix, switch back to `main`, and merge `feat/checkout-summary`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      const summary = files['src/summary.ts'] ?? '';
      const tax = files['src/tax.ts'] ?? '';
      return (
        tax.includes('computeTax') &&
        summary.includes('computeTax') &&
        !summary.includes('calculateTax') &&
        isAncestor(state, state.branches['feat/rename-tax'], mainTip) &&
        isAncestor(state, state.branches['feat/checkout-summary'], mainTip)
      );
    },
    successMessage:
      'Green `main` preserved! Testing sequentially caught the silent rename break before `feat/checkout-summary` ever hit trunk.',
  },
  {
    id: 'lesson-16',
    number: 16,
    slug: '16-parallel-worktrees',
    title: 'Parallel Worktrees for Zero-Disruption Hotfixes',
    track: 'big-tech',
    trackLabel: 'Big Tech & Google-Scale',
    difficulty: 'Staff / Big Tech',
    estimatedMinutes: 6,
    summary:
      'Spin up a second working directory backed by the same `.git` database with `git worktree add` to handle an urgent hotfix without stashing or losing context.',
    mentalModel:
      'A normal repo gives you one working tree attached to one `HEAD`. `git worktree add -b hotfix/auth ../hotfix-auth main` creates a sibling folder checked out to a different branch while sharing the exact same commit database — no re-cloning, no stashing, and Git prevents you from accidentally checking out the same branch in two places.',
    bigTechNote:
      'Staff engineers running large monorepos keep 2–3 persistent worktrees (e.g., `dev`, `review`, `hotfix`) so compiling a hotfix or running an agent never wipes their active IDE state or build cache.',
    preset: 'clean',
    setupCommands: [
      'git switch -c feat/search',
      'edit src/search.ts "export const search = (q: string) => q.toLowerCase(); // WIP"',
    ],
    objective:
      'Leave your uncommitted `src/search.ts` WIP untouched on `feat/search`, and create a parallel worktree at `../hotfix-auth` on a new branch `hotfix/auth` starting from `main`.',
    suggestedCommands: ['git worktree add -b hotfix/auth ../hotfix-auth main', 'git worktree list'],
    solutionCommands: ['git worktree add -b hotfix/auth ../hotfix-auth main', 'git worktree list'],
    hints: [
      'Avoid `git stash` or switching away from `feat/search` — keep your active directory right where it is.',
      'Run `git worktree add -b hotfix/auth ../hotfix-auth main` to open a parallel checkout on `hotfix/auth`.',
      'Run `git worktree list` (or check the `Worktrees` tab) to verify both working directories are active.',
    ],
    checkGoal: (state) => {
      const linked = state.worktrees.find((wt) => !wt.isMain && wt.branch === 'hotfix/auth');
      const searchWip = state.workingTree['src/search.ts']?.content ?? '';
      return (
        state.worktrees.length >= 2 &&
        Boolean(linked) &&
        state.head.type === 'branch' &&
        state.head.ref === 'feat/search' &&
        searchWip.includes('WIP')
      );
    },
    successMessage:
      'Two parallel worktrees live! Your `feat/search` WIP stayed completely undisturbed while `hotfix/auth` is ready in `../hotfix-auth`.',
  },
  {
    id: 'lesson-17',
    number: 17,
    slug: '17-release-train-fix-forward',
    title: 'Release Train: Google’s Fix-Forward Rule',
    track: 'big-tech',
    trackLabel: 'Big Tech & Google-Scale',
    difficulty: 'Staff / Big Tech',
    estimatedMinutes: 10,
    summary:
      'Fix a P0 production bug on `main` FIRST, then cherry-pick that exact commit onto `release/v1.2`, and stamp an annotated patch tag `v1.2.1`.',
    mentalModel:
      'Never commit a hotfix directly on a release branch only — when the next release train cuts from `main`, the bug silently returns (a regression!). Fix-forward enforces one strict direction: fix on `main` -> verify green -> `cherry-pick` onto `release/v1.2` -> tag `v1.2.1`.',
    bigTechNote:
      'This exact cherry-pick-from-trunk policy is documented in Google’s Software Engineering book and powers weekly release trains for Chrome, Android, and Kubernetes.',
    preset: 'release-train',
    objective:
      'Fix the P0 negative-charge bug in `src/billing.ts` on `main` FIRST, switch to `release/v1.2`, cherry-pick that fix commit from `main`, and create annotated tag `v1.2.1`.',
    suggestedCommands: [
      'edit src/billing.ts "export const bill = (n: number) => Math.max(0, n); // P0: block negative charges"',
      'git add src/billing.ts',
      'git commit -m "fix(billing): reject negative charge amounts (P0)"',
      'git switch release/v1.2',
      'git cherry-pick main',
      'git tag -a v1.2.1 -m "Release v1.2.1 P0 hotfix"',
    ],
    solutionCommands: [
      'edit src/billing.ts "export const bill = (n: number) => Math.max(0, n); // P0: block negative charges"',
      'git add src/billing.ts',
      'git commit -m "fix(billing): reject negative charge amounts (P0)"',
      'git switch release/v1.2',
      'git cherry-pick main',
      'git tag -a v1.2.1 -m "Release v1.2.1 P0 hotfix"',
    ],
    hints: [
      'Stay on `main` first! Edit `src/billing.ts` to clamp negatives with `Math.max(0, n)`, stage, and commit.',
      'Switch to the release branch (`git switch release/v1.2`) and pull only that fix with `git cherry-pick main`.',
      'Stamp the patch release using `git tag -a v1.2.1 -m "Release v1.2.1 P0 hotfix"`.',
    ],
    checkGoal: (state) => {
      const mainBilling = branchTipFiles(state, 'main')['src/billing.ts'] ?? '';
      const releaseFiles = branchTipFiles(state, 'release/v1.2');
      const releaseBilling = releaseFiles['src/billing.ts'] ?? '';
      const tag = state.tags['v1.2.1'];
      return (
        mainBilling.includes('Math.max(0, n)') &&
        releaseBilling.includes('Math.max(0, n)') &&
        releaseFiles['src/analytics.ts'] === undefined &&
        Boolean(tag && tag.commitId === state.branches['release/v1.2'])
      );
    },
    successMessage:
      'Textbook Google fix-forward! Both `main` and `release/v1.2` have the P0 fix, unreleased features stayed out of the patch, and `v1.2.1` is tagged.',
  },
];
