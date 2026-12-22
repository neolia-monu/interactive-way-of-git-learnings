/** Tiny shell-like tokenizer + command parser for the sandbox terminal. */

export type ParsedCommand = {
  /** `git`, `touch` or `edit` (lowercased). */
  program: string;
  /** First positional word after `git` (e.g. `commit`), or '' for touch/edit. */
  subcommand: string;
  /** Everything after the subcommand. */
  args: string[];
};

/**
 * Splits on whitespace honouring single and double quotes. Inside double quotes
 * `\"` and `\\` are unescaped; other backslash sequences (like `\n`) are kept
 * verbatim so `edit` can interpret them later.
 */
export function tokenize(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inToken = false;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charAt(i);
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (quote === '"' && ch === '\\' && (input[i + 1] === '"' || input[i + 1] === '\\')) {
        current += input.charAt(i + 1);
        i += 1;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      inToken = true;
    } else if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
    } else {
      current += ch;
      inToken = true;
    }
  }
  if (inToken) tokens.push(current);
  return tokens;
}

export function parseCommand(raw: string): ParsedCommand | null {
  const tokens = tokenize(raw);
  const first = tokens[0];
  if (!first) return null;
  const program = first.toLowerCase();
  if (program === 'git') {
    return { program, subcommand: tokens[1] ?? '', args: tokens.slice(2) };
  }
  return { program, subcommand: '', args: tokens.slice(1) };
}

/** Pulls `-m <msg>` / `-m<msg>` / `--message=<msg>` values out of an argument list. */
export function extractMessages(args: string[]): { messages: string[]; rest: string[] } {
  const messages: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] as string;
    if (arg === '-m' || arg === '--message') {
      const value = args[i + 1];
      if (value !== undefined) messages.push(value);
      i += 1;
    } else if (arg.startsWith('--message=')) {
      messages.push(arg.slice('--message='.length));
    } else {
      rest.push(arg);
    }
  }
  return { messages, rest };
}

export function isFlag(arg: string): boolean {
  return arg.startsWith('-') && arg.length > 1;
}
