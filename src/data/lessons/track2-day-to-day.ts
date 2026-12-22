import {
  branchTipFiles,
  commitMessageMatches,
  commitsOnRef,
  isAncestor,
} from './helpers';
import type { Lesson } from './types';

export const TRACK2_DAY_TO_DAY: Lesson[] = [
  {
    id: 'lesson-04',
    number: 4,
    slug: '04-stash-context-switch',
    title: 'Stash & Context Switch',
    track: 'day-to-day',
    trackLabel: 'Day-to-Day Engineering',
    difficulty: 'Intermediate',
    estimatedMinutes: 6,
    summary:
      'Shelve half-finished changes with `git stash`, ship an urgent fix cleanly, and pop your work-in-progress right back.',
    mentalModel:
      'The stash is a LIFO stack of temporary snapshots outside your branch history. `git stash push -m "..."` saves dirty tracked files and resets your working tree back to `HEAD` so you can handle an interruption with a spotless tree. `git stash pop` reapplies the top entry and removes it from the stack.',
    bigTechNote:
      'Use descriptive messages (`git stash push -m "wip: ..."`) when stashing, or even better, prefer `git worktree` (Lab 16) when context switches last more than 10 minutes so your build cache stays warm.',
    preset: 'clean',
    setupCommands: ['edit src/app.ts "export const app = () => \'hello v2 (wip)\';\\n"'],
    objective:
      'Stash your in-progress change to `src/app.ts`, commit a README hotfix on `main`, then restore your WIP edits with `git stash pop`.',
    suggestedCommands: [
      'git stash push -m "wip: app v2 greeting"',
      'edit README.md "# GitAtlas Demo\\n\\nHotfix: fixed broken quickstart link.\\n"',
      'git add README.md',
      'git commit -m "fix: repair quickstart link in README"',
      'git stash pop',
    ],
    solutionCommands: [
      'git stash push -m "wip: app v2 greeting"',
      'edit README.md "# GitAtlas Demo\\n\\nHotfix: fixed broken quickstart link.\\n"',
      'git add README.md',
      'git commit -m "fix: repair quickstart link in README"',
      'git stash pop',
    ],
    hints: [
      'Run `git stash push -m "wip: app v2 greeting"` to save `src/app.ts` and clean your working tree.',
      'Edit `README.md`, stage it, and commit your hotfix (`git commit -m "fix: ..."`).',
      'Run `git stash pop` to bring back your uncommitted `src/app.ts` work and clear the stash stack.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      const workingApp = state.workingTree['src/app.ts']?.content ?? '';
      return (
        state.stash.length === 0 &&
        commitMessageMatches(state, mainTip, (m) => m.toLowerCase().includes('fix:')) &&
        (files['README.md'] ?? '').includes('Hotfix') &&
        workingApp.includes('wip')
      );
    },
    successMessage:
      'Smooth context switch! The hotfix landed cleanly on `main` without polluting it with half-done `src/app.ts` edits, and your WIP is right back in place.',
  },
  {
    id: 'lesson-05',
    number: 5,
    slug: '05-merge-conflict-anatomy',
    title: 'Merge Conflict Anatomy',
    track: 'day-to-day',
    trackLabel: 'Day-to-Day Engineering',
    difficulty: 'Intermediate',
    estimatedMinutes: 8,
    summary:
      'Trigger a real three-way conflict in `src/checkout.ts`, inspect both sides (`ours` vs `theirs`), resolve it cleanly, and finish the merge commit.',
    mentalModel:
      'A merge conflict happens when two branches modify the same lines relative to their common ancestor (the merge base). Git refuses to guess business logic — it pauses mid-merge, writes conflict markers into the working file, and sets `MERGE_HEAD`. Resolving means choosing `ours`, `theirs`, or `both`, staging the result, and committing a 2-parent merge commit.',
    bigTechNote:
      'Never blindly click "Accept Current" or "Accept Incoming" in an IDE. Always read the merge base intent — here `main` added sales tax while `feature/checkout` added discount codes — and verify tests after combining them.',
    preset: 'conflict-arena',
    objective:
      'Merge `feature/checkout` into `main`, resolve the conflict in `src/checkout.ts` by keeping both changes, and commit the completed merge.',
    suggestedCommands: [
      'git merge feature/checkout',
      'git resolve src/checkout.ts --both',
      'git commit -m "merge: combine sales tax and discount code"',
    ],
    solutionCommands: [
      'git merge feature/checkout',
      'git resolve src/checkout.ts --both',
      'git commit -m "merge: combine sales tax and discount code"',
    ],
    hints: [
      'Start with `git merge feature/checkout` — Git will stop and highlight `src/checkout.ts` as conflicted.',
      'Use `git resolve src/checkout.ts --both` (or click "Keep Both" in the terminal conflict bar).',
      'Conclude the merge with `git commit -m "merge: combine sales tax and discount code"`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const tipCommit = mainTip ? state.commits[mainTip] : undefined;
      return (
        Object.keys(state.conflicts).length === 0 &&
        !state.mergeInProgress &&
        Boolean(tipCommit && tipCommit.parentIds.length === 2) &&
        isAncestor(state, state.branches['feature/checkout'], mainTip)
      );
    },
    successMessage:
      'Conflict resolved cleanly! Notice the merge commit on the graph has two parents, preserving both branches’ intent.',
  },
  {
    id: 'lesson-06',
    number: 6,
    slug: '06-safe-undo-revert-vs-reset',
    title: 'Safe Undo: Revert vs Reset',
    track: 'day-to-day',
    trackLabel: 'Day-to-Day Engineering',
    difficulty: 'Intermediate',
    estimatedMinutes: 7,
    summary:
      'Undo a bad commit that is already pushed to `origin/main` using `git revert` so history moves forward safely without breaking teammates.',
    mentalModel:
      '`git reset` moves a branch pointer backward, erasing commits from shared history — great locally, dangerous once pushed. `git revert <commit>` takes the inverse patch of the bad commit and adds a brand-new commit on top, leaving history append-only so every teammate can `git pull` cleanly.',
    bigTechNote:
      'Google, Meta, and Stripe strictly ban rewriting `main` or shared release branches. When a bad change slips past CI, the default production rollback tool is always a forward revert commit.',
    preset: 'clean',
    setupCommands: [
      'edit src/billing.ts "export const charge = (n: number) => n * 100; // bad deploy"',
      'git add src/billing.ts',
      'git commit -m "feat: switch billing to cents"',
      'git push',
    ],
    objective:
      'The commit `"feat: switch billing to cents"` is already pushed to `origin/main`. Undo it safely with `git revert HEAD` and push the revert commit.',
    suggestedCommands: ['git log --oneline', 'git revert HEAD', 'git push'],
    solutionCommands: ['git revert HEAD', 'git push'],
    hints: [
      'Inspect `git log --oneline` — the bad commit is already on `origin/main`, so avoid `git reset --hard`.',
      'Run `git revert HEAD` to create an inverse commit that removes `src/billing.ts`.',
      'Run `git push` to share the safe rollback — no `--force` needed.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const files = branchTipFiles(state, 'main');
      return (
        Boolean(mainTip) &&
        commitMessageMatches(state, mainTip, (m) => m.startsWith('Revert "')) &&
        commitMessageMatches(state, mainTip, (m) => m.includes('switch billing to cents')) &&
        files['src/billing.ts'] === undefined &&
        state.remoteBranches['origin/main'] === mainTip
      );
    },
    successMessage:
      'Safe rollback complete! History stayed append-only, teammates pull cleanly, and `src/billing.ts` is gone.',
  },
  {
    id: 'lesson-07',
    number: 7,
    slug: '07-remote-sync-rebase-force-with-lease',
    title: 'Sync Diverged Remote & Linear History',
    track: 'day-to-day',
    trackLabel: 'Day-to-Day Engineering',
    difficulty: 'Intermediate',
    estimatedMinutes: 8,
    summary:
      'Fetch unseen teammate commits, replay your local work linearly with `git rebase origin/main`, and push cleanly without cluttering history with unnecessary merge bubbles.',
    mentalModel:
      'When both you and a teammate commit after the same base, `main` and `origin/main` diverge. Running `git fetch origin` updates your local map of the remote without touching your branch. `git rebase origin/main` lifts your commits and replays them neatly on top of the latest remote tip. On an already-pushed rewritten branch, always prefer `git push --force-with-lease` over `--force` so Git refuses to overwrite unseen teammate commits.',
    bigTechNote:
      'High-velocity monorepos favor linear history because `git bisect` and `git log --first-parent` stay dramatically easier to reason about when there are no tangled "Merge branch main into main" commits.',
    preset: 'diverged-remote',
    objective:
      'Fetch the remote updates from `origin`, rebase your local `main` commits onto `origin/main`, and push the clean linear history to `origin`.',
    suggestedCommands: ['git fetch origin', 'git rebase origin/main', 'git push'],
    solutionCommands: ['git fetch origin', 'git rebase origin/main', 'git push'],
    hints: [
      'Notice the dashed remote-only commits on the graph — bring them into view with `git fetch origin`.',
      'Replay your search commits on top of the teammate commits using `git rebase origin/main`.',
      'Push your fast-forward linear history with `git push`.',
    ],
    checkGoal: (state) => {
      const mainTip = state.branches.main;
      const historyIds = commitsOnRef(state, mainTip);
      const hasMerge = historyIds.some((id) => (state.commits[id]?.parentIds.length ?? 0) > 1);
      return (
        state.remoteOnlyCommitIds.length === 0 &&
        Boolean(mainTip) &&
        state.remoteBranches['origin/main'] === mainTip &&
        !hasMerge &&
        commitMessageMatches(state, mainTip, (m) => m.includes('Add search filter')) &&
        commitMessageMatches(state, mainTip, (m) => m.includes('Fix login redirect')) &&
        commitMessageMatches(state, mainTip, (m) => m.includes('Bump dependencies'))
      );
    },
    successMessage:
      'Divergence solved cleanly! Your local commits sit neatly on top of `origin/main` in a single straight line.',
  },
];
