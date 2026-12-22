import {
  branchTipFiles,
  commitsBetween,
  isAncestor,
} from './helpers';
import type { Lesson } from './types';

export const TRACK3_ADVANCED: Lesson[] = [
  {
    id: 'lesson-08',
    number: 8,
    slug: '08-interactive-rebase-squash',
    title: 'Interactive Rebase & Squashing WIP',
    track: 'advanced',
    trackLabel: 'Advanced Git Mastery',
    difficulty: 'Advanced',
    estimatedMinutes: 9,
    summary:
      'Turn three messy `"wip"` commits on a feature branch into one crisp, review-ready commit using `git rebase -i main`.',
    mentalModel:
      'Interactive rebase opens your branch’s recent commit list as an editable recipe. `pick` keeps a commit as-is, `reword` changes its message, `squash` folds it into the previous commit keeping both messages, `fixup` folds it while discarding the noisy message, and `drop` deletes it completely. Rewriting commits replaces them with new hashes — leaving your original history safe in the reflog.',
    bigTechNote:
      'Reviewers spend less time reading code when every commit tells a clear story. Before opening a PR, senior engineers routinely run `git rebase -i main` to collapse `"fix typo"`, `"lint"`, and `"wip"` noise into atomic units.',
    preset: 'clean',
    usesInteractiveRebase: true,
    interactiveRebaseBase: 'main',
    setupCommands: [
      'git switch -c feat/avatar',
      'edit src/avatar.ts "export const avatar = () => \'v1\';"',
      'git add src/avatar.ts',
      'git commit -m "wip: start avatar"',
      'edit src/avatar.ts "export const avatar = () => \'v2\';"',
      'git add src/avatar.ts',
      'git commit -m "wip: fix typo"',
      'edit src/avatar.ts "export const avatar = () => \'v3\';\\nexport const maxMb = 5;"',
      'git add src/avatar.ts',
      'git commit -m "wip: add validation"',
    ],
    objective:
      'Run `git rebase -i main` and use the visual planner to squash/fixup the 3 WIP commits on `feat/avatar` down into 1 clean commit (keeping `maxMb = 5`).',
    suggestedCommands: ['git log --oneline', 'git rebase -i main'],
    solutionCommands: ['git rebase -i main'],
    hints: [
      'Run `git rebase -i main` in the terminal to inspect the commit range and open the Interactive Rebase planner.',
      'Set the first commit to `reword` (or `pick`) and set the second and third commits to `fixup` (or `squash`).',
      'Click `Apply Rebase` — notice `feat/avatar` now has just 1 clean commit directly on top of `main`.',
    ],
    checkGoal: (state) => {
      const featureTip = state.branches['feat/avatar'];
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'feat/avatar');
      return (
        Boolean(featureTip) &&
        Boolean(mainTip) &&
        isAncestor(state, mainTip, featureTip) &&
        commitsBetween(state, mainTip, featureTip).length === 1 &&
        (files['src/avatar.ts'] ?? '').includes('maxMb')
      );
    },
    successMessage:
      'Three messy WIP commits collapsed into one crystal-clear commit! Your reviewers will thank you.',
  },
  {
    id: 'lesson-09',
    number: 9,
    slug: '09-surgical-rebase-onto',
    title: 'Surgical Re-Parenting with rebase --onto',
    track: 'advanced',
    trackLabel: 'Advanced Git Mastery',
    difficulty: 'Advanced',
    estimatedMinutes: 10,
    summary:
      'Transplant downstream branches cleanly after an upstream PR was squash-merged, dropping the duplicate commit automatically with `git rebase --onto`.',
    mentalModel:
      'A normal `git rebase main` replays everything back to the merge base — including commits already squash-merged under a new SHA, which often triggers false conflicts. `git rebase --onto <newbase> <upstream> <branch>` means: "take every commit after `<upstream>` up to `<branch>` and transplant ONLY those commits onto `<newbase>`."',
    bigTechNote:
      'Every team that uses GitHub squash-merge with stacked PRs hits this exact problem daily. Mastering `rebase --onto` removes the #1 source of duplicate diffs and phantom conflicts.',
    preset: 'stacked-prs',
    objective:
      'PR #1 (`stack/1-schema`) was squash-merged into `main` as a new commit. Transplant `stack/2-api` onto `main`, then transplant `stack/3-ui` onto the updated `stack/2-api`.',
    suggestedCommands: [
      'git rebase --onto main stack/1-schema stack/2-api',
      'git rebase --onto stack/2-api stack/1-schema stack/3-ui',
    ],
    solutionCommands: [
      'git rebase --onto main stack/1-schema stack/2-api',
      'git rebase --onto stack/2-api stack/1-schema stack/3-ui',
    ],
    hints: [
      'First move the API branch: `git rebase --onto main stack/1-schema stack/2-api`.',
      'Notice only the API commit moved — the squash-merged schema commit was NOT duplicated!',
      'Now move the UI branch on top of the new API branch: `git rebase --onto stack/2-api stack/1-schema stack/3-ui`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const apiTip = state.branches['stack/2-api'];
      const uiTip = state.branches['stack/3-ui'];
      return (
        isAncestor(state, mainTip, apiTip) &&
        isAncestor(state, apiTip, uiTip) &&
        commitsBetween(state, mainTip, apiTip).length === 1 &&
        commitsBetween(state, apiTip, uiTip).length === 1
      );
    },
    successMessage:
      'Surgical transplant! Both `stack/2-api` and `stack/3-ui` now sit cleanly on top of the squash-merged `main` with zero duplicated schema commits.',
  },
  {
    id: 'lesson-10',
    number: 10,
    slug: '10-cherry-pick-backport',
    title: 'Cherry-Pick a Targeted Backport',
    track: 'advanced',
    trackLabel: 'Advanced Git Mastery',
    difficulty: 'Advanced',
    estimatedMinutes: 7,
    summary:
      'Copy one exact bugfix commit (`Fix invoice rounding bug`) from `main` onto `release/v1.2` without pulling in unreleased analytics or dashboard features.',
    mentalModel:
      '`git cherry-pick <commit>` computes the patch introduced by a single commit (diff against its parent) and applies that exact diff as a brand-new commit on your current branch. Because it creates a copy with a new SHA, reserve it for targeted backports — not routine branch syncing.',
    bigTechNote:
      'When customers hit a rounding bug on `v1.2`, you cannot merge all of `main` (which carries half-finished v1.3 features). Cherry-picking the single isolated fix commit keeps release risk near zero.',
    preset: 'release-train',
    objective:
      'Switch to `release/v1.2` and cherry-pick the invoice rounding fix commit (`main~1`) from `main` — keeping unreleased `src/analytics.ts` and `src/dashboard.ts` off the release branch.',
    suggestedCommands: ['git log --oneline main', 'git switch release/v1.2', 'git cherry-pick main~1'],
    solutionCommands: ['git switch release/v1.2', 'git cherry-pick main~1'],
    hints: [
      'Check `git log --oneline main` to spot `"Fix invoice rounding bug"` at `main~1`.',
      'Switch to the release branch with `git switch release/v1.2`.',
      'Backport just that commit with `git cherry-pick main~1`.',
    ],
    checkGoal: (state) => {
      const files = branchTipFiles(state, 'release/v1.2');
      return (
        state.head.type === 'branch' &&
        state.head.ref === 'release/v1.2' &&
        (files['src/invoice.ts'] ?? '').includes('Math.round') &&
        files['src/analytics.ts'] === undefined &&
        files['src/dashboard.ts'] === undefined
      );
    },
    successMessage:
      'Precision backport! `release/v1.2` got the exact rounding fix while unreleased v1.3 features stayed safely on `main`.',
  },
  {
    id: 'lesson-11',
    number: 11,
    slug: '11-reflog-time-travel-rescue',
    title: 'Reflog Time-Travel Rescue',
    track: 'advanced',
    trackLabel: 'Advanced Git Mastery',
    difficulty: 'Advanced',
    estimatedMinutes: 7,
    summary:
      'Recover a commit that looks completely "deleted" after an accidental `git reset --hard HEAD~1` using Git’s hidden safety net: `git reflog`.',
    mentalModel:
      'Almost nothing committed in Git is actually lost right away. Every time `HEAD` moves (commit, checkout, rebase, reset), Git appends an entry to the reflog (`HEAD@{0}`, `HEAD@{1}`, ...). Unreachable commits stay alive as orphaned nodes in the object database — pointing your branch back to `HEAD@{1}` instantly resurrects them.',
    bigTechNote:
      'Knowing reflog turns "I ruined my afternoon with `reset --hard`" into a calm 10-second recovery. Check the `Reflog` tab in the terminal whenever history surprises you.',
    preset: 'clean',
    setupCommands: [
      'edit src/engine-notes.md "# Architecture Notes\\nZero data loss via reflog."',
      'git add src/engine-notes.md',
      'git commit -m "docs: add architecture notes"',
      'git reset --hard HEAD~1',
    ],
    objective:
      'The commit `"docs: add architecture notes"` was wiped from `main` by `git reset --hard HEAD~1`. Find it in `git reflog` and rescue it back onto `main`.',
    suggestedCommands: ['git reflog', 'git reset --hard HEAD@{1}'],
    solutionCommands: ['git reflog', 'git reset --hard HEAD@{1}'],
    hints: [
      'Look at the dashed orphaned commit in the graph, then run `git reflog` to see its `HEAD@{N}` index.',
      'Index `HEAD@{1}` points to the state right before the accidental `reset --hard`.',
      'Run `git reset --hard HEAD@{1}` to restore `main` and bring `src/engine-notes.md` back.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const tipCommit = mainTip ? state.commits[mainTip] : undefined;
      const files = branchTipFiles(state, 'main');
      return (
        Boolean(tipCommit) &&
        tipCommit!.message.toLowerCase().includes('architecture notes') &&
        files['src/engine-notes.md'] !== undefined &&
        !tipCommit!.orphaned
      );
    },
    successMessage:
      'Crisis averted! That dashed orphaned commit snapped right back to solid green on `main` — reflog saves the day.',
  },
  {
    id: 'lesson-12',
    number: 12,
    slug: '12-bisect-bug-hunt',
    title: 'Binary-Search Bugs with git bisect',
    track: 'advanced',
    trackLabel: 'Advanced Git Mastery',
    difficulty: 'Advanced',
    estimatedMinutes: 9,
    summary:
      'Pinpoint the exact commit that broke pricing in a 12-commit history in just ~3–4 tests using binary search (`git bisect`).',
    mentalModel:
      'Scanning 1,000 commits linearly takes 1,000 checks. `git bisect` splits the suspect range in half every single time (`O(log n)` — only 10 checks for 1,000 commits!). You mark one known-bad commit (`HEAD`) and one known-good commit (`v1.0`), then test each midpoint Git checks out until only one culprit remains.',
    bigTechNote:
      'At Big Tech scale, teams automate this with `git bisect run <test-script>`. You can literally grab coffee while Git binary-searches thousands of commits and hands you the exact offending CL and author.',
    preset: 'bisect-mystery',
    objective:
      'A pricing bug (`unit + qty` instead of `unit * qty`) appeared somewhere between tag `v1.0` (good) and `main` (bad). Use `git bisect` to isolate the exact buggy commit.',
    suggestedCommands: [
      'git bisect start',
      'git bisect bad',
      'git bisect good v1.0',
      'git bisect bad',
      'git bisect good',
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
      'Start with `git bisect start`, then `git bisect bad` (current `main`) and `git bisect good v1.0`.',
      'At each midpoint, click the commit node on the DAG (or inspect `src/pricing.ts`): if it adds `unit + qty`, mark `bad`; if it multiplies `unit * qty`, mark `good`.',
      'Keep halving (`bad` -> `good` -> `good`) until Git announces the first bad commit (`Optimize price rounding`).',
    ],
    checkGoal: (state) => {
      const culpritId = state.bisect.culpritCommitId;
      return Boolean(culpritId && state.commits[culpritId]?.isBuggy === true);
    },
    successMessage:
      'Culprit isolated in 3 midpoint checks! Binary search narrowed 9 suspect commits straight down to `Optimize price rounding`.',
  },
];
