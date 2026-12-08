'use client';

import { useState } from 'react';
import Link from 'next/link';
import * as Dialog from '@radix-ui/react-dialog';
import type { StoneFacet } from '@/lib/catalogue';

export interface CollectionFilterState {
  stone: string;
  sort: string;
  price: string;
  inStock: boolean;
}

const PRICE_OPTIONS = [
  { value: '', label: 'Any Price' },
  { value: 'under-10k', label: 'Under Rs. 10,000' },
  { value: '10k-20k', label: 'Rs. 10,000 – 20,000' },
  { value: '20k-plus', label: 'Rs. 20,000+' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'best', label: 'Best Selling' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
];

export function buildCollectionHref(
  handle: string,
  state: Partial<CollectionFilterState> & { page?: number }
): string {
  const params = new URLSearchParams();
  if (state.stone) params.set('stone', state.stone);
  if (state.sort && state.sort !== 'newest') params.set('sort', state.sort);
  if (state.price) params.set('price', state.price);
  if (state.inStock) params.set('inStock', '1');
  if (state.page && state.page > 1) params.set('page', String(state.page));
  const qs = params.toString();
  return qs ? `/collections/${handle}?${qs}` : `/collections/${handle}`;
}

export default function CollectionFilters({
  handle,
  facets,
  state,
  total,
}: {
  handle: string;
  facets: StoneFacet[];
  state: CollectionFilterState;
  total: number;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const activeFilterCount =
    (state.stone ? 1 : 0) +
    (state.price ? 1 : 0) +
    (state.inStock ? 1 : 0) +
    (state.sort && state.sort !== 'newest' ? 1 : 0);

  const priceLabel = PRICE_OPTIONS.find((p) => p.value === state.price)?.label;
  const activeStoneLabel =
    facets.find((f) => f.key === state.stone)?.label ||
    (state.stone ? state.stone.charAt(0).toUpperCase() + state.stone.slice(1) : '');

  return (
    <div className="mt-6 pt-5 border-t border-line/60 space-y-3">
      {/* Compact Top Row: Quick scrollable stone chips + Filter & Sort Drawer trigger */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <Link
            href={buildCollectionHref(handle, { ...state, stone: '', page: 1 })}
            aria-current={!state.stone ? 'page' : undefined}
            className={`text-xs px-3.5 min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 transition-colors ${
              !state.stone
                ? 'bg-ink text-white font-semibold'
                : 'bg-ground text-ink-2 hover:text-ink border border-line'
            }`}
          >
            All Stones
          </Link>
          {facets.map((facet) => {
            const isActive = state.stone === facet.key;
            return (
              <Link
                key={facet.key}
                href={buildCollectionHref(handle, { ...state, stone: facet.key, page: 1 })}
                aria-current={isActive ? 'page' : undefined}
                className={`text-xs px-3.5 min-h-[44px] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-ink text-white font-semibold'
                    : 'bg-ground text-ink-2 hover:text-ink border border-line'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                    isActive ? 'border-white/60' : 'border-black/20'
                  }`}
                  style={{ backgroundColor: facet.color }}
                />
                {facet.label}
              </Link>
            );
          })}
        </div>

        {/* Right Controls: Desktop quick sort + Filter Sheet button */}
        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-xs">
            <span className="uppercase tracking-wider text-ink-2 mr-1">Sort:</span>
            {SORT_OPTIONS.map((opt) => (
              <Link
                key={opt.value}
                href={buildCollectionHref(handle, { ...state, sort: opt.value, page: 1 })}
                className={`px-2.5 min-h-[44px] inline-flex items-center whitespace-nowrap transition-colors ${
                  state.sort === opt.value
                    ? 'font-semibold text-ink underline underline-offset-4'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                {opt.label}
              </Link>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-4 border border-ink bg-white hover:bg-ground text-ink text-xs uppercase tracking-[0.14em] font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.6"
                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              />
            </svg>
            <span>Filter &amp; Sort</span>
            {activeFilterCount > 0 && (
              <span className="bg-ink text-white text-[11px] min-w-[20px] h-5 px-1.5 rounded-full inline-flex items-center justify-center font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Removable Active Filter Pills */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="uppercase tracking-wider text-ink-2">Active:</span>
          {state.stone && (
            <Link
              href={buildCollectionHref(handle, { ...state, stone: '', page: 1 })}
              className="min-h-[34px] px-3 inline-flex items-center gap-1.5 bg-ground border border-line hover:border-ink text-ink"
            >
              <span>Stone: {activeStoneLabel}</span>
              <span aria-hidden="true">✕</span>
            </Link>
          )}
          {state.price && priceLabel && (
            <Link
              href={buildCollectionHref(handle, { ...state, price: '', page: 1 })}
              className="min-h-[34px] px-3 inline-flex items-center gap-1.5 bg-ground border border-line hover:border-ink text-ink"
            >
              <span>{priceLabel}</span>
              <span aria-hidden="true">✕</span>
            </Link>
          )}
          {state.inStock && (
            <Link
              href={buildCollectionHref(handle, { ...state, inStock: false, page: 1 })}
              className="min-h-[34px] px-3 inline-flex items-center gap-1.5 bg-ground border border-line hover:border-ink text-ink"
            >
              <span>In Stock Only</span>
              <span aria-hidden="true">✕</span>
            </Link>
          )}
          {state.sort && state.sort !== 'newest' && (
            <Link
              href={buildCollectionHref(handle, { ...state, sort: 'newest', page: 1 })}
              className="min-h-[34px] px-3 inline-flex items-center gap-1.5 bg-ground border border-line hover:border-ink text-ink"
            >
              <span>{SORT_OPTIONS.find((s) => s.value === state.sort)?.label}</span>
              <span aria-hidden="true">✕</span>
            </Link>
          )}
          <Link
            href={`/collections/${handle}`}
            className="text-ink-2 hover:text-ink underline px-2 min-h-[34px] inline-flex items-center"
          >
            Reset all
          </Link>
        </div>
      )}

      {/* Velvet Filter & Sort Sheet (Bottom Sheet on Mobile, Side Drawer on Desktop) */}
      <Dialog.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] animate-fade-in" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 md:inset-y-0 md:left-auto md:right-0 z-50 w-full md:max-w-md max-h-[86dvh] md:max-h-none md:h-[100dvh] bg-white border-t md:border-t-0 md:border-l border-line flex flex-col shadow-2xl animate-sheet-up md:animate-sheet-right focus:outline-none"
          >
            <div className="p-4 sm:p-5 border-b border-line flex items-center justify-between shrink-0">
              <div>
                <Dialog.Title className="font-display text-2xl font-normal text-ink">
                  Filter &amp; Sort
                </Dialog.Title>
                <p className="text-xs text-ink-2">{total} matching pieces</p>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close filters"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink-2 hover:text-ink"
                >
                  ✕
                </button>
              </Dialog.Close>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Sort */}
              <div>
                <span className="text-xs uppercase tracking-[0.16em] font-semibold text-ink block mb-2.5">
                  Sort By
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {SORT_OPTIONS.map((opt) => {
                    const active = state.sort === opt.value;
                    return (
                      <Link
                        key={opt.value}
                        href={buildCollectionHref(handle, { ...state, sort: opt.value, page: 1 })}
                        onClick={() => setSheetOpen(false)}
                        className={`min-h-[44px] px-3 text-xs flex items-center justify-center text-center border transition-colors ${
                          active
                            ? 'bg-ink text-white border-ink font-semibold'
                            : 'bg-white text-ink border-line hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Price Range */}
              <div>
                <span className="text-xs uppercase tracking-[0.16em] font-semibold text-ink block mb-2.5">
                  Price Range (PKR)
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {PRICE_OPTIONS.map((opt) => {
                    const active = state.price === opt.value;
                    return (
                      <Link
                        key={opt.value || 'any'}
                        href={buildCollectionHref(handle, { ...state, price: opt.value, page: 1 })}
                        onClick={() => setSheetOpen(false)}
                        className={`min-h-[44px] px-3 text-xs flex items-center justify-center text-center border transition-colors ${
                          active
                            ? 'bg-ink text-white border-ink font-semibold'
                            : 'bg-white text-ink border-line hover:border-ink'
                        }`}
                      >
                        {opt.label}
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Availability */}
              <div>
                <span className="text-xs uppercase tracking-[0.16em] font-semibold text-ink block mb-2.5">
                  Availability
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={buildCollectionHref(handle, { ...state, inStock: false, page: 1 })}
                    onClick={() => setSheetOpen(false)}
                    className={`min-h-[44px] px-3 text-xs flex items-center justify-center border transition-colors ${
                      !state.inStock
                        ? 'bg-ink text-white border-ink font-semibold'
                        : 'bg-white text-ink border-line hover:border-ink'
                    }`}
                  >
                    All Pieces
                  </Link>
                  <Link
                    href={buildCollectionHref(handle, { ...state, inStock: true, page: 1 })}
                    onClick={() => setSheetOpen(false)}
                    className={`min-h-[44px] px-3 text-xs flex items-center justify-center border transition-colors ${
                      state.inStock
                        ? 'bg-ink text-white border-ink font-semibold'
                        : 'bg-white text-ink border-line hover:border-ink'
                    }`}
                  >
                    In Stock Only
                  </Link>
                </div>
              </div>

              {/* Natural Stones (Dynamic DB Facets) */}
              {facets.length > 0 && (
                <div>
                  <span className="text-xs uppercase tracking-[0.16em] font-semibold text-ink block mb-2.5">
                    Natural Gemstone
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={buildCollectionHref(handle, { ...state, stone: '', page: 1 })}
                      onClick={() => setSheetOpen(false)}
                      className={`min-h-[44px] px-3.5 text-xs inline-flex items-center border transition-colors ${
                        !state.stone
                          ? 'bg-ink text-white border-ink font-semibold'
                          : 'bg-ground text-ink border-line hover:border-ink'
                      }`}
                    >
                      All Stones
                    </Link>
                    {facets.map((facet) => {
                      const active = state.stone === facet.key;
                      return (
                        <Link
                          key={facet.key}
                          href={buildCollectionHref(handle, { ...state, stone: facet.key, page: 1 })}
                          onClick={() => setSheetOpen(false)}
                          className={`min-h-[44px] px-3.5 text-xs inline-flex items-center gap-2 border transition-colors ${
                            active
                              ? 'bg-ink text-white border-ink font-semibold'
                              : 'bg-ground text-ink border-line hover:border-ink'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-3 h-3 rounded-full border border-black/20"
                            style={{ backgroundColor: facet.color }}
                          />
                          <span>{facet.label}</span>
                          <span className={active ? 'text-neutral-300' : 'text-ink-2'}>
                            ({facet.count})
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-line bg-ground flex items-center justify-between gap-3 shrink-0">
              <Link
                href={`/collections/${handle}`}
                onClick={() => setSheetOpen(false)}
                className="min-h-[44px] px-4 border border-line bg-white text-xs uppercase tracking-wider font-medium text-ink inline-flex items-center justify-center hover:border-ink"
              >
                Clear All
              </Link>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="flex-1 min-h-[44px] bg-ink text-white text-xs uppercase tracking-[0.16em] font-semibold hover:bg-neutral-800 transition-colors"
                >
                  Show {total} Pieces
                </button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
