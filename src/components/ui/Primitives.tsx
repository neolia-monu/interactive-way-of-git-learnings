import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type Tone = 'neutral' | 'main' | 'cobalt' | 'ochre' | 'plum' | 'danger';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

const BADGE_TONES: Record<Tone, string> = {
  neutral: 'bg-stone text-slate border-line',
  main: 'bg-git-main-soft text-git-main border-git-main/25',
  cobalt: 'bg-git-cobalt-soft text-git-cobalt border-git-cobalt/25',
  ochre: 'bg-git-ochre-soft text-git-ochre border-git-ochre/25',
  plum: 'bg-git-plum-soft text-git-plum border-git-plum/25',
  danger: 'bg-git-danger-soft text-git-danger border-git-danger/25',
};

export type BadgeProps = {
  children: ReactNode;
  tone?: Tone;
  size?: 'sm' | 'md';
  title?: string;
  className?: string;
};

export function Badge({ children, tone = 'neutral', size = 'sm', title, className }: BadgeProps) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap transition-colors',
        size === 'sm' ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-1 text-xs leading-4',
        BADGE_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const BUTTON_VARIANTS: Record<'primary' | 'secondary' | 'ghost' | 'danger', string> = {
  primary: 'bg-ink text-surface border-ink hover:bg-ink/90 focus-visible:ring-ink/30',
  secondary: 'bg-surface text-ink border-line hover:bg-stone focus-visible:ring-slate/30',
  ghost: 'bg-transparent text-slate border-transparent hover:bg-stone hover:text-ink focus-visible:ring-slate/30',
  danger: 'bg-git-danger-soft text-git-danger border-git-danger/30 hover:bg-git-danger/10 focus-visible:ring-git-danger/30',
};

const BUTTON_TONE_PRIMARY: Partial<Record<Tone, string>> = {
  main: 'bg-git-main text-surface border-git-main hover:bg-git-main/90 focus-visible:ring-git-main/30',
  cobalt: 'bg-git-cobalt text-surface border-git-cobalt hover:bg-git-cobalt/90 focus-visible:ring-git-cobalt/30',
  ochre: 'bg-git-ochre text-surface border-git-ochre hover:bg-git-ochre/90 focus-visible:ring-git-ochre/30',
  plum: 'bg-git-plum text-surface border-git-plum hover:bg-git-plum/90 focus-visible:ring-git-plum/30',
  danger: 'bg-git-danger text-surface border-git-danger hover:bg-git-danger/90 focus-visible:ring-git-danger/30',
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  tone?: Tone;
};

export function Button({
  variant = 'secondary',
  size = 'md',
  tone,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  const toneClass = variant === 'primary' && tone ? BUTTON_TONE_PRIMARY[tone] : undefined;
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas',
        'disabled:opacity-45 disabled:pointer-events-none cursor-pointer',
        size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm',
        toneClass ?? BUTTON_VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

const CARD_TONES: Record<Tone, string> = {
  neutral: 'bg-surface border-line',
  main: 'bg-surface border-git-main/30',
  cobalt: 'bg-surface border-git-cobalt/30',
  ochre: 'bg-surface border-git-ochre/30',
  plum: 'bg-surface border-git-plum/30',
  danger: 'bg-surface border-git-danger/30',
};

const CARD_PADDING = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export type CardProps = {
  children: ReactNode;
  tone?: Tone;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
};

export function Card({ children, tone = 'neutral', padding = 'md', className }: CardProps) {
  return (
    <div className={cx('rounded-xl border shadow-[0_1px_2px_rgba(24,24,27,0.04)]', CARD_TONES[tone], CARD_PADDING[padding], className)}>
      {children}
    </div>
  );
}

export type SectionHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
};

export function SectionHeader({ eyebrow, title, description, actions, className }: SectionHeaderProps) {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[11px] font-semibold tracking-[0.08em] uppercase text-muted">{eyebrow}</p>
        ) : null}
        <h2 className="text-lg font-semibold tracking-tight text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-slate">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const CALLOUT_TONES: Record<Tone, string> = {
  neutral: 'bg-stone/70 border-line text-ink',
  main: 'bg-git-main-soft border-git-main/25 text-ink',
  cobalt: 'bg-git-cobalt-soft border-git-cobalt/25 text-ink',
  ochre: 'bg-git-ochre-soft border-git-ochre/25 text-ink',
  plum: 'bg-git-plum-soft border-git-plum/25 text-ink',
  danger: 'bg-git-danger-soft border-git-danger/25 text-ink',
};

const CALLOUT_TITLE_TONES: Record<Tone, string> = {
  neutral: 'text-ink',
  main: 'text-git-main',
  cobalt: 'text-git-cobalt',
  ochre: 'text-git-ochre',
  plum: 'text-git-plum',
  danger: 'text-git-danger',
};

export type CalloutProps = {
  title?: string;
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function Callout({ title, tone = 'neutral', icon, children, className }: CalloutProps) {
  return (
    <div className={cx('flex gap-3 rounded-xl border px-3.5 py-3 text-sm leading-relaxed', CALLOUT_TONES[tone], className)}>
      {icon ? <div className={cx('mt-0.5 shrink-0', CALLOUT_TITLE_TONES[tone])}>{icon}</div> : null}
      <div className="min-w-0 flex-1">
        {title ? <p className={cx('mb-0.5 text-xs font-semibold tracking-wide uppercase', CALLOUT_TITLE_TONES[tone])}>{title}</p> : null}
        <div className="text-slate">{children}</div>
      </div>
    </div>
  );
}
