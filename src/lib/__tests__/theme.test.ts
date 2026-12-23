import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  getSystemTheme,
  loadTheme,
  saveTheme,
  toThemeColor,
} from '../theme';

function mockMatchMedia(prefersDark: boolean) {
  const fn = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' ? prefersDark : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: fn,
  });
  return fn;
}

describe('theme utilities', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('uses gitatlas.theme as the storage key', () => {
    expect(THEME_STORAGE_KEY).toBe('gitatlas.theme');
  });

  it('detects OS color scheme preference via matchMedia', () => {
    mockMatchMedia(false);
    expect(getSystemTheme()).toBe('light');

    mockMatchMedia(true);
    expect(getSystemTheme()).toBe('dark');
  });

  it('falls back to light when matchMedia is unavailable or throws', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: undefined,
    });
    expect(getSystemTheme()).toBe('light');

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: () => {
        throw new Error('not supported');
      },
    });
    expect(getSystemTheme()).toBe('light');
  });

  it('defaults to OS preference when no valid theme is stored', () => {
    mockMatchMedia(false);
    expect(loadTheme()).toBe('light');

    mockMatchMedia(true);
    expect(loadTheme()).toBe('dark');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(loadTheme()).toBe('dark');
  });

  it('prioritizes stored theme over OS preference', () => {
    mockMatchMedia(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    expect(loadTheme()).toBe('light');

    mockMatchMedia(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(loadTheme()).toBe('dark');
  });

  it('handles localStorage errors safely in loadTheme and saveTheme', () => {
    mockMatchMedia(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    expect(loadTheme()).toBe('dark');

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    expect(() => saveTheme('light')).not.toThrow();
  });

  it('persists theme choice in localStorage', () => {
    saveTheme('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    saveTheme('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('toggles html.dark class and data-theme attribute in applyTheme', () => {
    applyTheme('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    applyTheme('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('maps engine lane and soft hex colors to CSS custom properties', () => {
    expect(toThemeColor('#2D6A4F')).toBe('var(--color-git-main)');
    expect(toThemeColor('#2563eb')).toBe('var(--color-git-cobalt)');
    expect(toThemeColor('#B45309')).toBe('var(--color-git-ochre)');
    expect(toThemeColor('#7C3AED')).toBe('var(--color-git-plum)');
    expect(toThemeColor('#C2410C')).toBe('var(--color-git-danger)');
    expect(toThemeColor('#52525B')).toBe('var(--color-slate)');
    expect(toThemeColor('#ECFDF5')).toBe('var(--color-git-main-soft)');
    expect(toThemeColor('#EFF6FF')).toBe('var(--color-git-cobalt-soft)');
    expect(toThemeColor('#FFFBEB')).toBe('var(--color-git-ochre-soft)');
    expect(toThemeColor('#F5F3FF')).toBe('var(--color-git-plum-soft)');
    expect(toThemeColor('#FEF2F2')).toBe('var(--color-git-danger-soft)');
    expect(toThemeColor('#123456')).toBe('#123456');
  });
});
