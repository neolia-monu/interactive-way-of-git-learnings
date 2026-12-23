import { createInitialRepo, getHeadCommitId } from '../../engine';
import { makeDev, makeRemoteSnapshot, runAll, runExpectResult } from './builders';
import { DEVELOPER_PALETTE } from './types';
import type { StoryChapter } from './types';

const CHECKOUT_BASE =
  'export function total(items: number[]): number {\n  return items.reduce((sum, price) => sum + price, 0);\n}\n';
const CHECKOUT_TAX =
  'export function total(items: number[]): number {\n  const subtotal = items.reduce((sum, price) => sum + price, 0);\n  return subtotal * 1.08; // sales tax\n}\n';
const CHECKOUT_DISCOUNT =
  'export function total(items: number[], discount = 0): number {\n  const subtotal = items.reduce((sum, price) => sum + price, 0);\n  return subtotal - discount;\n}\n';

export function buildSameFileCollisionStory(): StoryChapter {
  const MAYA_ROLE = 'Payments Engineer';
  const LEO_ROLE = 'Checkout Engineer';

  const starter = createInitialRepo('clean');
  const sharedBase = runAll(starter, [
    `edit src/checkout.ts "${CHECKOUT_BASE.replace(/\n/g, '\\n')}"`,
    'git add src/checkout.ts',
    'git commit -m "Add checkout total helper"',
    'git push origin main',
  ]);

  // Step 2: Maya adds sales tax on main and pushes.
  const mayaTax = runAll(sharedBase, [
    `edit src/checkout.ts "${CHECKOUT_TAX.replace(/\n/g, '\\n')}"`,
    'git add src/checkout.ts',
    'git commit -m "Apply sales tax at checkout"',
    'git push origin main',
  ]);

  // Step 3: Leo adds discount on feature/checkout from sharedBase.
  const leoDiscount = runAll(sharedBase, [
    'git switch -c feature/checkout',
    `edit src/checkout.ts "${CHECKOUT_DISCOUNT.replace(/\n/g, '\\n')}"`,
    'git add src/checkout.ts',
    'git commit -m "Apply discount code at checkout"',
    'edit src/checkout.test.ts "// total([10, 20], 5) === 25\\n"',
    'git add src/checkout.test.ts',
    'git commit -m "Add discount checkout tests"',
  ]);

  // Step 4: Maya fetches Leo's branch and attempts merge -> CONFLICT in src/checkout.ts!
  const conflictArenaBase = createInitialRepo('conflict-arena');
  const conflictResult = runExpectResult(conflictArenaBase, 'git merge feature/checkout');
  const mayaConflicted = conflictResult.state;

  // Step 6: Clean resolution keeping both behaviors & committing merge.
  const mayaResolved = runAll(mayaConflicted, [
    'git resolve src/checkout.ts --both',
    'git commit -m "Merge feature/checkout: combine tax and discount"',
    'git push origin main',
  ]);
  const leoSynced = runAll(mayaResolved, ['git switch main']);

  return {
    slug: 'same-file-collision',
    title: 'The Same-File Collision',
    subtitle: 'Anatomy of a merge conflict — and resolving it calmly without losing work',
    summary:
      'Both Maya and Leo edit the exact same lines in src/checkout.ts. When Maya merges feature/checkout into main, Git stops and asks a human to choose. Inspect the conflict markers, resolve src/checkout.ts, and complete the merge commit.',
    difficulty: 'Core',
    estimatedMinutes: 6,
    developers: [
      { id: 'maya', name: DEVELOPER_PALETTE.maya.name, role: MAYA_ROLE, color: DEVELOPER_PALETTE.maya.color },
      { id: 'leo', name: DEVELOPER_PALETTE.leo.name, role: LEO_ROLE, color: DEVELOPER_PALETTE.leo.color },
    ],
    concepts: ['3-way merge', 'conflict markers', 'git resolve', 'merge commit'],
    steps: [
      {
        id: 'collision-base',
        title: 'One shared checkout helper',
        activeDev: 'all',
        narration:
          'Maya and Leo both start with the exact same src/checkout.ts file on main. Right now, total() simply sums item prices with no tax and no discount.',
        whatToWatch: 'This commit is the "common ancestor" (merge base) Git will later use for its 3-way merge comparison.',
        ciStatus: 'passing',
        ciNote: 'Base checkout tests passing on origin/main.',
        developers: [
          makeDev('maya', MAYA_ROLE, sharedBase, 'Clean on main'),
          makeDev('leo', LEO_ROLE, sharedBase, 'Clean on main'),
        ],
        remoteState: makeRemoteSnapshot(sharedBase),
      },
      {
        id: 'collision-maya',
        title: 'Maya adds sales tax',
        activeDev: 'maya',
        narration:
          'Maya edits total() in src/checkout.ts to multiply the subtotal by 1.08 for sales tax. Her branch passes CI and lands cleanly on origin/main.',
        whatToWatch: 'Notice lines 2-3 of src/checkout.ts changed on main.',
        ciStatus: 'passing',
        ciNote: 'Sales tax calculation merged to origin/main.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaTax, 'Pushed tax update', 'git push origin main'),
          makeDev('leo', LEO_ROLE, sharedBase, 'Working from base'),
        ],
        remoteState: makeRemoteSnapshot(mayaTax),
      },
      {
        id: 'collision-leo',
        title: 'Leo adds discount codes',
        activeDev: 'leo',
        narration:
          'On feature/checkout, Leo modifies those very same lines of src/checkout.ts to accept a discount parameter and subtract it from the subtotal, plus adds unit tests.',
        whatToWatch: 'Both branches pass CI individually because neither has seen the other\'s edit yet.',
        ciStatus: 'passing',
        ciNote: 'feature/checkout tests green in isolation.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaTax, 'On origin/main'),
          makeDev('leo', LEO_ROLE, leoDiscount, 'Ready to merge', 'git commit -m "Add discount checkout tests"'),
        ],
        remoteState: makeRemoteSnapshot(mayaTax),
      },
      {
        id: 'collision-conflict',
        title: 'Git pauses on a merge conflict',
        activeDev: 'maya',
        narration:
          'When Maya runs git merge feature/checkout, Git compares base, ours (main), and theirs (feature/checkout). Because both sides changed the exact same lines differently, Git stops safely and marks src/checkout.ts as conflicted.',
        whatToWatch: 'Conflicts are not errors or lost code! Both versions are preserved between <<<<<<< HEAD, =======, and >>>>>>> feature/checkout markers.',
        ciStatus: 'conflict',
        ciNote: 'CONFLICT (content): Merge conflict in src/checkout.ts',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaConflicted, 'Merge paused (conflict)', 'git merge feature/checkout'),
          makeDev('leo', LEO_ROLE, leoDiscount, 'Waiting on merge'),
        ],
        remoteState: makeRemoteSnapshot(mayaTax),
      },
      {
        id: 'collision-checkpoint',
        title: 'Checkpoint: Resolve and commit the merge',
        activeDev: 'maya',
        narration:
          'Help Maya finish the merge! Resolve src/checkout.ts (use --both to keep both edits, or --ours / --theirs) and run git commit to record the 2-parent merge commit.',
        whatToWatch: 'A merge stays open (mergeInProgress) until every conflicted file is resolved and committed.',
        ciStatus: 'conflict',
        ciNote: 'Resolve src/checkout.ts and commit to clear the conflict.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaConflicted, 'Needs conflict resolution', 'git merge feature/checkout'),
          makeDev('leo', LEO_ROLE, leoDiscount, 'Waiting on Maya'),
        ],
        remoteState: makeRemoteSnapshot(mayaTax),
        checkpoint: {
          developerId: 'maya',
          prompt:
            'Resolve the conflict in src/checkout.ts and finish the merge commit on main.',
          hint: 'Run: git resolve src/checkout.ts --both, then git commit -m "Merge feature/checkout: combine tax and discount".',
          suggestedCommands: [
            'git resolve src/checkout.ts --both',
            'git commit -m "Merge feature/checkout: combine tax and discount"',
          ],
          solutionCommands: [
            'git resolve src/checkout.ts --both',
            'git commit -m "Merge feature/checkout: combine tax and discount"',
          ],
          checkSolved: (state) => {
            const headId = getHeadCommitId(state);
            if (!headId) return false;
            const headCommit = state.commits[headId];
            return (
              Object.keys(state.conflicts).length === 0 &&
              !state.mergeInProgress &&
              (headCommit?.parentIds.length ?? 0) === 2 &&
              Boolean(headCommit?.files['src/checkout.ts'])
            );
          },
          successMessage:
            'Conflict resolved! The 2-parent merge commit cleanly unites main and feature/checkout.',
        },
      },
      {
        id: 'collision-green',
        title: 'Merge commit landed & tests green',
        activeDev: 'all',
        narration:
          'Maya pushes the completed merge commit to origin/main. The DAG clearly shows both parent lines rejoining, and CI passes with both checkout features intact.',
        whatToWatch: 'Notice the merge commit has two parents — preserving the full history of how the collision was resolved.',
        ciStatus: 'passing',
        ciNote: 'All checkout tax + discount tests passing.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaResolved, 'Merge pushed', 'git push origin main'),
          makeDev('leo', LEO_ROLE, leoSynced, 'Pulled merged main', 'git switch main'),
        ],
        remoteState: makeRemoteSnapshot(mayaResolved),
      },
    ],
  };
}
