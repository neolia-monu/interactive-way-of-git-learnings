export const THEME_STORAGE_KEY = 'gitatlas.theme';

export type Theme = 'light' | 'dark';

const THEME_COLOR_MAP: Record<string, string> = {
  '#2d6a4f': 'var(--color-git-main)',
  '#ecfdf5': 'var(--color-git-main-soft)',
  '#2563eb': 'var(--color-git-cobalt)',
  '#eff6ff': 'var(--color-git-cobalt-soft)',
  '#b45309': 'var(--color-git-ochre)',
  '#fffbeb': 'var(--color-git-ochre-soft)',
  '#7c3aed': 'var(--color-git-plum)',
  '#f5f3ff': 'var(--color-git-plum-soft)',
  '#c2410c': 'var(--color-git-danger)',
  '#fef2f2': 'var(--color-git-danger-soft)',
  '#52525b': 'var(--color-slate)',
  '#71717a': 'var(--color-muted)',
  '#18181b': 'var(--color-ink)',
  '#e4e4e7': 'var(--color-line)',
  '#f3f1ec': 'var(--color-stone)',
  '#faf9f6': 'var(--color-canvas)',
  '#ffffff': 'var(--color-surface)',
};

export function toThemeColor(hex: string): string {
  return THEME_COLOR_MAP[hex.trim().toLowerCase()] ?? hex;
}

export function getSystemTheme(): Theme {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
  } catch {
    // Ignore unsupported matchMedia environments gracefully.
  }
  return 'light';
}

export function loadTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Ignore storage access errors and fall back to OS preference.
  }
  return getSystemTheme();
}

export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or restricted-environment errors gracefully.
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.setAttribute('data-theme', theme);
}
