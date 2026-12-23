export const COMPLETED_LESSONS_KEY = 'gitatlas.completedLessons';
export const COMPLETED_STORIES_KEY = 'gitatlas.completedStories';
export const COMPLETED_DRILLS_KEY = 'gitatlas.completedDrills';
export const COMPLETED_MONOREPO_KEY = 'gitatlas.completedMonorepo';

export function loadStringList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function saveStringList(key: string, items: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota or restricted-environment errors gracefully.
  }
}
