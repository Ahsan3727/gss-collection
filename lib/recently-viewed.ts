'use client';

const RECENT_KEY = 'gss_recently_viewed';
const MAX_RECENT = 8;

export function readRecentlyViewed(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((h) => String(h).trim()).filter(Boolean).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(handle: string): void {
  const clean = handle.trim();
  if (!clean || typeof window === 'undefined') return;
  try {
    const existing = readRecentlyViewed().filter((h) => h !== clean);
    const next = [clean, ...existing].slice(0, MAX_RECENT);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore private browsing / storage quota errors
  }
}
