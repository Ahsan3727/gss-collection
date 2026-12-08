'use client';

import { useCallback, useEffect, useState } from 'react';

const WISHLIST_KEY = 'gss_wishlist';
const WISHLIST_EVENT = 'gss:wishlist-change';

export function readWishlistHandles(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WISHLIST_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.map((item) => String(item).trim()).filter(Boolean)));
  } catch {
    return [];
  }
}

export function writeWishlistHandles(handles: string[]): string[] {
  const unique = Array.from(new Set(handles.map((item) => String(item).trim()).filter(Boolean)));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(unique));
      window.dispatchEvent(new Event(WISHLIST_EVENT));
    } catch {
      // ignore storage quota / private mode failures
    }
  }
  return unique;
}

export function useWishlist() {
  const [handles, setHandles] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      setHandles(readWishlistHandles());
      setHydrated(true);
    };
    sync();

    const onStorage = (e: StorageEvent) => {
      if (e.key === WISHLIST_KEY) sync();
    };
    window.addEventListener(WISHLIST_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(WISHLIST_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback((handle: string): boolean => {
    const clean = handle.trim();
    if (!clean) return false;
    const current = readWishlistHandles();
    const exists = current.includes(clean);
    const next = exists ? current.filter((h) => h !== clean) : [...current, clean];
    writeWishlistHandles(next);
    setHandles(next);
    return !exists;
  }, []);

  const isSaved = useCallback(
    (handle: string) => handles.includes(handle.trim()),
    [handles]
  );

  return {
    handles,
    count: handles.length,
    hydrated,
    isSaved,
    toggle,
  };
}
