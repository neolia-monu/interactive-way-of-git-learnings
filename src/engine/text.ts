/** Line-based text helpers: LCS diff, three-way text merge, unified diff. Pure functions. */

export function splitLines(text: string): string[] {
  if (text === '') return [];
  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  return body.split('\n');
}

export function joinLines(lines: string[], trailingNewline: boolean): string {
  if (lines.length === 0) return '';
  return lines.join('\n') + (trailingNewline ? '\n' : '');
}

/** Longest common subsequence as ascending [indexInA, indexInB] pairs. */
export function lcsPairs(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    const row = table[i] as number[];
    const below = table[i + 1] as number[];
    for (let j = m - 1; j >= 0; j -= 1) {
      row[j] = a[i] === b[j] ? (below[j + 1] as number) + 1 : Math.max(below[j] as number, row[j + 1] as number);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (((table[i + 1] as number[])[j] as number) >= ((table[i] as number[])[j + 1] as number)) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return pairs;
}

/** Replaces base[start, end) with `lines`. */
export type Hunk = { start: number; end: number; lines: string[] };

export function diffHunks(base: string[], other: string[]): Hunk[] {
  const hunks: Hunk[] = [];
  let pi = 0;
  let pj = 0;
  const boundaries: Array<[number, number]> = [...lcsPairs(base, other), [base.length, other.length]];
  for (const [i, j] of boundaries) {
    if (i > pi || j > pj) hunks.push({ start: pi, end: i, lines: other.slice(pj, j) });
    pi = i + 1;
    pj = j + 1;
  }
  return hunks;
}

const sameLines = (a: string[], b: string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i]);

/** Three-way merge of text. Returns null when the two sides edit overlapping regions. */
export function mergeText(base: string, ours: string, theirs: string): string | null {
  const baseLines = splitLines(base);
  const ourHunks = diffHunks(baseLines, splitLines(ours));
  const theirHunks = diffHunks(baseLines, splitLines(theirs));

  for (const a of ourHunks) {
    for (const b of theirHunks) {
      const identical = a.start === b.start && a.end === b.end && sameLines(a.lines, b.lines);
      if (identical) continue;
      const overlap = (a.start < b.end && b.start < a.end) || a.start === b.start;
      if (overlap) return null;
    }
  }

  const merged: Hunk[] = [...ourHunks];
  for (const b of theirHunks) {
    const duplicate = ourHunks.some((a) => a.start === b.start && a.end === b.end && sameLines(a.lines, b.lines));
    if (!duplicate) merged.push(b);
  }
  merged.sort((x, y) => x.start - y.start || x.end - y.end);

  const out: string[] = [];
  let pos = 0;
  for (const hunk of merged) {
    out.push(...baseLines.slice(pos, hunk.start), ...hunk.lines);
    pos = hunk.end;
  }
  out.push(...baseLines.slice(pos));
  return joinLines(out, ours.endsWith('\n') || theirs.endsWith('\n'));
}

export type DiffOp = { kind: ' ' | '-' | '+'; line: string };

export function diffOps(a: string[], b: string[]): DiffOp[] {
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  for (const [pi, pj] of [...lcsPairs(a, b), [a.length, b.length] as [number, number]]) {
    while (i < pi) ops.push({ kind: '-', line: a[i++] as string });
    while (j < pj) ops.push({ kind: '+', line: b[j++] as string });
    if (pi < a.length) ops.push({ kind: ' ', line: a[pi] as string });
    i = pi + 1;
    j = pj + 1;
  }
  return ops;
}

/** Simplified single-hunk unified diff for one file (undefined = file absent on that side). */
export function unifiedDiff(path: string, before: string | undefined, after: string | undefined): string[] {
  if (before === after) return [];
  const a = splitLines(before ?? '');
  const b = splitLines(after ?? '');
  const lines = [`diff --git a/${path} b/${path}`];
  if (before === undefined) lines.push('new file mode 100644');
  if (after === undefined) lines.push('deleted file mode 100644');
  lines.push(before === undefined ? '--- /dev/null' : `--- a/${path}`);
  lines.push(after === undefined ? '+++ /dev/null' : `+++ b/${path}`);
  lines.push(`@@ -${a.length === 0 ? '0,0' : `1,${a.length}`} +${b.length === 0 ? '0,0' : `1,${b.length}`} @@`);
  for (const op of diffOps(a, b)) lines.push(`${op.kind}${op.line}`);
  return lines;
}
