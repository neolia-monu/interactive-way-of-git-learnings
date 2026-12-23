import { createInitialRepo, getHeadCommitId } from '../../engine';
import { cloneState, isAncestor, makeDev, makeRemoteSnapshot, run, runAll } from './builders';
import { DEVELOPER_PALETTE } from './types';
import type { StoryChapter } from './types';

export function buildGoogleReleaseTrainStory(): StoryChapter {
  const LEO_ROLE = 'Staff Engineer (Stack)';
  const MAYA_ROLE = 'Payments Oncall';
  const PRIYA_ROLE = 'Release Manager';

  const starter = createInitialRepo('clean');
  const trainBase = runAll(starter, [
    'edit src/billing.ts "export const charge = (n: number) => Math.floor(n); // bug: drops cents!\\n"',
    'git add src/billing.ts',
    'git commit -m "Add billing charge helper"',
    'git branch release/v2.1',
    'git tag -a v2.1.0 -m "Release v2.1.0"',
    'git push origin main',
  ]);

  // Step 2: Leo builds 3 stacked CLs (schema -> api -> ui).
  const leoStack = runAll(trainBase, [
    'git switch -c stack/1-schema',
    'edit db/schema.sql "CREATE TABLE orders (id INT PRIMARY KEY, total INT);\\n"',
    'git add db/schema.sql',
    'git commit -m "CL 1/3: Add orders schema"',
    'git switch -c stack/2-api',
    'edit src/api/orders.ts "export const listOrders = () => [];\\n"',
    'git add src/api/orders.ts',
    'git commit -m "CL 2/3: Add orders API"',
    'git switch -c stack/3-ui',
    'edit src/ui/OrdersPage.tsx "export const OrdersPage = () => null;\\n"',
    'git add src/ui/OrdersPage.tsx',
    'git commit -m "CL 3/3: Add orders UI"',
  ]);

  // Step 3: CL 1/3 (schema) squash-merges onto main!
  const mainWithSchema = runAll(trainBase, [
    'edit db/schema.sql "CREATE TABLE orders (id INT PRIMARY KEY, total INT);\\n"',
    'git add db/schema.sql',
    'git commit -m "Squash-merge CL 1/3: Add orders schema (#401)"',
    'git push origin main',
  ]);
  const mainSchemaCommitId = getHeadCommitId(mainWithSchema) as string;

  // Give Leo the updated main tip so `git rebase --onto main stack/1-schema stack/3-ui` works locally.
  const leoBeforeRebase = cloneState(leoStack);
  const schemaNode = mainWithSchema.commits[mainSchemaCommitId]!;
  leoBeforeRebase.commits[mainSchemaCommitId] = { ...schemaNode };
  if (!leoBeforeRebase.commitOrder.includes(mainSchemaCommitId)) {
    leoBeforeRebase.commitOrder.push(mainSchemaCommitId);
  }
  leoBeforeRebase.branches.main = mainSchemaCommitId;
  leoBeforeRebase.remoteBranches['origin/main'] = mainSchemaCommitId;

  // Step 4 solved state for Leo:
  const leoRebased = run(leoBeforeRebase, 'git rebase --onto main stack/1-schema stack/3-ui');

  // Step 5: P0 rounding bug in prod! Maya follows Fix Forward: commits on main, never directly on release branch.
  const mayaHotfix = runAll(mainWithSchema, [
    'edit src/billing.ts "export const charge = (n: number) => Math.round(n); // fixed rounding\\n"',
    'git add src/billing.ts',
    'git commit -m "fix(billing): preserve cents with Math.round (P0)"',
    'git push origin main',
  ]);
  const hotfixId = getHeadCommitId(mayaHotfix) as string;

  // Step 6: Priya's repo has release/v2.1 checked out and sees Maya's P0 hotfix commit on main.
  const priyaBeforeCherryPick = run(mayaHotfix, 'git switch release/v2.1');
  const priyaShipped = runAll(priyaBeforeCherryPick, [
    'git cherry-pick main',
    'git tag -a v2.1.1 -m "Release v2.1.1 hotfix"',
  ]);

  return {
    slug: 'google-release-train',
    title: 'Google-Scale Release Train & Stacked CLs',
    subtitle: '3 engineers shipping small stacked PRs, fix-forward hotfixes, and cherry-picked releases',
    summary:
      'Step inside a Big Tech release train: Leo ships 3 tiny stacked CLs and rebases the tail with rebase --onto after CL 1 lands. Maya fixes a P0 billing bug forward on main. Priya cherry-picks that single fix onto release/v2.1 and tags v2.1.1.',
    difficulty: 'Google-Scale',
    estimatedMinutes: 8,
    developers: [
      { id: 'leo', name: DEVELOPER_PALETTE.leo.name, role: LEO_ROLE, color: DEVELOPER_PALETTE.leo.color },
      { id: 'maya', name: DEVELOPER_PALETTE.maya.name, role: MAYA_ROLE, color: DEVELOPER_PALETTE.maya.color },
      { id: 'priya', name: DEVELOPER_PALETTE.priya.name, role: PRIYA_ROLE, color: DEVELOPER_PALETTE.priya.color },
    ],
    concepts: ['stacked CLs', 'rebase --onto', 'fix forward', 'cherry-pick', 'release tags'],
    steps: [
      {
        id: 'gt-train-cut',
        title: 'Release train v2.1.0 leaves the station',
        activeDev: 'priya',
        narration:
          'Priya (Release Manager) cuts release/v2.1 from main and tags v2.1.0. Feature development keeps flowing on main while release/v2.1 only receives verified emergency fixes.',
        whatToWatch: 'Release branches never absorb giant merges from main — they stay frozen except for targeted cherry-picks.',
        ciStatus: 'passing',
        ciNote: 'v2.1.0 tagged and deployed to production.',
        developers: [
          makeDev('leo', LEO_ROLE, trainBase, 'Starting stacked CLs'),
          makeDev('maya', MAYA_ROLE, trainBase, 'Monitoring prod billing'),
          makeDev('priya', PRIYA_ROLE, trainBase, 'Tagged v2.1.0', 'git tag -a v2.1.0 -m "Release v2.1.0"'),
        ],
        remoteState: makeRemoteSnapshot(trainBase),
      },
      {
        id: 'gt-leo-stack',
        title: 'Leo ships 3 small Stacked CLs',
        activeDev: 'leo',
        narration:
          'Instead of one giant 1,200-line PR, Leo splits his feature into 3 tiny, easy-to-review branches chained together: stack/1-schema -> stack/2-api -> stack/3-ui.',
        whatToWatch: 'Each branch carries one crisp commit so reviewers can approve all three in minutes.',
        ciStatus: 'passing',
        ciNote: 'CL 1/3, CL 2/3, and CL 3/3 all green in parallel review.',
        developers: [
          makeDev('leo', LEO_ROLE, leoStack, '3 stacked CLs ready', 'git switch -c stack/3-ui'),
          makeDev('maya', MAYA_ROLE, trainBase, 'On call'),
          makeDev('priya', PRIYA_ROLE, trainBase, 'Watching release/v2.1'),
        ],
        remoteState: makeRemoteSnapshot(trainBase),
      },
      {
        id: 'gt-stack-land-1',
        title: 'CL 1/3 squash-merges to main',
        activeDev: 'remote',
        narration:
          'Reviewers approve stack/1-schema and squash-merge it onto main (#401). Now main has a new commit hash for the schema, while Leo\'s stack/2-api and stack/3-ui still sit on the old stack/1-schema parent!',
        whatToWatch: 'A plain git rebase main would try to replay CL 1/3 redundantly. rebase --onto skips CL 1/3 cleanly!',
        ciStatus: 'passing',
        ciNote: 'main updated with squash-merged CL 1/3 (#401).',
        developers: [
          makeDev('leo', LEO_ROLE, leoBeforeRebase, 'Stack needs rebase --onto'),
          makeDev('maya', MAYA_ROLE, mainWithSchema, 'Investigating P0 alert!'),
          makeDev('priya', PRIYA_ROLE, mainWithSchema, 'Waiting for P0 fix'),
        ],
        remoteState: makeRemoteSnapshot(mainWithSchema),
      },
      {
        id: 'gt-checkpoint-rebase',
        title: 'Checkpoint 1: Rebase the stack with --onto',
        activeDev: 'leo',
        narration:
          'Help Leo transplant ONLY stack/2-api and stack/3-ui onto the new main tip without duplicating stack/1-schema. Run git rebase --onto main stack/1-schema stack/3-ui.',
        whatToWatch: 'Read it left-to-right: "Move everything AFTER stack/1-schema up to stack/3-ui ONTO main."',
        ciStatus: 'running',
        ciNote: 'Waiting for Leo to restack CL 2/3 and CL 3/3 onto main.',
        developers: [
          makeDev('leo', LEO_ROLE, leoBeforeRebase, 'Needs rebase --onto', 'git fetch origin'),
          makeDev('maya', MAYA_ROLE, mainWithSchema, 'Debugging P0 billing'),
          makeDev('priya', PRIYA_ROLE, mainWithSchema, 'Holding v2.1.1 train'),
        ],
        remoteState: makeRemoteSnapshot(mainWithSchema),
        checkpoint: {
          developerId: 'leo',
          prompt:
            'Rebase Leo\'s stacked commits (after stack/1-schema up through stack/3-ui) directly onto main using git rebase --onto.',
          hint: 'Run: git rebase --onto main stack/1-schema stack/3-ui',
          suggestedCommands: ['git rebase --onto main stack/1-schema stack/3-ui'],
          solutionCommands: ['git rebase --onto main stack/1-schema stack/3-ui'],
          checkSolved: (state) => {
            const stackTip = state.branches['stack/3-ui'];
            const mainTip = state.branches.main;
            if (!stackTip || !mainTip) return false;
            const files = state.commits[stackTip]?.files ?? {};
            return (
              isAncestor(state, mainTip, stackTip) &&
              Boolean(files['db/schema.sql']) &&
              Boolean(files['src/api/orders.ts']) &&
              Boolean(files['src/ui/OrdersPage.tsx'])
            );
          },
          successMessage:
            'Stack cleanly transplanted! CL 2/3 and CL 3/3 now sit directly on top of the squash-merged main tip.',
        },
      },
      {
        id: 'gt-maya-hotfix',
        title: 'Maya fixes a P0 bug forward on main',
        activeDev: 'maya',
        narration:
          'Production billing is truncating cents with Math.floor()! Maya follows Google\'s "Fix Forward" rule: she commits the Math.round() fix on main FIRST (never directly on release/v2.1) so future releases can never regress.',
        whatToWatch: `Fix-forward guarantee: hotfix commit ${hotfixId} lives on main first, so v2.2 automatically includes it.`,
        ciStatus: 'passing',
        ciNote: 'P0 hotfix verified and green on main.',
        developers: [
          makeDev('leo', LEO_ROLE, leoRebased, 'Stack cleanly rebased'),
          makeDev('maya', MAYA_ROLE, mayaHotfix, 'Fixed forward on main', 'git push origin main'),
          makeDev('priya', PRIYA_ROLE, priyaBeforeCherryPick, 'Ready to cherry-pick'),
        ],
        remoteState: makeRemoteSnapshot(mayaHotfix),
      },
      {
        id: 'gt-checkpoint-cherrypick',
        title: 'Checkpoint 2: Cherry-pick & tag v2.1.1',
        activeDev: 'priya',
        narration:
          'Priya is on release/v2.1. Backport ONLY Maya\'s P0 fix commit from main (leaving Leo\'s unrelated orders schema out of v2.1.1!) and tag the patch release v2.1.1.',
        whatToWatch: 'Cherry-pick copies one commit\'s diff without dragging along the rest of main.',
        ciStatus: 'running',
        ciNote: 'Waiting for Priya to cherry-pick main and tag v2.1.1.',
        developers: [
          makeDev('leo', LEO_ROLE, leoRebased, 'Waiting for v2.2 train'),
          makeDev('maya', MAYA_ROLE, mayaHotfix, 'Verified fix on main'),
          makeDev('priya', PRIYA_ROLE, priyaBeforeCherryPick, 'On release/v2.1', 'git switch release/v2.1'),
        ],
        remoteState: makeRemoteSnapshot(mayaHotfix),
        checkpoint: {
          developerId: 'priya',
          prompt:
            'Cherry-pick Maya\'s P0 hotfix commit from main onto release/v2.1, then create an annotated tag named v2.1.1.',
          hint: 'Run: git cherry-pick main, then git tag -a v2.1.1 -m "Release v2.1.1 hotfix".',
          suggestedCommands: [
            'git cherry-pick main',
            'git tag -a v2.1.1 -m "Release v2.1.1 hotfix"',
          ],
          solutionCommands: [
            'git cherry-pick main',
            'git tag -a v2.1.1 -m "Release v2.1.1 hotfix"',
          ],
          checkSolved: (state) => {
            const releaseTip = state.branches['release/v2.1'];
            const tag = state.tags['v2.1.1'];
            if (!releaseTip || !tag) return false;
            const billing = state.commits[releaseTip]?.files['src/billing.ts'] ?? '';
            return tag.commitId === releaseTip && billing.includes('Math.round');
          },
          successMessage:
            'v2.1.1 shipped! release/v2.1 now contains only the surgical P0 fix while main keeps moving forward.',
        },
      },
      {
        id: 'gt-shipped',
        title: 'Release train v2.1.1 shipped!',
        activeDev: 'all',
        narration:
          'release/v2.1 is tagged v2.1.1 with the exact P0 billing fix and zero unreleased features. Leo\'s rebased stack is lined up cleanly on main for the v2.2 release train.',
        whatToWatch: 'Three engineers, zero chaos: small CLs + fix-forward on main + surgical cherry-picks scale from 3 devs to 30,000.',
        ciStatus: 'passing',
        ciNote: 'v2.1.1 deployed green — P0 resolved across prod and main.',
        developers: [
          makeDev('leo', LEO_ROLE, leoRebased, 'Ready for v2.2'),
          makeDev('maya', MAYA_ROLE, mayaHotfix, 'P0 closed & verified'),
          makeDev('priya', PRIYA_ROLE, priyaShipped, 'Shipped v2.1.1', 'git tag -a v2.1.1 -m "Release v2.1.1 hotfix"'),
        ],
        remoteState: makeRemoteSnapshot(priyaShipped),
      },
    ],
  };
}
