import { Fragment } from 'react';

export type InlineCodeTextProps = {
  text: string;
  className?: string;
};

const INLINE_CODE_CLASS =
  'rounded border border-line/80 bg-stone px-1 py-0.5 font-mono text-[0.88em] text-ink';

const INLINE_CODE_PATTERN = /(`[^`]+`)/g;

export function InlineCodeText({ text, className }: InlineCodeTextProps) {
  const parts = text.split(INLINE_CODE_PATTERN);
  const content = parts.map((part, index) => {
    if (part.length >= 3 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={`${index}-${part}`} className={INLINE_CODE_CLASS}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={`${index}-${part}`}>{part}</Fragment>;
  });

  if (className) {
    return <span className={className}>{content}</span>;
  }

  return <>{content}</>;
}
