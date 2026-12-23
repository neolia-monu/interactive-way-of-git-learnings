import { createInitialRepo, getHeadCommitId, simulateRemoteCommit } from '../../engine';
import { makeDev, makeRemoteSnapshot, runAll } from './builders';
import { DEVELOPER_PALETTE } from './types';
import type { StoryChapter } from './types';

const TAX_V1 = 'export const calculateTax = (amount: number) => amount * 0.08;\n';
const TAX_V2 = 'export const computeTax = (amount: number) => amount * 0.08;\n';
const SUMMARY_OLD =
  "import { calculateTax } from './tax';\nexport const summary = (sub: number) => sub + calculateTax(sub);\n";

export function buildSemanticConflictQueueStory(): StoryChapter {
  const MAYA_ROLE = 'Core Library Engineer';
  const LEO_ROLE = 'Checkout UI Engineer';

  const starter = createInitialRepo('clean');
  const base = runAll(starter, [
    `edit src/tax.ts "${TAX_V1.replace(/\n/g, '\\n')}"`,
    'git add src/tax.ts',
    'git commit -m "Add calculateTax helper"',
    'git push origin main',
  ]);

  // Step 2: Different files touched! Maya renames function; Leo calls old function.
  const mayaRefactor = runAll(base, [
    'git switch -c refactor/rename-tax',
    `edit src/tax.ts "${TAX_V2.replace(/\n/g, '\\n')}"`,
    'git add src/tax.ts',
    'git commit -m "Rename calculateTax to computeTax"',
  ]);
  const leoSummary = runAll(base, [
    'git switch -c feat/checkout-summary',
    `edit src/summary.ts "${SUMMARY_OLD.replace(/\n/g, '\\n')}"`,
    'git add src/summary.ts',
    'git commit -m "Add order summary using calculateTax"',
  ]);

  // Step 4: Maya's PR lands first on origin/main through the Merge Queue.
  const mayaLanded = runAll(mayaRefactor, [
    'git switch main',
    'git merge refactor/rename-tax',
    'git push origin main',
  ]);

  // Step 5: Leo's repo sees Maya's commit sitting on origin/main (remote-only until fetch).
  const leoStaleWithQueueFail = simulateRemoteCommit(
    leoSummary,
    'main',
    'Rename calculateTax to computeTax',
    'Maya',
    { 'src/tax.ts': TAX_V2 },
  );

  // Merge Queue's speculative test state (Maya's rename + Leo's summary combined -> semantic break!).
  const queueSpeculative = runAll(mayaLanded, [
    `edit src/summary.ts "${SUMMARY_OLD.replace(/\n/g, '\\n')}"`,
    'git add src/summary.ts',
    'git commit -m "Queue test: main + feat/checkout-summary"',
  ]);

  // Step 6: Checkpoint solutionCommands
  const SOLUTION = [
    'git fetch origin',
    'git rebase origin/main',
    'edit src/summary.ts "import { computeTax } from \'./tax\';\\nexport const summary = (sub: number) => sub + computeTax(sub);\\n"',
    'git add src/summary.ts',
    'git commit -m "Update summary to use computeTax"',
  ];

  return {
    slug: 'semantic-conflict-queue',
    title: 'The Semantic Conflict & Merge Queue',
    subtitle: 'Two green PRs can still break main — how Merge Queues catch invisible bugs',
    summary:
      'Maya renames calculateTax() to computeTax() in src/tax.ts while Leo calls calculateTax() in src/summary.ts. They touch different files, so Git sees zero merge conflict and both PRs pass CI separately. Watch the Merge Queue test them sequentially and catch the break before main goes red.',
    difficulty: 'Advanced',
    estimatedMinutes: 7,
    developers: [
      { id: 'maya', name: DEVELOPER_PALETTE.maya.name, role: MAYA_ROLE, color: DEVELOPER_PALETTE.maya.color },
      { id: 'leo', name: DEVELOPER_PALETTE.leo.name, role: LEO_ROLE, color: DEVELOPER_PALETTE.leo.color },
    ],
    concepts: ['semantic conflicts', 'merge queue', 'speculative CI', 'git rebase'],
    steps: [
      {
        id: 'sem-base',
        title: 'Shared contract: calculateTax()',
        activeDev: 'all',
        narration:
          'Everyone starts on main where src/tax.ts exports calculateTax(amount). Both engineers branch off this clean baseline.',
        whatToWatch: 'When two PRs change how a function is named and called across different files, Git will never flag a textual conflict.',
        ciStatus: 'passing',
        ciNote: 'main green with calculateTax().',
        developers: [
          makeDev('maya', MAYA_ROLE, base, 'Base on main'),
          makeDev('leo', LEO_ROLE, base, 'Base on main'),
        ],
        remoteState: makeRemoteSnapshot(base),
      },
      {
        id: 'sem-parallel',
        title: 'Different files, hidden dependency',
        activeDev: 'all',
        narration:
          'Maya renames calculateTax to computeTax inside src/tax.ts. Meanwhile, Leo creates a brand-new file src/summary.ts that imports the old calculateTax name.',
        whatToWatch: 'Maya only edits src/tax.ts; Leo only adds src/summary.ts. Git thinks these two branches are 100% independent!',
        ciStatus: 'idle',
        ciNote: 'Two open PRs touching completely separate files.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaRefactor, 'Renamed in src/tax.ts', 'git commit -m "Rename calculateTax to computeTax"'),
          makeDev('leo', LEO_ROLE, leoSummary, 'Calls old name', 'git commit -m "Add order summary using calculateTax"'),
        ],
        remoteState: makeRemoteSnapshot(base),
      },
      {
        id: 'sem-both-green',
        title: 'Both PRs pass CI independently',
        activeDev: 'remote',
        narration:
          'Because CI runs each PR against the old base commit on main, Maya\'s rename passes AND Leo\'s summary passes. Both get green checkmarks!',
        whatToWatch: 'This is the classic "two green PRs break main" trap — without a Merge Queue, merging both breaks production immediately.',
        ciStatus: 'passing',
        ciNote: 'PR #101 (Maya): GREEN vs stale main  |  PR #102 (Leo): GREEN vs stale main',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaRefactor, 'CI GREEN (stale base)'),
          makeDev('leo', LEO_ROLE, leoSummary, 'CI GREEN (stale base)'),
        ],
        remoteState: makeRemoteSnapshot(base),
      },
      {
        id: 'sem-maya-lands',
        title: 'Queue position #1: Maya lands on main',
        activeDev: 'maya',
        narration:
          'Maya\'s PR enters the Merge Queue first, re-runs tests against main, passes, and lands. Now origin/main only exports computeTax().',
        whatToWatch: 'The contract on origin/main has just changed underneath Leo\'s PR.',
        ciStatus: 'passing',
        ciNote: 'Queue #1 merged: origin/main now exports computeTax().',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaLanded, 'Landed on origin/main', 'git push origin main'),
          makeDev('leo', LEO_ROLE, leoStaleWithQueueFail, 'Queued #2 (stale base)'),
        ],
        remoteState: makeRemoteSnapshot(mayaLanded),
      },
      {
        id: 'sem-queue-catches',
        title: 'Queue position #2: CI catches the break!',
        activeDev: 'remote',
        narration:
          'Before letting Leo\'s PR touch main, the Merge Queue builds a speculative commit combining origin/main + Leo\'s branch and runs tests. Boom: "SyntaxError / TypeError: calculateTax is not exported from ./tax!" The queue ejects Leo\'s PR — keeping main 100% green.',
        whatToWatch: 'Git itself merged cleanly with zero conflicts. Only running CI on the combined tree revealed the semantic conflict!',
        ciStatus: 'failing',
        ciNote: 'MERGE QUEUE EJECTED PR #102: calculateTax is not exported by src/tax.ts',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaLanded, 'Protected on green main'),
          makeDev('leo', LEO_ROLE, leoStaleWithQueueFail, 'Ejected by Merge Queue'),
        ],
        remoteState: makeRemoteSnapshot(queueSpeculative),
      },
      {
        id: 'sem-checkpoint',
        title: 'Checkpoint: Rebase & update the call site',
        activeDev: 'leo',
        narration:
          'Fix Leo\'s PR so it passes the Merge Queue: fetch origin, rebase feat/checkout-summary onto origin/main, update src/summary.ts to import and call computeTax(), stage it, and commit.',
        whatToWatch: 'After rebasing, both src/tax.ts and src/summary.ts agree on computeTax() — proving the combined tree builds cleanly.',
        ciStatus: 'running',
        ciNote: 'Waiting for Leo to rebase onto origin/main and update src/summary.ts.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaLanded, 'main stays green'),
          makeDev('leo', LEO_ROLE, leoStaleWithQueueFail, 'Needs rebase + rename'),
        ],
        remoteState: makeRemoteSnapshot(mayaLanded),
        checkpoint: {
          developerId: 'leo',
          prompt:
            'Fetch origin, rebase Leo\'s branch onto origin/main, update src/summary.ts to call computeTax instead of calculateTax, stage it, and commit.',
          hint: 'Run the suggested commands in order to fetch, rebase onto origin/main, update src/summary.ts, add, and commit.',
          suggestedCommands: SOLUTION,
          solutionCommands: SOLUTION,
          checkSolved: (state) => {
            const headId = getHeadCommitId(state);
            if (!headId) return false;
            const files = state.commits[headId]?.files ?? {};
            const tax = files['src/tax.ts'] ?? '';
            const summary = files['src/summary.ts'] ?? '';
            return (
              tax.includes('computeTax') &&
              summary.includes('computeTax') &&
              !summary.includes('calculateTax')
            );
          },
          successMessage:
            'Semantic conflict fixed! Rebased onto Maya\'s rename and updated src/summary.ts — Merge Queue passes green.',
        },
      },
    ],
  };
}
