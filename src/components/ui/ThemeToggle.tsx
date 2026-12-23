import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../../lib/theme';
import { cx } from './Primitives';

export type ThemeToggleProps = {
  theme: Theme;
  onToggle: () => void;
  className?: string;
};

export function ThemeToggle({ theme, onToggle, className }: ThemeToggleProps) {
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cx(
        'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface text-slate transition-colors',
        'hover:bg-stone hover:text-ink',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-slate/30 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas',
        className,
      )}
    >
      {isDark ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
