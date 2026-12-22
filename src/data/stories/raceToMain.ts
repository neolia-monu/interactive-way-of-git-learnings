import { createInitialRepo, getHeadCommitId, simulateRemoteCommit } from '../../engine';
import { isAncestor, makeDev, makeRemoteSnapshot, run, runAll, runExpectResult } from './builders';
import { DEVELOPER_PALETTE } from './types';
import type { StoryChapter } from './types';

export function buildRaceToMainStory(): StoryChapter {
  const MAYA_ROLE = 'Frontend Engineer';
  const LEO_ROLE = 'Platform Engineer';

  const base = createInitialRepo('clean');

  // Step 1: Both branch from the exact same main commit.
  const mayaStep1 = run(base, 'git switch -c feat/header');
  const leoStep1 = run(base, 'git switch -c feat/footer');

  // Step 2: Parallel commits in flight.
  const mayaStep2 = runAll(mayaStep1, [
    'edit src/header.ts "export const Header = () => \'Top Nav\';\\n"',
    'git add src/header.ts',
    'git commit -m "Add sticky header"',
  ]);
  const leoStep2 = runAll(leoStep1, [
    'edit src/footer.ts "export const Footer = () => \'Links\';\\n"',
    'git add src/footer.ts',
    'git commit -m "Add site footer"',
  ]);

  // Step 3: Maya merges onto main and pushes first.
  const mayaStep3 = runAll(mayaStep2, [
    'git switch main',
    'git merge feat/header',
    'git push origin main',
  ]);
  const remoteStep3 = makeRemoteSnapshot(mayaStep3);

  // Step 4: Leo merges locally and tries to push — rejected because origin/main moved!
  const leoLocalMain = runAll(leoStep2, [
    'git switch main',
    'git merge feat/footer',
  ]);
  const leoWithRemoteAhead = simulateRemoteCommit(
    leoLocalMain,
    'main',
    'Add sticky header',
    'Maya',
    { 'src/header.ts': "export const Header = () => 'Top Nav';\n" },
  );
  const leoRejectedResult = runExpectResult(leoWithRemoteAhead, 'git push origin main');
  const leoStep4 = leoRejectedResult.state;

  // Step 5: Interactive checkpoint — Leo must fetch, rebase onto origin/main, and push safely.
  const leoOriginalTip = getHeadCommitId(leoStep4) as string;
  const mayaRemoteCommitId = leoStep4.remoteOnlyCommitIds[0] as string;

  // Step 6: After Leo's linear rebase + push, Maya pulls to sync.
  const leoStep6 = runAll(leoStep4, [
    'git fetch origin',
    'git rebase origin/main',
    'git push --force-with-lease origin main',
  ]);
  const remoteStep6 = makeRemoteSnapshot(leoStep6);
  const mayaWithLeoRemote = simulateRemoteCommit(
    mayaStep3,
    'main',
    'Add site footer',
    'Leo',
    { 'src/footer.ts': "export const Footer = () => 'Links';\n" },
  );
  const mayaStep6 = runAll(mayaWithLeoRemote, ['git pull origin main']);

  return {
    slug: 'race-to-main',
    title: 'The Race to main',
    subtitle: 'Why pushes get rejected — and how fetch + rebase keeps history linear',
    summary:
      'Maya and Leo branch from the same commit. Maya lands first on origin/main, leaving Leo\'s push rejected. Fetch the new remote tip, replay Leo\'s commit on top with rebase, and push cleanly with --force-with-lease.',
    difficulty: 'Core',
    estimatedMinutes: 5,
    developers: [
      { id: 'maya', name: DEVELOPER_PALETTE.maya.name, role: MAYA_ROLE, color: DEVELOPER_PALETTE.maya.color },
      { id: 'leo', name: DEVELOPER_PALETTE.leo.name, role: LEO_ROLE, color: DEVELOPER_PALETTE.leo.color },
    ],
    concepts: ['git fetch', 'non-fast-forward rejection', 'git rebase', '--force-with-lease'],
    steps: [
      {
        id: 'race-start',
        title: 'Same starting line',
        activeDev: 'all',
        narration:
          'Both Maya and Leo start from the exact same commit on main, synced with origin/main. Each creates a feature branch to work independently without stepping on each other.',
        whatToWatch: 'Both local repos share identical commit hashes and point origin/main at the same commit.',
        ciStatus: 'passing',
        ciNote: 'main is green and synced across both laptops.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep1, 'Branched feat/header', 'git switch -c feat/header'),
          makeDev('leo', LEO_ROLE, leoStep1, 'Branched feat/footer', 'git switch -c feat/footer'),
        ],
        remoteState: makeRemoteSnapshot(base),
      },
      {
        id: 'race-parallel',
        title: 'Parallel commits in flight',
        activeDev: 'all',
        narration:
          'Maya builds the sticky header in src/header.ts while Leo builds the site footer in src/footer.ts. Neither knows what the other committed yet because nothing has been pushed.',
        whatToWatch: 'Git is distributed: two different commits now branch off the same parent commit on two separate machines.',
        ciStatus: 'idle',
        ciNote: 'Local feature work in progress — origin/main unchanged.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep2, 'Committed header', 'git commit -m "Add sticky header"'),
          makeDev('leo', LEO_ROLE, leoStep2, 'Committed footer', 'git commit -m "Add site footer"'),
        ],
        remoteState: makeRemoteSnapshot(base),
      },
      {
        id: 'race-maya-lands',
        title: 'Maya merges and pushes first',
        activeDev: 'maya',
        narration:
          'Maya finishes early, fast-forwards main to feat/header, and pushes to origin/main. Because origin/main has not moved, Git accepts her push immediately.',
        whatToWatch: 'Notice origin/main advances to Maya\'s commit, while Leo\'s tracking ref origin/main is now stale.',
        ciStatus: 'passing',
        ciNote: 'origin/main updated by Maya — CI checks passed.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep3, 'Merged & pushed main', 'git push origin main'),
          makeDev('leo', LEO_ROLE, leoStep2, 'Still on stale base', 'git commit -m "Add site footer"'),
        ],
        remoteState: remoteStep3,
      },
      {
        id: 'race-leo-rejected',
        title: 'Leo\'s push is rejected',
        activeDev: 'leo',
        narration:
          'Leo merges feat/footer into his local main and runs git push origin main. Git blocks the push with "! [rejected] (fetch first)" because origin/main contains Maya\'s commit that Leo does not have yet.',
        whatToWatch: 'A rejected push is Git protecting your teammate\'s work — it is not a crash! The dashed remote-only commit shows Maya\'s work waiting on origin.',
        ciStatus: 'failing',
        ciNote: 'Push rejected: remote contains commits Leo has not fetched.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep3, 'Synced with origin/main'),
          makeDev('leo', LEO_ROLE, leoStep4, 'Push rejected!', 'git push origin main'),
        ],
        remoteState: remoteStep3,
      },
      {
        id: 'race-leo-checkpoint',
        title: 'Checkpoint: Fetch, rebase & push safely',
        activeDev: 'leo',
        narration:
          'Your turn as Leo! Fetch Maya\'s commit from origin, replay your footer commit on top of origin/main with rebase so history stays straight, and push safely using --force-with-lease.',
        whatToWatch: 'Rebasing replaces Leo\'s original commit with a brand-new commit whose parent is Maya\'s commit. The old commit becomes dashed (orphaned).',
        ciStatus: 'running',
        ciNote: 'Waiting for Leo to integrate origin/main and re-push.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep3, 'Waiting on Leo'),
          makeDev('leo', LEO_ROLE, leoStep4, 'Needs fetch + rebase', 'git push origin main'),
        ],
        remoteState: remoteStep3,
        checkpoint: {
          developerId: 'leo',
          prompt:
            'Fetch origin, rebase Leo\'s local main onto origin/main, and push with --force-with-lease so both commits live in a straight line.',
          hint: 'Run: git fetch origin, then git rebase origin/main, then git push --force-with-lease origin main.',
          suggestedCommands: [
            'git fetch origin',
            'git rebase origin/main',
            'git push --force-with-lease origin main',
          ],
          solutionCommands: [
            'git fetch origin',
            'git rebase origin/main',
            'git push --force-with-lease origin main',
          ],
          checkSolved: (state) => {
            const headId = getHeadCommitId(state);
            if (!headId) return false;
            const headCommit = state.commits[headId];
            if (!headCommit) return false;
            return (
              state.remoteOnlyCommitIds.length === 0 &&
              state.branches.main === state.remoteBranches['origin/main'] &&
              headId !== leoOriginalTip &&
              headCommit.parentIds.length === 1 &&
              isAncestor(state, mayaRemoteCommitId, headId) &&
              Boolean(headCommit.files['src/header.ts']) &&
              Boolean(headCommit.files['src/footer.ts'])
            );
          },
          successMessage:
            'Linear history restored! Leo\'s footer commit now sits cleanly on top of Maya\'s header commit and origin/main is updated.',
        },
      },
      {
        id: 'race-resolved',
        title: 'Clean linear history for everyone',
        activeDev: 'all',
        narration:
          'Leo\'s rebased commit landed on origin/main with zero extra merge bubbles. Maya pulls origin/main and both laptops share the exact same straight-line timeline.',
        whatToWatch: 'A linear history makes git log, git bisect, and code review effortless for the whole team.',
        ciStatus: 'passing',
        ciNote: 'Header + footer tests green on origin/main.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaStep6, 'Synced with origin/main', 'git pull origin main'),
          makeDev('leo', LEO_ROLE, leoStep6, 'Rebased & pushed', 'git push --force-with-lease origin main'),
        ],
        remoteState: remoteStep6,
      },
    ],
  };
}
