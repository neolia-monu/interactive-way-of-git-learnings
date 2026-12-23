import { branchTipFiles, commitsOnRef, hasDirtyFiles, isAncestor } from './helpers';
import type { Lesson } from './types';

export const TRACK1_FOUNDATIONS: Lesson[] = [
  {
    id: 'lesson-01',
    number: 1,
    slug: '01-four-zones',
    title: 'The Four Zones of Git',
    track: 'foundations',
    trackLabel: 'Foundations',
    difficulty: 'Beginner',
    estimatedMinutes: 5,
    summary:
      'Move edits cleanly through Working Tree -> Staging Area -> Local Repo -> Remote origin so you always know where your code lives.',
    mentalModel:
      'Git never commits directly from your editor. Edits start in the Working Tree (modified or untracked). `git add` copies exact snapshots into the Staging Area (the index) — your draft box for the next commit. `git commit` freezes that draft into an immutable commit inside your Local Repo, and `git push` shares your branch pointer with `origin`.',
    bigTechNote:
      'Staff engineers craft small, cohesive commits by staging only related files (`git add <file>`) rather than blindly running `git add .` — keeping diffs readable during code review and making reverts surgical.',
    preset: 'clean',
    setupCommands: [
      'edit README.md "# GitAtlas Demo\\nAdd team notes"',
      'edit docs/onboarding.md "# Onboarding\\nWelcome to GitAtlas"',
    ],
    objective:
      'Inspect the status, stage both `README.md` and `docs/onboarding.md`, commit them to `main`, and push to `origin/main` so all four zones are synced.',
    suggestedCommands: [
      'git status',
      'git add README.md docs/onboarding.md',
      'git commit -m "docs: update README and add onboarding guide"',
      'git push',
    ],
    solutionCommands: [
      'git status',
      'git add README.md docs/onboarding.md',
      'git commit -m "docs: update README and add onboarding guide"',
      'git push',
    ],
    hints: [
      'Run `git status` first to see which file is modified and which file is untracked.',
      'Stage both files with `git add README.md docs/onboarding.md`, then check the Four-Zone board.',
      'Finish with `git commit -m "docs: update README and add onboarding guide"` followed by `git push`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      return (
        Boolean(mainTip) &&
        commitsOnRef(state, mainTip).length >= 4 &&
        files['docs/onboarding.md'] !== undefined &&
        !hasDirtyFiles(state) &&
        state.remoteBranches['origin/main'] === mainTip
      );
    },
    successMessage:
      'Clean flow across all four zones! Your edits moved from Working Tree -> Staging -> Local Repo -> origin/main with zero leftover changes.',
  },
  {
    id: 'lesson-02',
    number: 2,
    slug: '02-branches-as-pointers',
    title: 'Branches Are Just Pointers',
    track: 'foundations',
    trackLabel: 'Foundations',
    difficulty: 'Beginner',
    estimatedMinutes: 6,
    summary:
      'Create a feature branch, commit isolated work, and fast-forward `main` to see why branching in Git is instantaneous and cheap.',
    mentalModel:
      'A Git branch is not a folder copy — it is a tiny 41-byte file holding a single commit hash. `git switch -c feat/banner` creates a new sticky note pointing at the current commit and moves `HEAD` to it. When `main` has not moved, `git merge feat/banner` simply slides the `main` pointer forward (a fast-forward merge).',
    bigTechNote:
      'In modern engineering orgs, developers create short-lived branches for every logical unit of work — even a 10-line fix — because keeping `main` clean makes bisecting, cherry-picking, and reviewing effortless.',
    preset: 'clean',
    objective:
      'Create and switch to `feat/banner`, create and commit `src/banner.ts`, then switch back to `main` and merge `feat/banner`.',
    suggestedCommands: [
      'git switch -c feat/banner',
      'edit src/banner.ts "export const banner = \'Welcome to GitAtlas\';"',
      'git add src/banner.ts',
      'git commit -m "feat: add welcome banner"',
      'git switch main',
      'git merge feat/banner',
    ],
    solutionCommands: [
      'git switch -c feat/banner',
      'edit src/banner.ts "export const banner = \'Welcome to GitAtlas\';"',
      'git add src/banner.ts',
      'git commit -m "feat: add welcome banner"',
      'git switch main',
      'git merge feat/banner',
    ],
    hints: [
      'Create and switch in one step with `git switch -c feat/banner`.',
      'Add `src/banner.ts`, stage it, and commit your change while on `feat/banner`.',
      'Switch back with `git switch main` and run `git merge feat/banner` to move the `main` pointer.',
    ],
    checkGoal: (state) => {
      const featureTip = state.branches['feat/banner'];
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      return (
        Boolean(featureTip) &&
        Boolean(mainTip) &&
        state.head.type === 'branch' &&
        state.head.ref === 'main' &&
        files['src/banner.ts'] !== undefined &&
        isAncestor(state, featureTip, mainTip)
      );
    },
    successMessage:
      'Pointer moved cleanly! `main` fast-forwarded to `feat/banner` with zero extra merge commits.',
  },
  {
    id: 'lesson-03',
    number: 3,
    slug: '03-amend-and-clean-commits',
    title: 'Amend & Polish the Last Commit',
    track: 'foundations',
    trackLabel: 'Foundations',
    difficulty: 'Beginner',
    estimatedMinutes: 5,
    summary:
      'Fold a forgotten edit and fix a typo in your most recent local commit using `git commit --amend` instead of piling on a "fix typo" commit.',
    mentalModel:
      '`git commit --amend` does not edit a commit in place — commits are immutable. Instead, it creates a brand-new commit with the same parent as `HEAD`, merges your newly staged changes into its snapshot, replaces the commit message, and moves the branch pointer there. The old commit becomes unreachable (orphaned).',
    bigTechNote:
      'Only amend commits that have NOT been shared on a branch teammates are building on. On your own unpushed feature branch (or before updating a PR/CL), amending keeps review history razor-sharp.',
    preset: 'clean',
    setupCommands: [
      'edit src/config.ts "export const timeoutMs = 5000;"',
      'git add src/config.ts',
      'git commit -m "wip: add congig"',
      'edit src/config.ts "export const timeoutMs = 5000;\\nexport const retries = 3;"',
    ],
    objective:
      'Stage the updated `src/config.ts` and amend the last commit so it contains `retries = 3` and has a clean message fixing the `"congig"` typo — without adding a 5th commit to `main`.',
    suggestedCommands: [
      'git status',
      'git add src/config.ts',
      'git commit --amend -m "feat: add config with timeout and retries"',
    ],
    solutionCommands: [
      'git add src/config.ts',
      'git commit --amend -m "feat: add config with timeout and retries"',
    ],
    hints: [
      'Notice in `git status` that `src/config.ts` has unstaged changes waiting to be folded in.',
      'Stage it with `git add src/config.ts` first — `--amend` only includes what is staged.',
      'Run `git commit --amend -m "feat: add config with timeout and retries"` to rewrite HEAD cleanly.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const tipCommit = mainTip ? state.commits[mainTip] : undefined;
      const files = branchTipFiles(state, 'main');
      return (
        Boolean(tipCommit) &&
        commitsOnRef(state, mainTip).length === 4 &&
        !tipCommit!.message.toLowerCase().includes('congig') &&
        tipCommit!.message.toLowerCase().includes('config') &&
        (files['src/config.ts'] ?? '').includes('retries') &&
        !hasDirtyFiles(state)
      );
    },
    successMessage:
      'Clean single commit! Look at the graph — the old typo commit is now orphaned (dashed), while `main` points to the polished replacement.',
  },
];
