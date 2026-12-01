/**
 * Tiny cache in the browser's localStorage, so repeating a search (or a demo) is instant
 * and we don't ask the free servers for the same thing twice.
 * Entries expire after `maxAgeMs`. If storage is blocked or full, caching is simply skipped.
 */
const PREFIX = 'halfway:';

export function readCache<T>(key: string, maxAgeMs: number): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const { savedAt, value } = JSON.parse(raw) as { savedAt: number; value: T };
    if (Date.now() - savedAt > maxAgeMs) return undefined;
    return value;
  } catch {
    return undefined;
  }
}

export function writeCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    /* storage full or blocked: skip */
  }
}

export const DAY = 24 * 60 * 60 * 1000;
