import { createInitialRepo, getHeadCommitId, simulateRemoteCommit } from '../../engine';
import { cloneState, makeDev, makeRemoteSnapshot, run, runAll, runExpectResult } from './builders';
import { DEVELOPER_PALETTE } from './types';
import type { StoryChapter } from './types';

export function buildForcePushDisasterStory(): StoryChapter {
  const MAYA_ROLE = 'Backend Engineer';
  const LEO_ROLE = 'Infra Engineer';

  const starter = createInitialRepo('clean');
  const shared = runAll(starter, [
    'git switch -c feature/billing',
    'edit src/invoice.ts "export const formatInvoice = (n: number) => `$${n}`;\\n"',
    'git add src/invoice.ts',
    'git commit -m "Add invoice formatter"',
    'git push -u origin feature/billing',
  ]);

  // Step 2: Maya commits Stripe webhook validator and pushes to origin/feature/billing.
  const mayaPushed = runAll(shared, [
    'edit src/webhook.ts "export const verifyStripeWebhook = (sig: string) => sig.startsWith(\'whsec_\');\\n"',
    'git add src/webhook.ts',
    'git commit -m "Add Stripe webhook validator"',
    'git push origin feature/billing',
  ]);

  // Step 3: Leo amends his older commit locally without fetching Maya's work!
  const leoAmendedLocal = runAll(shared, [
    'edit src/invoice.ts "export const formatInvoice = (n: number) => `$${n.toFixed(2)}`;\\n"',
    'git add src/invoice.ts',
    'git commit --amend -m "Add invoice formatter (v2 cents)"',
  ]);
  const leoWithUnseenMaya = simulateRemoteCommit(
    leoAmendedLocal,
    'feature/billing',
    'Add Stripe webhook validator',
    'Maya',
    { 'src/webhook.ts': "export const verifyStripeWebhook = (sig: string) => sig.startsWith('whsec_');\n" },
  );

  // Step 4: Disaster! Leo uses --force and overwrites Maya's pushed commit.
  const leoForced = run(leoWithUnseenMaya, 'git push --force origin feature/billing');
  const remoteAfterForce = makeRemoteSnapshot(leoForced);

  // Step 5: Contrast — what --force-with-lease would have done!
  const leaseRefusal = runExpectResult(leoWithUnseenMaya, 'git push --force-with-lease origin feature/billing');
  const leoCommitId = getHeadCommitId(leoForced) as string;

  // Maya's state after accidentally resetting to Leo's overwritten remote tip:
  // Her webhook commit is now orphaned and sitting at HEAD@{1} in her reflog!
  const mayaBeforeRescueBase = cloneState(mayaPushed);
  // Inject Leo's rewritten commit into Maya's object store (as if fetched) so she resets to it.
  const leoNode = leoForced.commits[leoCommitId]!;
  mayaBeforeRescueBase.commits[leoCommitId] = { ...leoNode };
  if (!mayaBeforeRescueBase.commitOrder.includes(leoCommitId)) {
    mayaBeforeRescueBase.commitOrder.push(leoCommitId);
  }
  mayaBeforeRescueBase.remoteBranches['origin/feature/billing'] = leoCommitId;
  const mayaOverwritten = run(mayaBeforeRescueBase, `git reset --hard ${leoCommitId}`);

  // Step 7: Recovered state — Maya rescued via HEAD@{1} and pushed back safely.
  const mayaRescued = run(mayaOverwritten, 'git reset --hard HEAD@{1}');
  const mayaRestoredRemote = run(mayaRescued, 'git push --force-with-lease origin feature/billing');

  return {
    slug: 'force-push-disaster',
    title: 'The Force-Push Disaster & Reflog Rescue',
    subtitle: 'Why --force wipes teammates\' work — and how git reflog saves the day',
    summary:
      'On a shared feature/billing branch, Leo runs git push --force after amending a commit — silently erasing Maya\'s pushed Stripe webhook validator. See why --force-with-lease prevents this disaster, then rescue Maya\'s orphaned commit from her reflog.',
    difficulty: 'Intermediate',
    estimatedMinutes: 7,
    developers: [
      { id: 'maya', name: DEVELOPER_PALETTE.maya.name, role: MAYA_ROLE, color: DEVELOPER_PALETTE.maya.color },
      { id: 'leo', name: DEVELOPER_PALETTE.leo.name, role: LEO_ROLE, color: DEVELOPER_PALETTE.leo.color },
    ],
    concepts: ['git push --force', '--force-with-lease', 'orphaned commits', 'git reflog'],
    steps: [
      {
        id: 'fp-shared',
        title: 'Shared feature/billing branch',
        activeDev: 'all',
        narration:
          'Maya and Leo are collaborating on a shared feature/billing branch. Both start on the same invoice formatter commit tracked by origin/feature/billing.',
        whatToWatch: 'Rewriting history on a branch that multiple engineers share requires extra care.',
        ciStatus: 'passing',
        ciNote: 'feature/billing green at shared base.',
        developers: [
          makeDev('maya', MAYA_ROLE, shared, 'Synced on feature/billing'),
          makeDev('leo', LEO_ROLE, shared, 'Synced on feature/billing'),
        ],
        remoteState: makeRemoteSnapshot(shared),
      },
      {
        id: 'fp-maya-push',
        title: 'Maya pushes the Stripe webhook',
        activeDev: 'maya',
        narration:
          'Maya implements verifyStripeWebhook() in src/webhook.ts and pushes it to origin/feature/billing. Her code is now live on the shared branch.',
        whatToWatch: 'origin/feature/billing advances to Maya\'s webhook commit while Leo\'s laptop still thinks the old commit is the tip.',
        ciStatus: 'passing',
        ciNote: 'Stripe webhook validator passed CI.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaPushed, 'Pushed webhook commit', 'git push origin feature/billing'),
          makeDev('leo', LEO_ROLE, shared, 'Has not fetched yet'),
        ],
        remoteState: makeRemoteSnapshot(mayaPushed),
      },
      {
        id: 'fp-leo-amend',
        title: 'Leo amends an older commit',
        activeDev: 'leo',
        narration:
          'Without fetching first, Leo notices a formatting tweak and runs git commit --amend. That creates a brand-new commit hash that replaces the shared base locally.',
        whatToWatch: 'Amended commits are NOT updates in place — Git creates a new commit node and diverges from origin/feature/billing.',
        ciStatus: 'idle',
        ciNote: 'Local amend created a divergent commit on Leo\'s laptop.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaPushed, 'On webhook commit'),
          makeDev('leo', LEO_ROLE, leoWithUnseenMaya, 'Amended locally', 'git commit --amend'),
        ],
        remoteState: makeRemoteSnapshot(mayaPushed),
      },
      {
        id: 'fp-force-disaster',
        title: 'Disaster: git push --force wipes Maya\'s work',
        activeDev: 'leo',
        narration:
          'When a normal push rejects, Leo reaches for the nuclear option: git push --force origin feature/billing. It blindly overwrites the remote pointer, wiping Maya\'s Stripe webhook commit off origin/feature/billing!',
        whatToWatch: 'The webhook commit vanishes from origin/feature/billing — zero warning, zero confirmation.',
        ciStatus: 'failing',
        ciNote: 'CRITICAL: src/webhook.ts missing from origin/feature/billing!',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaOverwritten, 'Reset lost webhook!', 'git reset --hard origin/feature/billing'),
          makeDev('leo', LEO_ROLE, leoForced, 'Overwrote remote!', 'git push --force origin feature/billing'),
        ],
        remoteState: remoteAfterForce,
      },
      {
        id: 'fp-lease-lesson',
        title: 'How --force-with-lease blocks this',
        activeDev: 'remote',
        narration:
          `If Leo had used git push --force-with-lease, Git would have checked whether origin/feature/billing moved since his last fetch. It would have refused with: "${(leaseRefusal.error ?? '').split('\n')[1] ?? 'stale info'}" — saving Maya's commit automatically.`,
        whatToWatch: 'Rule of thumb: NEVER use raw --force. Always use --force-with-lease so Git catches teammates\' unseen pushes.',
        ciStatus: 'failing',
        ciNote: 'Lesson: --force-with-lease checks for stale remote refs before overwriting.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaOverwritten, 'Webhook commit is orphaned'),
          makeDev('leo', LEO_ROLE, leoWithUnseenMaya, 'Blocked by lease!', 'git push --force-with-lease origin feature/billing'),
        ],
        remoteState: remoteAfterForce,
      },
      {
        id: 'fp-checkpoint',
        title: 'Checkpoint: Rescue Maya\'s commit via reflog',
        activeDev: 'maya',
        narration:
          'Good news: Git almost never deletes commits immediately! Maya\'s webhook commit is still sitting in her repo as a dashed orphaned node, recorded at HEAD@{1} in her reflog. Reset her branch back to it.',
        whatToWatch: 'Open the Reflog tab to inspect HEAD@{0} (the bad reset) and HEAD@{1} (Maya\'s Stripe webhook commit).',
        ciStatus: 'running',
        ciNote: 'Waiting for Maya to recover HEAD@{1} from reflog.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaOverwritten, 'Rescue via reflog', 'git reflog'),
          makeDev('leo', LEO_ROLE, leoForced, 'Standing by'),
        ],
        remoteState: remoteAfterForce,
        checkpoint: {
          developerId: 'maya',
          prompt:
            'Use git reflog to inspect Maya\'s previous HEAD, then rescue her orphaned Stripe webhook commit with git reset --hard HEAD@{1}.',
          hint: 'Run: git reset --hard HEAD@{1} (check the Reflog tab first if you want to verify index 1).',
          suggestedCommands: ['git reflog', 'git reset --hard HEAD@{1}'],
          solutionCommands: ['git reset --hard HEAD@{1}'],
          checkSolved: (state) => {
            const headId = getHeadCommitId(state);
            if (!headId) return false;
            const node = state.commits[headId];
            return Boolean(node?.files['src/webhook.ts']) && node?.orphaned !== true;
          },
          successMessage:
            'Commit rescued! Maya\'s Stripe webhook validator is back at HEAD and no longer orphaned.',
        },
      },
      {
        id: 'fp-recovered',
        title: 'Webhook restored & team safeguarded',
        activeDev: 'all',
        narration:
          'Maya restores origin/feature/billing using --force-with-lease (after coordinating with Leo). Every engineer on the team switches their muscle memory from --force to --force-with-lease.',
        whatToWatch: 'Remember: orphaned commits stay recoverable in git reflog until garbage collection runs weeks later.',
        ciStatus: 'passing',
        ciNote: 'Stripe webhook validator restored on origin/feature/billing.',
        developers: [
          makeDev('maya', MAYA_ROLE, mayaRestoredRemote, 'Webhook restored', 'git push --force-with-lease origin feature/billing'),
          makeDev('leo', LEO_ROLE, leoForced, 'Switched to --force-with-lease'),
        ],
        remoteState: makeRemoteSnapshot(mayaRestoredRemote),
      },
    ],
  };
}
