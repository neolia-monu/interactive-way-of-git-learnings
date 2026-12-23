export const COMMAND_CATEGORIES = [
  'Foundations',
  'Branching',
  'Day-to-Day',
  'Remote',
  'Advanced',
  'Big Tech',
] as const;

export type CommandCategory = (typeof COMMAND_CATEGORIES)[number];

export type CommandSafety = 'safe' | 'caution' | 'rewrites-history';

export interface CommandReferenceItem {
  id: string;
  command: string;
  syntax: string;
  category: CommandCategory;
  mentalModel: string;
  safety: CommandSafety;
  example: string;
  relatedLessonSlug?: string;
  playgroundCommand?: string;
}

export const COMMAND_REFERENCE: CommandReferenceItem[] = [
  // Foundations (6)
  {
    id: 'status',
    command: 'git status',
    syntax: 'git status [-s]',
    category: 'Foundations',
    mentalModel:
      'Shows the diff between your Working Tree, Staging Index, and HEAD so you always know what will enter the next snapshot.',
    safety: 'safe',
    example: 'git status -s',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git status',
  },
  {
    id: 'add',
    command: 'git add',
    syntax: 'git add <pathspec>',
    category: 'Foundations',
    mentalModel:
      'Copies selected changes from the Working Tree into the Staging Index—composing the exact snapshot before you commit it.',
    safety: 'safe',
    example: 'git add src/auth.ts',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git add .',
  },
  {
    id: 'restore',
    command: 'git restore',
    syntax: 'git restore [--staged] <file>',
    category: 'Foundations',
    mentalModel:
      'Unstages files with --staged or discards uncommitted Working Tree edits by restoring from the index or HEAD.',
    safety: 'caution',
    example: 'git restore --staged app.ts',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git restore --staged README.md',
  },
  {
    id: 'commit',
    command: 'git commit',
    syntax: 'git commit -m "<message>"',
    category: 'Foundations',
    mentalModel:
      'Freezes the Staging Index into an immutable commit object linked to its parent and advances the current branch pointer.',
    safety: 'safe',
    example: 'git commit -m "feat(auth): validate session token"',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git commit -m "feat: save snapshot"',
  },
  {
    id: 'log',
    command: 'git log',
    syntax: 'git log --oneline --graph --decorate',
    category: 'Foundations',
    mentalModel:
      'Walks parent pointers backward from HEAD to visualize the directed acyclic graph (DAG) of commits and branch labels.',
    safety: 'safe',
    example: 'git log --oneline --graph --decorate -n 15',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git log --oneline --graph',
  },
  {
    id: 'diff',
    command: 'git diff',
    syntax: 'git diff [--staged] [<ref>]',
    category: 'Foundations',
    mentalModel:
      'Compares Working Tree vs Index by default, or Index vs HEAD with --staged, so you can audit every line before committing.',
    safety: 'safe',
    example: 'git diff --staged',
    relatedLessonSlug: '01-four-zones',
    playgroundCommand: 'git diff',
  },

  // Branching (6)
  {
    id: 'branch',
    command: 'git branch',
    syntax: 'git branch [-d|-D] <name>',
    category: 'Branching',
    mentalModel:
      'A branch is just a lightweight 41-byte file pointing at a commit SHA; creating one does not copy files or history.',
    safety: 'safe',
    example: 'git branch -a',
    relatedLessonSlug: '02-branches-as-pointers',
    playgroundCommand: 'git branch',
  },
  {
    id: 'switch',
    command: 'git switch',
    syntax: 'git switch [-c] <branch>',
    category: 'Branching',
    mentalModel:
      'Moves HEAD cleanly to another branch (or creates and attaches one with -c) without overloading file restoration.',
    safety: 'safe',
    example: 'git switch -c feat/search',
    relatedLessonSlug: '02-branches-as-pointers',
    playgroundCommand: 'git switch -c feat/demo',
  },
  {
    id: 'checkout',
    command: 'git checkout',
    syntax: 'git checkout [-b] <branch|commit>',
    category: 'Branching',
    mentalModel:
      'Legacy Swiss-army command that switches branches, creates branches (-b), detaches HEAD, or overwrites working files.',
    safety: 'caution',
    example: 'git checkout -b fix/header',
    relatedLessonSlug: '02-branches-as-pointers',
    playgroundCommand: 'git checkout main',
  },
  {
    id: 'merge',
    command: 'git merge',
    syntax: 'git merge <branch>',
    category: 'Branching',
    mentalModel:
      'Integrates another branch by fast-forwarding the pointer if linear, or creating a two-parent merge commit from their common ancestor.',
    safety: 'caution',
    example: 'git merge feat/checkout',
    relatedLessonSlug: '05-merge-conflict-anatomy',
    playgroundCommand: 'git merge feature',
  },
  {
    id: 'merge-no-ff',
    command: 'git merge --no-ff',
    syntax: 'git merge --no-ff <branch>',
    category: 'Branching',
    mentalModel:
      'Always creates an explicit merge commit even when fast-forward is possible, preserving feature-branch grouping in history.',
    safety: 'caution',
    example: 'git merge --no-ff feat/billing',
    relatedLessonSlug: '05-merge-conflict-anatomy',
    playgroundCommand: 'git merge --no-ff feature',
  },
  {
    id: 'tag',
    command: 'git tag',
    syntax: 'git tag [-a] <name> [<commit>]',
    category: 'Branching',
    mentalModel:
      'Pins an immutable bookmark (like v2.1.0) to a specific release commit so teams can always reference or reproduce shipped builds.',
    safety: 'safe',
    example: 'git tag -a v2.1.0 -m "Release 2.1.0"',
    relatedLessonSlug: '17-release-train-fix-forward',
    playgroundCommand: 'git tag',
  },

  // Day-to-Day (5)
  {
    id: 'commit-amend',
    command: 'git commit --amend',
    syntax: 'git commit --amend [-m "<message>"] [--no-edit]',
    category: 'Day-to-Day',
    mentalModel:
      'Replaces the tip commit with a brand-new commit object combining staged changes and the prior commit. Avoid after pushing to shared branches.',
    safety: 'rewrites-history',
    example: 'git commit --amend --no-edit',
    relatedLessonSlug: '03-amend-and-clean-commits',
    playgroundCommand: 'git commit --amend --no-edit',
  },
  {
    id: 'stash',
    command: 'git stash',
    syntax: 'git stash [push|pop|list]',
    category: 'Day-to-Day',
    mentalModel:
      'Parks unfinished Working Tree and Index changes on a temporary stack so you can switch context cleanly and restore them later.',
    safety: 'caution',
    example: 'git stash push -m "wip: sidebar"',
    relatedLessonSlug: '04-stash-context-switch',
    playgroundCommand: 'git stash list',
  },
  {
    id: 'reset',
    command: 'git reset --soft/--mixed/--hard',
    syntax: 'git reset --soft|--mixed|--hard <commit>',
    category: 'Day-to-Day',
    mentalModel:
      'Moves HEAD (and the branch pointer) to another commit: --soft keeps staged changes, --mixed unstages them, --hard wipes working edits too.',
    safety: 'rewrites-history',
    example: 'git reset --soft HEAD~1',
    relatedLessonSlug: '06-safe-undo-revert-vs-reset',
    playgroundCommand: 'git reset --soft HEAD~1',
  },
  {
    id: 'revert',
    command: 'git revert',
    syntax: 'git revert <commit>',
    category: 'Day-to-Day',
    mentalModel:
      'Creates a new forward commit containing the inverse diff of a past commit—the safe way to undo work already pushed to shared branches.',
    safety: 'caution',
    example: 'git revert HEAD',
    relatedLessonSlug: '06-safe-undo-revert-vs-reset',
    playgroundCommand: 'git revert HEAD',
  },
  {
    id: 'blame',
    command: 'git blame',
    syntax: 'git blame <file>',
    category: 'Day-to-Day',
    mentalModel:
      'Annotates every line in a file with the commit SHA, author, and timestamp that last touched it to trace intent and context.',
    safety: 'safe',
    example: 'git blame src/pricing.ts',
    playgroundCommand: 'git blame README.md',
  },

  // Remote (4)
  {
    id: 'fetch',
    command: 'git fetch',
    syntax: 'git fetch <remote>',
    category: 'Remote',
    mentalModel:
      'Downloads new commits and updates remote-tracking refs (origin/*) without modifying your Working Tree or local branch pointers.',
    safety: 'safe',
    example: 'git fetch origin',
    relatedLessonSlug: '07-remote-sync-rebase-force-with-lease',
    playgroundCommand: 'git fetch origin',
  },
  {
    id: 'pull-rebase',
    command: 'git pull --rebase',
    syntax: 'git pull --rebase <remote> <branch>',
    category: 'Remote',
    mentalModel:
      'Fetches upstream commits and replays your local unpushed commits cleanly on top, avoiding noisy diamond merge commits.',
    safety: 'caution',
    example: 'git pull --rebase origin main',
    relatedLessonSlug: '07-remote-sync-rebase-force-with-lease',
    playgroundCommand: 'git pull --rebase',
  },
  {
    id: 'push-force-with-lease',
    command: 'git push --force-with-lease',
    syntax: 'git push --force-with-lease <remote> <branch>',
    category: 'Remote',
    mentalModel:
      'Updates a rewritten remote branch only if origin still matches what you last fetched—preventing silent clobbering of teammates\' commits.',
    safety: 'caution',
    example: 'git push --force-with-lease origin feat/auth',
    relatedLessonSlug: '07-remote-sync-rebase-force-with-lease',
    playgroundCommand: 'git push --force-with-lease',
  },
  {
    id: 'push-force',
    command: 'git push --force',
    syntax: 'git push --force <remote> <branch>',
    category: 'Remote',
    mentalModel:
      'Unconditionally overwrites the remote branch pointer with your local commit SHA, wiping any teammate commits pushed since your last fetch.',
    safety: 'rewrites-history',
    example: 'git push --force origin feat/auth',
    relatedLessonSlug: '07-remote-sync-rebase-force-with-lease',
    playgroundCommand: 'git push --force',
  },

  // Advanced (6)
  {
    id: 'rebase',
    command: 'git rebase',
    syntax: 'git rebase <upstream>',
    category: 'Advanced',
    mentalModel:
      'Detaches your branch commits, fast-forwards to upstream, and replays each commit with fresh SHAs to produce a linear history.',
    safety: 'rewrites-history',
    example: 'git rebase main',
    relatedLessonSlug: '07-remote-sync-rebase-force-with-lease',
    playgroundCommand: 'git rebase main',
  },
  {
    id: 'rebase-interactive',
    command: 'git rebase -i',
    syntax: 'git rebase -i <base>',
    category: 'Advanced',
    mentalModel:
      'Opens an interactive todo plan letting you pick, reword, squash, fixup, reorder, or drop commits before opening a code review.',
    safety: 'rewrites-history',
    example: 'git rebase -i main',
    relatedLessonSlug: '08-interactive-rebase-squash',
    playgroundCommand: 'git rebase -i main',
  },
  {
    id: 'rebase-onto',
    command: 'git rebase --onto',
    syntax: 'git rebase --onto <newbase> <oldbase> <branch>',
    category: 'Advanced',
    mentalModel:
      'Surgically transplants only the commits between <oldbase> and <branch> onto <newbase>—essential for stacked CLs after a parent lands.',
    safety: 'rewrites-history',
    example: 'git rebase --onto main feat/part1 feat/part2',
    relatedLessonSlug: '09-surgical-rebase-onto',
  },
  {
    id: 'cherry-pick',
    command: 'git cherry-pick',
    syntax: 'git cherry-pick <commit>',
    category: 'Advanced',
    mentalModel:
      'Applies the diff introduced by a single existing commit onto your current HEAD as a new commit—ideal for hotfix backports.',
    safety: 'caution',
    example: 'git cherry-pick a1b2c3d',
    relatedLessonSlug: '10-cherry-pick-backport',
  },
  {
    id: 'reflog',
    command: 'git reflog',
    syntax: 'git reflog [show HEAD]',
    category: 'Advanced',
    mentalModel:
      'Local safety-net journal recording every position HEAD pointed to, letting you recover commits orphaned by reset or bad rebase.',
    safety: 'safe',
    example: 'git reflog -n 10',
    relatedLessonSlug: '11-reflog-time-travel-rescue',
    playgroundCommand: 'git reflog',
  },
  {
    id: 'bisect',
    command: 'git bisect',
    syntax: 'git bisect start | bad | good <ref>',
    category: 'Advanced',
    mentalModel:
      'Runs binary search across commit history in O(log n) steps to pinpoint the exact commit that introduced a regression.',
    safety: 'safe',
    example: 'git bisect start HEAD v1.0.0',
    relatedLessonSlug: '12-bisect-bug-hunt',
    playgroundCommand: 'git bisect start',
  },

  // Big Tech (5)
  {
    id: 'worktree',
    command: 'git worktree',
    syntax: 'git worktree add <path> <branch>',
    category: 'Big Tech',
    mentalModel:
      'Checks out multiple branches into separate folders sharing one .git object database so you can handle urgent hotfixes with zero stash churn.',
    safety: 'safe',
    example: 'git worktree add ../hotfix-wt hotfix/p0',
    relatedLessonSlug: '16-parallel-worktrees',
    playgroundCommand: 'git worktree list',
  },
  {
    id: 'sparse-checkout',
    command: 'git sparse-checkout',
    syntax: 'git sparse-checkout set <dir...>',
    category: 'Big Tech',
    mentalModel:
      'Materializes only the monorepo directories your team owns in the Working Tree, keeping status, IDE indexing, and builds fast.',
    safety: 'safe',
    example: 'git sparse-checkout set services/payments libs/ui',
  },
  {
    id: 'clone-blobless',
    command: 'git clone --filter=blob:none',
    syntax: 'git clone --filter=blob:none <repo-url>',
    category: 'Big Tech',
    mentalModel:
      'Blobless partial clone fetches full commit/tree history immediately and downloads file blobs lazily on demand—shrinking huge monorepo clones.',
    safety: 'safe',
    example: 'git clone --filter=blob:none https://github.com/org/monorepo.git',
  },
  {
    id: 'submodule-update',
    command: 'git submodule update',
    syntax: 'git submodule update --init --recursive',
    category: 'Big Tech',
    mentalModel:
      'Checks out the exact commit SHAs pinned by parent repo gitlinks inside nested repository dependencies.',
    safety: 'caution',
    example: 'git submodule update --init --recursive',
  },
  {
    id: 'commit-signed',
    command: 'git commit -S',
    syntax: 'git commit -S -m "<message>"',
    category: 'Big Tech',
    mentalModel:
      'Cryptographically signs the commit with your GPG or SSH key so supply-chain policies can verify commit authorship provenance.',
    safety: 'safe',
    example: 'git commit -S -m "chore(release): cut v3.0.0"',
  },
];

export function fuzzyScore(query: string, text: string): number {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return 1;

  const target = text.toLowerCase();
  if (!target) return 0;

  if (target === normalizedQuery) return 1000;
  if (target.startsWith(normalizedQuery)) {
    return 800 - Math.min(150, (target.length - normalizedQuery.length) * 0.5);
  }

  const substringIdx = target.indexOf(normalizedQuery);
  if (substringIdx !== -1) {
    const prevChar = target[substringIdx - 1];
    const atWordBoundary =
      substringIdx === 0 ||
      prevChar === ' ' ||
      prevChar === '-' ||
      prevChar === '/' ||
      prevChar === '_';
    return (atWordBoundary ? 600 : 450) - Math.min(120, substringIdx);
  }

  // Ordered subsequence scoring with consecutive and word-boundary bonuses
  let qIdx = 0;
  let score = 0;
  let prevMatchIdx = -2;

  for (let tIdx = 0; tIdx < target.length && qIdx < normalizedQuery.length; tIdx += 1) {
    if (target[tIdx] === normalizedQuery[qIdx]) {
      const prevChar = target[tIdx - 1];
      const atBoundary =
        tIdx === 0 ||
        prevChar === ' ' ||
        prevChar === '-' ||
        prevChar === '/' ||
        prevChar === '_';

      score += 12;
      if (tIdx === prevMatchIdx + 1) score += 16;
      if (atBoundary) score += 10;

      prevMatchIdx = tIdx;
      qIdx += 1;
    }
  }

  if (qIdx !== normalizedQuery.length) return 0;
  return Math.max(1, score - Math.min(40, target.length * 0.25));
}

export function searchCommands(query: string): CommandReferenceItem[] {
  const trimmed = query.trim();
  if (!trimmed) return [...COMMAND_REFERENCE];

  return COMMAND_REFERENCE.map((item) => {
    const score = Math.max(
      fuzzyScore(trimmed, item.command) * 3,
      fuzzyScore(trimmed, item.syntax) * 1.6,
      fuzzyScore(trimmed, item.category) * 1.25,
      fuzzyScore(trimmed, item.mentalModel) * 0.9,
      fuzzyScore(trimmed, item.example) * 0.5,
    );
    return { item, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}
