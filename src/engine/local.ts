/** Everyday commands: status, add, restore, commit, log, diff, blame, stash, tag, branch, switch/checkout, reset, reflog, touch/edit. */
import { extractMessages, isFlag } from './parser';
import {
  ancestors,
  checkoutTree,
  createCommit,
  currentBranchName,
  describeRef,
  done,
  fail,
  finalize,
  formatDate,
  hardResetTree,
  headCommitId,
  headFiles,
  indexFiles,
  pushReflog,
  recomputeStatuses,
  requireHead,
  resolveRef,
  setHeadCommit,
  shortId,
  sortByOrder,
  tryResolveRef,
  joinBoth,
  type HandlerResult,
} from './core';
import { lcsPairs, splitLines, unifiedDiff } from './text';
import type { GitRepoState } from './types';

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ------------------------------------------------------------------- status */

function aheadBehind(state: GitRepoState, branch: string): { ahead: number; behind: number; remote: string } | null {
  const remote = `origin/${branch}`;
  const local = state.branches[branch];
  const tracking = state.remoteBranches[remote];
  if (!local || !tracking) return null;
  const localSet = ancestors(state, local);
  const remoteSet = ancestors(state, tracking);
  return {
    ahead: [...localSet].filter((id) => !remoteSet.has(id)).length,
    behind: [...remoteSet].filter((id) => !localSet.has(id)).length,
    remote,
  };
}

export function status(state: GitRepoState): HandlerResult {
  const lines: string[] = [];
  const branch = currentBranchName(state);
  const head = headCommitId(state);
  lines.push(branch ? `On branch ${branch}` : `HEAD detached at ${head ? shortId(head) : '?'}`);
  if (branch) {
    const ab = aheadBehind(state, branch);
    if (ab) {
      if (ab.ahead === 0 && ab.behind === 0) lines.push(`Your branch is up to date with '${ab.remote}'.`);
      else if (ab.behind === 0) lines.push(`Your branch is ahead of '${ab.remote}' by ${plural(ab.ahead, 'commit')}.`);
      else if (ab.ahead === 0) {
        lines.push(`Your branch is behind '${ab.remote}' by ${plural(ab.behind, 'commit')}, and can be fast-forwarded.`);
      } else {
        lines.push(
          `Your branch and '${ab.remote}' have diverged,`,
          `and have ${ab.ahead} and ${ab.behind} different commits each, respectively.`,
        );
      }
    }
  }
  const conflictPaths = Object.keys(state.conflicts).sort();
  if (conflictPaths.length > 0) {
    lines.push('', 'You have unmerged paths.', '  (fix conflicts and run "git commit")', '', 'Unmerged paths:');
    for (const path of conflictPaths) lines.push(`\tboth modified:   ${path}`);
  } else if (state.mergeInProgress) {
    lines.push('', 'All conflicts fixed but you are still merging.', '  (use "git commit" to conclude merge)');
  }

  const base = headFiles(state);
  const stagedPaths = Object.keys(state.stagingArea).sort();
  if (stagedPaths.length > 0) {
    lines.push('', 'Changes to be committed:', '  (use "git restore --staged <file>..." to unstage)');
    for (const path of stagedPaths) lines.push(`\t${base[path] === undefined ? 'new file:   ' : 'modified:   '}${path}`);
  }
  const unstaged: string[] = [];
  const untracked: string[] = [];
  for (const path of Object.keys(state.workingTree).sort()) {
    if (state.conflicts[path]) continue;
    const file = state.workingTree[path];
    if (!file) continue;
    const tracked = state.stagingArea[path] ?? base[path];
    if (tracked === undefined) untracked.push(path);
    else if (file.content !== tracked) unstaged.push(path);
  }
  if (unstaged.length > 0) {
    lines.push('', 'Changes not staged for commit:', '  (use "git add <file>..." to update what will be committed)');
    for (const path of unstaged) lines.push(`\tmodified:   ${path}`);
  }
  if (untracked.length > 0) {
    lines.push('', 'Untracked files:', '  (use "git add <file>..." to include in what will be committed)');
    for (const path of untracked) lines.push(`\t${path}`);
  }
  if (stagedPaths.length === 0 && unstaged.length === 0 && untracked.length === 0 && conflictPaths.length === 0) {
    lines.push('', 'nothing to commit, working tree clean');
  } else if (stagedPaths.length === 0 && conflictPaths.length === 0) {
    lines.push(
      '',
      unstaged.length > 0
        ? 'no changes added to commit (use "git add" and/or "git commit -a")'
        : 'nothing added to commit but untracked files present (use "git add" to track)',
    );
  }
  return done(lines, 'info', branch ? `On branch ${branch}` : 'Detached HEAD status');
}

/* ------------------------------------------------------------ add / restore */

function expandPaths(state: GitRepoState, specs: string[]): string[] {
  const all = Object.keys(state.workingTree);
  const out = new Set<string>();
  for (const spec of specs) {
    if (spec === '.' || spec === './') {
      all.forEach((p) => out.add(p));
      continue;
    }
    const dir = spec.endsWith('/') ? spec : `${spec}/`;
    const matches = all.filter((p) => p === spec || p.startsWith(dir));
    if (matches.length === 0) return fail(`fatal: pathspec '${spec}' did not match any files`);
    matches.forEach((p) => out.add(p));
  }
  return [...out].sort();
}

function stagePath(state: GitRepoState, path: string): boolean {
  const file = state.workingTree[path];
  if (!file) return false;
  const head = headFiles(state);
  if (state.conflicts[path]) {
    delete state.conflicts[path];
    state.stagingArea[path] = file.content;
    return true;
  }
  const before = state.stagingArea[path];
  if (file.content === head[path]) delete state.stagingArea[path];
  else state.stagingArea[path] = file.content;
  return before !== state.stagingArea[path];
}

export function add(state: GitRepoState, args: string[]): HandlerResult {
  const specs = args.filter((a) => !isFlag(a));
  const all = args.includes('-A') || args.includes('--all') || args.includes('-u');
  if (specs.length === 0 && !all) fail('Nothing specified, nothing added.\nhint: Maybe you wanted to say "git add ."?');
  const paths = expandPaths(state, specs.length > 0 ? specs : ['.']);
  let changed = 0;
  for (const path of paths) if (stagePath(state, path)) changed += 1;
  recomputeStatuses(state);
  return done([], 'stage', changed === 0 ? 'Nothing new to stage' : `Staged ${plural(changed, 'file')}`);
}

export function restore(state: GitRepoState, args: string[]): HandlerResult {
  const stagedOnly = args.includes('--staged') || args.includes('-S');
  const worktreeToo = args.includes('--worktree') || args.includes('-W');
  const specs = args.filter((a) => !isFlag(a));
  if (specs.length === 0) fail('fatal: you must specify path(s) to restore');
  const head = headFiles(state);
  const known = new Set([...Object.keys(state.workingTree), ...Object.keys(state.stagingArea), ...Object.keys(head)]);
  const paths: string[] = [];
  for (const spec of specs) {
    if (spec === '.') paths.push(...known);
    else if (known.has(spec)) paths.push(spec);
    else fail(`error: pathspec '${spec}' did not match any file(s) known to git`);
  }
  for (const path of paths) {
    if (stagedOnly) {
      delete state.stagingArea[path];
      if (worktreeToo && head[path] !== undefined) state.workingTree[path] = { content: head[path] as string, status: 'clean' };
      continue;
    }
    if (state.conflicts[path]) fail(`error: path '${path}' is unmerged`);
    const source = state.stagingArea[path] ?? head[path];
    if (source === undefined) {
      if (specs.includes('.')) continue;
      fail(`error: pathspec '${path}' did not match any file(s) known to git`);
    }
    state.workingTree[path] = { content: source as string, status: 'clean' };
  }
  recomputeStatuses(state);
  return done([], 'stage', stagedOnly ? 'Unstaged changes' : 'Restored files from the index');
}

/* ------------------------------------------------------------------- commit */

export function commit(state: GitRepoState, args: string[]): HandlerResult {
  const amend = args.includes('--amend');
  let all = false;
  const cleaned: string[] = [];
  for (const arg of args) {
    if (arg === '-a' || arg === '--all') all = true;
    else if (arg === '-am') {
      all = true;
      cleaned.push('-m');
    } else if (arg !== '--amend' && arg !== '--no-edit') cleaned.push(arg);
  }
  const { messages } = extractMessages(cleaned);
  const message = messages.join('\n\n');

  if (Object.keys(state.conflicts).length > 0) {
    fail('error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use "git add <file>" to mark resolution.');
  }
  if (all) {
    const head = headFiles(state);
    for (const [path, file] of Object.entries(state.workingTree)) {
      const tracked = state.stagingArea[path] ?? head[path];
      if (tracked !== undefined && file.content !== tracked) state.stagingArea[path] = file.content;
    }
  }
  const headId = headCommitId(state);
  const branch = currentBranchName(state) ?? 'detached HEAD';

  if (amend) {
    if (!headId) fail('fatal: You have nothing to amend.');
    const old = state.commits[headId as string];
    if (!old) return fail('fatal: You have nothing to amend.');
    const node = createCommit(state, {
      parentIds: old.parentIds,
      message: message || old.message,
      author: old.author,
      files: { ...old.files, ...state.stagingArea },
      isBuggy: old.isBuggy,
    });
    setHeadCommit(state, node.id);
    state.stagingArea = {};
    pushReflog(state, 'commit (amend)', node.message.split('\n')[0] as string);
    recomputeStatuses(state);
    return done(
      [`[${branch} ${node.id}] ${node.message.split('\n')[0]}`, ' Date: amended'],
      'commit',
      `Amended HEAD into ${node.id}`,
      { affectedCommitIds: [node.id, old.id], affectedRef: branch },
    );
  }

  const merging = state.mergeInProgress;
  if (Object.keys(state.stagingArea).length === 0 && !merging) {
    const head = headFiles(state);
    const dirty = Object.entries(state.workingTree).some(([p, f]) => head[p] !== undefined && f.content !== head[p]);
    const untracked = Object.keys(state.workingTree).some((p) => head[p] === undefined);
    fail(
      dirty
        ? 'no changes added to commit (use "git add" and/or "git commit -a")\nnothing to commit'
        : untracked
          ? 'nothing added to commit but untracked files present (use "git add" to track)\nnothing to commit'
          : 'nothing to commit, working tree clean',
    );
  }
  let finalMessage = message;
  if (!finalMessage) {
    if (merging) {
      const remoteLike = merging.sourceBranch.includes('/') && state.remoteBranches[merging.sourceBranch] !== undefined;
      finalMessage = remoteLike
        ? `Merge remote-tracking branch '${merging.sourceBranch}'`
        : `Merge branch '${merging.sourceBranch}'`;
    } else fail('Aborting commit due to empty commit message.\nhint: use git commit -m "<message>"');
  }
  const files = { ...headFiles(state), ...state.stagingArea };
  const changedCount = Object.keys(state.stagingArea).length;
  const parents = headId ? [headId] : [];
  if (merging) parents.push(merging.sourceCommitId);
  const node = createCommit(state, { parentIds: parents, message: finalMessage, files });
  setHeadCommit(state, node.id);
  state.stagingArea = {};
  delete state.mergeInProgress;
  pushReflog(state, merging ? 'commit (merge)' : 'commit', finalMessage.split('\n')[0] as string);
  recomputeStatuses(state);
  return done(
    [`[${branch} ${node.id}] ${finalMessage.split('\n')[0]}`, ` ${plural(changedCount, 'file')} changed`],
    'commit',
    `Committed ${node.id}: ${finalMessage.split('\n')[0]}`,
    { affectedCommitIds: [node.id], affectedRef: branch },
  );
}

/* ---------------------------------------------------------------------- log */

function decorations(state: GitRepoState): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const add = (id: string, label: string) => map.set(id, [...(map.get(id) ?? []), label]);
  const head = headCommitId(state);
  const current = currentBranchName(state);
  for (const [name, id] of Object.entries(state.branches).sort()) {
    if (name === current) continue;
    add(id, name);
  }
  for (const [name, id] of Object.entries(state.remoteBranches).sort()) add(id, name);
  for (const [name, tag] of Object.entries(state.tags).sort()) add(tag.commitId, `tag: ${name}`);
  if (head) {
    const existing = map.get(head) ?? [];
    map.set(head, [current ? `HEAD -> ${current}` : 'HEAD', ...existing]);
  }
  return map;
}

export function log(state: GitRepoState, args: string[]): HandlerResult {
  let oneline = false;
  let limit = Infinity;
  let all = false;
  const refs: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] as string;
    if (arg === '--oneline') oneline = true;
    else if (arg === '--all') all = true;
    else if (arg === '-n' || arg === '--max-count') {
      limit = Number(args[i + 1]);
      i += 1;
    } else if (/^-\d+$/.test(arg)) limit = Number(arg.slice(1));
    else if (arg.startsWith('--max-count=')) limit = Number(arg.slice('--max-count='.length));
    else if (!isFlag(arg)) refs.push(arg);
  }
  const roots: string[] = [];
  if (all) roots.push(...Object.values(state.branches), ...Object.values(state.remoteBranches));
  if (refs.length > 0) roots.push(...refs.map((r) => resolveRef(state, r)));
  else {
    const head = headCommitId(state);
    if (head) roots.push(head);
  }
  const included = new Set<string>();
  for (const root of roots) for (const id of ancestors(state, root)) included.add(id);
  const ordered = sortByOrder(state, included).reverse().slice(0, Number.isFinite(limit) ? limit : undefined);
  const deco = decorations(state);
  const lines: string[] = [];
  for (const id of ordered) {
    const node = state.commits[id];
    if (!node) continue;
    const labels = deco.get(id);
    const suffix = labels && labels.length > 0 ? ` (${labels.join(', ')})` : '';
    if (oneline) {
      lines.push(`${id}${suffix} ${node.message.split('\n')[0]}`);
      continue;
    }
    lines.push(`commit ${id}${suffix}`);
    if (node.parentIds.length > 1) lines.push(`Merge: ${node.parentIds.map(shortId).join(' ')}`);
    lines.push(`Author: ${node.author}`, `Date:   ${formatDate(node.timestamp)}`, '');
    for (const line of node.message.split('\n')) lines.push(`    ${line}`);
    lines.push('');
  }
  return done(lines, 'info', `Showing ${plural(ordered.length, 'commit')}`, { affectedCommitIds: ordered });
}

export function reflog(state: GitRepoState): HandlerResult {
  const lines = state.reflog.map(
    (entry) => `${shortId(entry.commitId)} HEAD@{${entry.index}}: ${entry.action}: ${entry.message}`,
  );
  return done(lines, 'info', `Reflog has ${plural(state.reflog.length, 'entry')}`);
}

/* --------------------------------------------------------------------- diff */

export function diff(state: GitRepoState, args: string[]): HandlerResult {
  const staged = args.includes('--staged') || args.includes('--cached');
  const positional = args.filter((a) => !isFlag(a));
  const refs = positional.filter((a) => tryResolveRef(state, a) !== null && !state.workingTree[a]);
  const pathspecs = positional.filter((a) => !refs.includes(a));
  const lines: string[] = [];
  const wanted = (path: string) => pathspecs.length === 0 || pathspecs.some((p) => path === p || path.startsWith(`${p}/`));

  if (refs.length >= 1) {
    const a = state.commits[resolveRef(state, refs[0] as string)]?.files ?? {};
    const b = refs[1] ? (state.commits[resolveRef(state, refs[1])]?.files ?? {}) : indexFiles(state);
    for (const path of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (wanted(path)) lines.push(...unifiedDiff(path, a[path], b[path]));
    }
  } else if (staged) {
    const head = headFiles(state);
    for (const path of Object.keys(state.stagingArea).sort()) {
      if (wanted(path)) lines.push(...unifiedDiff(path, head[path], state.stagingArea[path]));
    }
  } else {
    const head = headFiles(state);
    for (const path of Object.keys(state.workingTree).sort()) {
      const tracked = state.stagingArea[path] ?? head[path];
      const file = state.workingTree[path];
      if (tracked === undefined || !file || state.conflicts[path] || !wanted(path)) continue;
      lines.push(...unifiedDiff(path, tracked, file.content));
    }
  }
  return done(lines, 'info', lines.length === 0 ? 'No differences' : `Diff with ${plural(lines.filter((l) => l.startsWith('diff --git')).length, 'file')}`);
}

/* -------------------------------------------------------------------- blame */

type BlameLine = { id: string | null; line: string };

function blameAt(state: GitRepoState, commitId: string, path: string): BlameLine[] {
  const node = state.commits[commitId];
  const content = node?.files[path];
  if (!node || content === undefined) return [];
  const lines = splitLines(content);
  const fresh: BlameLine[] = lines.map((line) => ({ id: commitId, line }));
  const parentId = node.parentIds[0];
  const parentContent = parentId ? state.commits[parentId]?.files[path] : undefined;
  if (!parentId || parentContent === undefined) return fresh;
  const parentBlame = blameAt(state, parentId, path);
  for (const [i, j] of lcsPairs(parentBlame.map((b) => b.line), lines)) {
    fresh[j] = { id: (parentBlame[i] as BlameLine).id, line: lines[j] as string };
  }
  return fresh;
}

export function blame(state: GitRepoState, args: string[]): HandlerResult {
  const path = args.find((a) => !isFlag(a));
  if (!path) fail('usage: git blame <file>');
  const headId = headCommitId(state);
  const inHead = headId ? state.commits[headId]?.files[path as string] : undefined;
  if (headId === null || inHead === undefined) fail(`fatal: no such path '${path}' in HEAD`);
  let lines = blameAt(state, headId as string, path as string);
  const working = state.workingTree[path as string];
  if (working && working.content !== inHead) {
    const nextLines = splitLines(working.content);
    const mapped: BlameLine[] = nextLines.map((line) => ({ id: null, line }));
    for (const [i, j] of lcsPairs(lines.map((l) => l.line), nextLines)) {
      mapped[j] = { id: (lines[i] as BlameLine).id, line: nextLines[j] as string };
    }
    lines = mapped;
  }
  const out = lines.map((entry, i) => {
    const node = entry.id ? state.commits[entry.id] : undefined;
    const label = node ? `${node.author} ${formatDate(node.timestamp).slice(0, 10)}` : 'Not Committed Yet';
    return `${entry.id ?? '0000000'} (${label} ${i + 1}) ${entry.line}`;
  });
  return done(out, 'info', `Blame for ${path}`, { affectedCommitIds: [...new Set(lines.map((l) => l.id).filter((x): x is string => !!x))] });
}

/* -------------------------------------------------------------------- stash */

export function stash(state: GitRepoState, args: string[]): HandlerResult {
  const first = args[0];
  const sub = first && !isFlag(first) ? first : 'push';
  const rest = first && !isFlag(first) ? args.slice(1) : args;

  if (sub === 'list') {
    return done(state.stash.map((s) => `${s.id}: ${s.message}`), 'info', `${plural(state.stash.length, 'stash entry')}`.replace('entrys', 'entries'));
  }
  if (sub === 'clear') {
    state.stash = [];
    return done([], 'stash', 'Cleared all stash entries');
  }
  if (sub === 'push' || sub === 'save') {
    if (Object.keys(state.conflicts).length > 0) fail('error: could not write index (unresolved conflicts)');
    const { messages, rest: others } = extractMessages(rest);
    const includeUntracked = others.includes('-u') || others.includes('--include-untracked');
    const head = headFiles(state);
    const files: Record<string, string> = {};
    for (const [path, file] of Object.entries(state.workingTree)) {
      const staged = state.stagingArea[path];
      if (staged !== undefined) files[path] = file.content;
      else if (head[path] !== undefined && file.content !== head[path]) files[path] = file.content;
      else if (head[path] === undefined && includeUntracked) files[path] = file.content;
    }
    if (Object.keys(files).length === 0) fail('No local changes to save');
    const headId = requireHead(state);
    const branch = currentBranchName(state) ?? '(no branch)';
    const summary = describeRef(state, headId);
    const message = messages.length > 0 ? `On ${branch}: ${messages.join(' ')}` : `WIP on ${branch}: ${summary}`;
    state.stash.unshift({ id: 'stash@{0}', message, branch, files });
    for (const path of Object.keys(files)) {
      if (head[path] === undefined) delete state.workingTree[path];
      else state.workingTree[path] = { content: head[path] as string, status: 'clean' };
    }
    state.stagingArea = {};
    return done(
      [`Saved working directory and index state ${message}`],
      'stash',
      `Stashed ${plural(Object.keys(files).length, 'file')}`,
      { affectedRef: 'stash@{0}' },
    );
  }
  if (sub === 'pop' || sub === 'apply' || sub === 'drop') {
    if (state.stash.length === 0) fail('No stash entries found.');
    const spec = rest.find((a) => !isFlag(a));
    const match = spec ? /^stash@\{(\d+)\}$/.exec(spec) : null;
    const index = match ? Number(match[1]) : 0;
    const entry = state.stash[index];
    if (!entry) return fail(`error: ${spec ?? 'stash@{0}'} is not a valid reference`);
    if (sub !== 'drop') {
      const head = headFiles(state);
      const blockers = Object.keys(entry.files).filter((path) => {
        const current = state.workingTree[path];
        return current && current.content !== entry.files[path] && current.content !== head[path];
      });
      if (blockers.length > 0) {
        fail(`error: Your local changes to the following files would be overwritten by merge:\n\t${blockers.join('\n\t')}\nPlease commit your changes or stash them before you merge.`);
      }
      for (const [path, content] of Object.entries(entry.files)) {
        state.workingTree[path] = { content, status: 'modified' };
        if (head[path] === undefined) state.stagingArea[path] = content;
      }
    }
    if (sub !== 'apply') state.stash.splice(index, 1);
    recomputeStatuses(state);
    const verb = sub === 'pop' ? 'Popped' : sub === 'apply' ? 'Applied' : 'Dropped';
    return done([`${verb} ${entry.id}`], 'stash', `${verb} ${entry.id}`, { affectedRef: entry.id });
  }
  return fail(`error: unknown subcommand: ${sub}`);
}

/* ---------------------------------------------------------------------- tag */

export function tag(state: GitRepoState, args: string[]): HandlerResult {
  const { messages, rest } = extractMessages(args);
  const flags = rest.filter(isFlag);
  const positional = rest.filter((a) => !isFlag(a));
  if (flags.includes('-d') || flags.includes('--delete')) {
    for (const name of positional) {
      if (!state.tags[name]) fail(`error: tag '${name}' not found.`);
      delete state.tags[name];
    }
    return done([`Deleted tag ${positional.join(', ')}`], 'tag', `Deleted tag ${positional.join(', ')}`);
  }
  const [name, target] = positional;
  if (!name || flags.includes('-l') || flags.includes('--list')) {
    return done(Object.keys(state.tags).sort(), 'info', `${plural(Object.keys(state.tags).length, 'tag')}`);
  }
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) fail(`fatal: '${name}' is not a valid tag name.`);
  if (state.tags[name]) fail(`fatal: tag '${name}' already exists`);
  const commitId = target ? resolveRef(state, target) : requireHead(state);
  const annotated = flags.includes('-a') || messages.length > 0;
  state.tags[name] = annotated ? { commitId, message: messages.join('\n\n') || name } : { commitId };
  return done([], 'tag', `Tagged ${shortId(commitId)} as ${name}`, { affectedCommitIds: [commitId], affectedRef: name });
}

/* ------------------------------------------------------------------- branch */

export function isValidBranchName(name: string): boolean {
  return (
    /^[A-Za-z0-9._/-]+$/.test(name) &&
    !name.startsWith('-') &&
    !name.startsWith('/') &&
    !name.endsWith('/') &&
    !name.endsWith('.lock') &&
    !name.includes('..') &&
    !name.includes('//')
  );
}

export function worktreeUsing(state: GitRepoState, branch: string): { path: string } | undefined {
  if (state.head.type === 'branch' && state.head.ref === branch) {
    return { path: state.worktrees.find((w) => w.isMain)?.path ?? '.' };
  }
  return state.worktrees.find((w) => !w.isMain && w.branch === branch);
}

export function branch(state: GitRepoState, args: string[]): HandlerResult {
  const flags = args.filter(isFlag);
  const names = args.filter((a) => !isFlag(a));
  const remove = flags.includes('-d') || flags.includes('--delete');
  const forceRemove = flags.includes('-D');

  if (remove || forceRemove) {
    if (names.length === 0) fail('fatal: branch name required');
    const headId = headCommitId(state);
    const lines: string[] = [];
    for (const name of names) {
      const tip = state.branches[name];
      if (!tip) return fail(`error: branch '${name}' not found.`);
      const used = worktreeUsing(state, name);
      if (used) fail(`error: Cannot delete branch '${name}' checked out at '${used.path}'`);
      if (!forceRemove && (!headId || !ancestors(state, headId).has(tip))) {
        fail(`error: the branch '${name}' is not fully merged.\nIf you are sure you want to delete it, run 'git branch -D ${name}'.`);
      }
      delete state.branches[name];
      lines.push(`Deleted branch ${name} (was ${shortId(tip)}).`);
    }
    return done(lines, 'branch', `Deleted branch ${names.join(', ')}`, { affectedRef: names[0] });
  }
  if (flags.includes('-m') || flags.includes('-M')) {
    const newName = names[names.length - 1];
    const oldName = names.length > 1 ? (names[0] as string) : (currentBranchName(state) ?? '');
    if (!newName || !oldName || !state.branches[oldName]) fail(`error: refname refs/heads/${oldName} not found`);
    if (!isValidBranchName(newName as string)) fail(`fatal: '${newName}' is not a valid branch name`);
    if (state.branches[newName as string]) fail(`fatal: a branch named '${newName}' already exists`);
    state.branches[newName as string] = state.branches[oldName] as string;
    delete state.branches[oldName];
    if (state.head.type === 'branch' && state.head.ref === oldName) state.head = { type: 'branch', ref: newName as string };
    for (const wt of state.worktrees) if (wt.branch === oldName) wt.branch = newName as string;
    return done([], 'branch', `Renamed ${oldName} to ${newName}`, { affectedRef: newName });
  }
  if (names.length === 0) {
    const lines: string[] = [];
    const current = currentBranchName(state);
    const showLocal = !flags.includes('-r');
    const showRemote = flags.includes('-r') || flags.includes('-a');
    if (showLocal) {
      if (!current) lines.push(`* (HEAD detached at ${shortId(headCommitId(state) ?? '')})`);
      for (const name of Object.keys(state.branches).sort()) {
        const linked = worktreeUsing(state, name);
        lines.push(`${name === current ? '*' : linked ? '+' : ' '} ${name}`);
      }
    }
    if (showRemote) for (const name of Object.keys(state.remoteBranches).sort()) lines.push(`  ${name}`);
    return done(lines, 'info', `${plural(lines.length, 'branch')}`.replace('branchs', 'branches'));
  }
  const [name, start] = names as [string, string | undefined];
  if (!isValidBranchName(name)) fail(`fatal: '${name}' is not a valid branch name`);
  if (state.branches[name]) fail(`fatal: a branch named '${name}' already exists`);
  const tip = start ? (tryResolveRef(state, start) ?? fail(`fatal: not a valid object name: '${start}'`)) : requireHead(state);
  state.branches[name] = tip;
  return done([], 'branch', `Created branch ${name} at ${shortId(tip)}`, { affectedCommitIds: [tip], affectedRef: name });
}

/* ------------------------------------------------------- switch / checkout */

export function moveToBranch(state: GitRepoState, name: string, targetId: string, created: boolean): HandlerResult {
  const from = currentBranchName(state) ?? shortId(headCommitId(state) ?? '');
  checkoutTree(state, targetId);
  state.head = { type: 'branch', ref: name };
  pushReflog(state, 'checkout', `moving from ${from} to ${name}`);
  recomputeStatuses(state);
  return done(
    [created ? `Switched to a new branch '${name}'` : `Switched to branch '${name}'`],
    'checkout',
    created ? `Created and switched to ${name}` : `Switched to ${name}`,
    { affectedCommitIds: [targetId], affectedRef: name },
  );
}

export function detachTo(state: GitRepoState, targetId: string): HandlerResult {
  const from = currentBranchName(state) ?? shortId(headCommitId(state) ?? '');
  checkoutTree(state, targetId);
  state.head = { type: 'detached', commitId: targetId };
  pushReflog(state, 'checkout', `moving from ${from} to ${shortId(targetId)}`);
  recomputeStatuses(state);
  return done(
    [
      "Note: switching to '" + shortId(targetId) + "'.",
      'You are in a detached HEAD state: commits made here are not on any branch.',
      `HEAD is now at ${describeRef(state, targetId)}`,
    ],
    'checkout',
    `Detached HEAD at ${shortId(targetId)}`,
    { affectedCommitIds: [targetId] },
  );
}

function switchTo(state: GitRepoState, name: string): HandlerResult {
  const local = state.branches[name];
  if (local) {
    if (state.head.type === 'branch' && state.head.ref === name) {
      return done([`Already on '${name}'`], 'checkout', `Already on ${name}`, { affectedRef: name });
    }
    const used = worktreeUsing(state, name);
    if (used) fail(`fatal: '${name}' is already used by worktree at '${used.path}'`);
    return moveToBranch(state, name, local, false);
  }
  const remoteTip = state.remoteBranches[`origin/${name}`];
  if (remoteTip) {
    state.branches[name] = remoteTip;
    const result = moveToBranch(state, name, remoteTip, true);
    result.output = [`branch '${name}' set up to track 'origin/${name}'.`, ...result.output];
    return result;
  }
  return fail(`fatal: invalid reference: ${name}`);
}

function createAndSwitch(state: GitRepoState, name: string, start: string | undefined, force: boolean): HandlerResult {
  if (!isValidBranchName(name)) fail(`fatal: '${name}' is not a valid branch name`);
  if (state.branches[name] && !force) fail(`fatal: a branch named '${name}' already exists`);
  const targetId = start ? resolveRef(state, start) : requireHead(state);
  state.branches[name] = targetId;
  return moveToBranch(state, name, targetId, true);
}

export function switchCommand(state: GitRepoState, args: string[]): HandlerResult {
  const create = args.includes('-c') || args.includes('--create');
  const force = args.includes('-C') || args.includes('--force-create');
  const detach = args.includes('-d') || args.includes('--detach');
  const names = args.filter((a) => !isFlag(a));
  if (create || force) {
    const [name, start] = names;
    if (!name) return fail('fatal: missing branch name; try -c');
    return createAndSwitch(state, name, start, force);
  }
  const [target] = names;
  if (!target) return fail('fatal: missing branch or commit argument');
  if (detach) return detachTo(state, resolveRef(state, target));
  if (!state.branches[target] && !state.remoteBranches[`origin/${target}`] && tryResolveRef(state, target)) {
    return fail(`fatal: a branch is expected, got '${target}'\nhint: use "git switch --detach ${target}" to detach HEAD at that commit.`);
  }
  return switchTo(state, target);
}

export function checkout(state: GitRepoState, args: string[]): HandlerResult {
  const dashDash = args.indexOf('--');
  if (dashDash >= 0) {
    const files = args.slice(dashDash + 1);
    if (files.length === 0) fail('fatal: you must specify path(s) to restore');
    return restore(state, files);
  }
  const createIdx = args.findIndex((a) => a === '-b' || a === '-B');
  if (createIdx >= 0) {
    const [name, start] = args.slice(createIdx + 1).filter((a) => !isFlag(a));
    if (!name) return fail('fatal: switch `b\' requires a value');
    return createAndSwitch(state, name, start, args[createIdx] === '-B');
  }
  const detach = args.includes('--detach') || args.includes('-d');
  const target = args.find((a) => !isFlag(a));
  if (!target) return fail('fatal: you must specify a branch or commit');
  if (detach) return detachTo(state, resolveRef(state, target));
  if (state.branches[target] || state.remoteBranches[`origin/${target}`]) return switchTo(state, target);
  const id = tryResolveRef(state, target);
  if (id) return detachTo(state, id);
  if (state.workingTree[target]) return restore(state, [target]);
  return fail(`error: pathspec '${target}' did not match any file(s) known to git`);
}

/* -------------------------------------------------------------------- reset */

export function reset(state: GitRepoState, args: string[]): HandlerResult {
  const mode = args.includes('--hard') ? 'hard' : args.includes('--soft') ? 'soft' : 'mixed';
  const positional = args.filter((a) => !isFlag(a));
  const [first, ...others] = positional;

  const unstage = (paths: string[]) => {
    for (const path of paths) delete state.stagingArea[path];
    recomputeStatuses(state);
    return done(['Unstaged changes after reset:', ...paths.map((p) => `M\t${p}`)], 'stage', `Unstaged ${plural(paths.length, 'file')}`);
  };
  if (first && tryResolveRef(state, first) === null && (state.workingTree[first] || state.stagingArea[first])) {
    return unstage(positional);
  }
  if (first === 'HEAD' && others.length > 0 && mode === 'mixed') return unstage(others);

  const spec = first ?? 'HEAD';
  const targetId = resolveRef(state, spec);
  const oldIndex = indexFiles(state);
  const target = state.commits[targetId]?.files ?? {};
  setHeadCommit(state, targetId);
  if (mode === 'hard') {
    // head already moved; tracked files of the *old* index must still be recognised as tracked.
    const tracked = oldIndex;
    const next: GitRepoState['workingTree'] = {};
    for (const [path, content] of Object.entries(target)) next[path] = { content, status: 'clean' };
    for (const [path, file] of Object.entries(state.workingTree)) {
      if (tracked[path] === undefined && !state.conflicts[path] && target[path] === undefined) {
        next[path] = { content: file.content, status: 'untracked' };
      }
    }
    state.workingTree = next;
    state.stagingArea = {};
    state.conflicts = {};
    delete state.mergeInProgress;
  } else {
    const staging: Record<string, string> = {};
    if (mode === 'soft') {
      for (const [path, content] of Object.entries(oldIndex)) if (target[path] !== content) staging[path] = content;
    }
    state.stagingArea = staging;
    state.conflicts = {};
    delete state.mergeInProgress;
    for (const [path, content] of Object.entries(staging)) {
      state.workingTree[path] = { content: state.workingTree[path]?.content ?? content, status: 'staged' };
    }
  }
  pushReflog(state, 'reset', `moving to ${spec}`);
  recomputeStatuses(state);
  return done(
    mode === 'hard' ? [`HEAD is now at ${describeRef(state, targetId)}`] : [],
    'reset',
    `Reset (${mode}) to ${shortId(targetId)}`,
    { affectedCommitIds: [targetId], affectedRef: currentBranchName(state) ?? 'HEAD' },
  );
}

/* ------------------------------------------------------ touch / edit / resolve */

export function touch(state: GitRepoState, args: string[]): HandlerResult {
  const paths = args.filter((a) => !isFlag(a));
  if (paths.length === 0) fail('usage: touch <file>');
  for (const path of paths) {
    if (!state.workingTree[path]) state.workingTree[path] = { content: '', status: 'untracked' };
  }
  recomputeStatuses(state);
  return done([], 'info', `Created ${paths.join(', ')}`);
}

export function edit(state: GitRepoState, args: string[]): HandlerResult {
  const [path, ...rest] = args;
  if (!path) fail('usage: edit <file> "<content>"');
  if (rest.length === 0) fail('usage: edit <file> "<content>"');
  const content = rest.join(' ').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  state.workingTree[path as string] = { content, status: 'modified' };
  recomputeStatuses(state);
  return done([], 'info', `Edited ${path}`);
}

export type ResolveChoice = 'ours' | 'theirs' | 'both';

export function applyResolution(state: GitRepoState, path: string, choice: ResolveChoice): HandlerResult {
  const conflict = state.conflicts[path];
  if (!conflict) return fail(`error: '${path}' has no conflict to resolve`);
  const content =
    choice === 'ours' ? conflict.oursContent : choice === 'theirs' ? conflict.theirsContent : joinBoth(conflict.oursContent, conflict.theirsContent);
  delete state.conflicts[path];
  state.workingTree[path] = { content, status: 'staged' };
  state.stagingArea[path] = content;
  recomputeStatuses(state);
  const remaining = Object.keys(state.conflicts).length;
  return done(
    [
      `Resolved ${path} using ${choice}.`,
      remaining > 0 ? `${plural(remaining, 'conflict')} remaining.` : 'All conflicts resolved; run "git commit" to finish.',
    ],
    'conflict',
    `Resolved ${path} (${choice})`,
    { affectedRef: path },
  );
}

export function resolveCommand(state: GitRepoState, args: string[]): HandlerResult {
  const path = args.find((a) => !isFlag(a));
  const choice: ResolveChoice | null = args.includes('--ours') ? 'ours' : args.includes('--theirs') ? 'theirs' : args.includes('--both') ? 'both' : null;
  if (!path || !choice) return fail('usage: git resolve <file> --ours|--theirs|--both');
  return applyResolution(state, path, choice);
}

export { finalize, hardResetTree };
