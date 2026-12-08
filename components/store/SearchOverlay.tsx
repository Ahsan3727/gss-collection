'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { formatMoney } from '@/lib/money';
import { applyDealPrice, type DealBadgeInfo } from '@/lib/deals-shared';

interface SuggestItem {
  id: string;
  handle: string;
  title: string;
  base: number;
  compareAt?: number;
  photo: string;
  stones: string[];
  dealInfo?: DealBadgeInfo | null;
}

const POPULAR_STONES = [
  { label: 'Emerald', query: 'emerald' },
  { label: 'Garnet', query: 'garnet' },
  { label: 'Turquoise', query: 'turquoise' },
  { label: 'Ruby', query: 'ruby' },
  { label: 'Sapphire', query: 'sapphire' },
  { label: 'Navratna', query: 'navratna' },
];

export default function SearchOverlay({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SuggestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setSearched(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?mode=suggest&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error('Search failed');
        const data = (await res.json()) as { results?: SuggestItem[] };
        setResults(Array.isArray(data.results) ? data.results : []);
        setSearched(true);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setResults([]);
          setSearched(true);
        }
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    onOpenChange(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 top-0 z-50 bg-white border-b border-line shadow-2xl max-h-[88dvh] flex flex-col animate-fade-in focus:outline-none"
        >
          <div className="max-w-site w-full mx-auto px-4 md:px-6 py-4 md:py-6 flex flex-col gap-4 overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-xs uppercase tracking-[0.2em] font-semibold text-ink-2">
                Search GSS Collection
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close search"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-2 hover:text-ink transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
              <div className="relative flex-1">
                <svg
                  className="w-5 h-5 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.6"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search 925 rings, emerald, ruby, turquoise, bracelets..."
                  aria-label="Search jewellery catalogue"
                  className="w-full min-h-[48px] pl-11 pr-10 bg-ground border border-line focus:border-ink focus:bg-white text-sm md:text-base text-ink placeholder:text-ink-3 outline-none transition-colors"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-ink-2 hover:text-ink"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="bg-ink text-white text-xs uppercase tracking-[0.16em] font-medium px-5 min-h-[48px] shrink-0 hover:bg-neutral-800 transition-colors"
              >
                Search
              </button>
            </form>

            {/* Popular quick chips when input is short */}
            {query.trim().length < 2 && (
              <div className="pt-1 pb-2">
                <span className="text-xs uppercase tracking-[0.14em] text-ink-2 font-medium block mb-2.5">
                  Popular Natural Stones
                </span>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_STONES.map((stone) => (
                    <button
                      key={stone.query}
                      type="button"
                      onClick={() => setQuery(stone.label)}
                      className="min-h-[40px] px-3.5 text-xs uppercase tracking-wider border border-line bg-white hover:border-ink hover:bg-ground text-ink transition-colors"
                    >
                      {stone.label}
                    </button>
                  ))}
                  <Link
                    href="/deals"
                    onClick={() => onOpenChange(false)}
                    className="min-h-[40px] px-3.5 inline-flex items-center text-xs uppercase tracking-wider border border-ink bg-ink text-white hover:bg-neutral-800 transition-colors"
                  >
                    Today&apos;s Daily Deal
                  </Link>
                </div>
              </div>
            )}

            {/* Loading skeletons */}
            {loading && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 py-2" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex gap-3 p-2.5 border border-line">
                    <div className="w-16 h-16 shrink-0 skeleton-shimmer" />
                    <div className="flex-1 space-y-2 py-1">
                      <div className="h-3.5 w-3/4 skeleton-shimmer" />
                      <div className="h-3 w-1/3 skeleton-shimmer" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Live results */}
            {!loading && results.length > 0 && (
              <div className="space-y-3 pb-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {results.map((item) => {
                    const dealPricing = item.dealInfo
                      ? applyDealPrice(item.base, item.compareAt, item.dealInfo)
                      : null;
                    const effectivePrice =
                      dealPricing && dealPricing.savings > 0 ? dealPricing.price : item.base;
                    const hasDealDiscount = Boolean(dealPricing && dealPricing.savings > 0);
                    return (
                      <Link
                        key={item.id || item.handle}
                        href={`/products/${item.handle}`}
                        onClick={() => onOpenChange(false)}
                        className="group flex gap-3 p-2.5 border border-line hover:border-ink bg-white transition-colors items-center"
                      >
                        <div className="relative w-16 h-16 shrink-0 bg-ground overflow-hidden border border-line">
                          {item.photo ? (
                            <Image
                              src={item.photo}
                              alt={item.title}
                              fill
                              sizes="64px"
                              className="object-cover group-hover:scale-105 transition-transform duration-500 ease-luxury"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-ink-3">
                              GSS
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-ink line-clamp-1 group-hover:underline">
                            {item.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs font-semibold text-ink">
                              {formatMoney(effectivePrice)}
                            </span>
                            {hasDealDiscount && (
                              <span className="text-xs text-ink-3 line-through">
                                {formatMoney(item.base)}
                              </span>
                            )}
                          </div>
                          {item.stones.length > 0 && (
                            <p className="text-xs text-ink-2 capitalize truncate mt-0.5">
                              {item.stones.slice(0, 3).join(' · ')}
                            </p>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
                <div className="pt-2 border-t border-line flex justify-end">
                  <Link
                    href={`/search?q=${encodeURIComponent(query.trim())}`}
                    onClick={() => onOpenChange(false)}
                    className="text-xs uppercase tracking-[0.16em] font-semibold text-ink hover:underline min-h-[40px] inline-flex items-center"
                  >
                    View all results for &ldquo;{query.trim()}&rdquo; →
                  </Link>
                </div>
              </div>
            )}

            {!loading && searched && results.length === 0 && (
              <div className="py-6 text-center border border-line bg-ground">
                <p className="text-sm font-medium text-ink mb-1">
                  No jewellery matched &ldquo;{query.trim()}&rdquo;
                </p>
                <p className="text-xs text-ink-2">
                  Try searching by stone name (emerald, garnet, turquoise, ruby) or browse{' '}
                  <Link
                    href="/collections/all"
                    onClick={() => onOpenChange(false)}
                    className="underline text-ink font-medium"
                  >
                    All Jewellery
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
