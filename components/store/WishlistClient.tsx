'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ProductCard from '@/components/store/ProductCard';
import { useWishlist } from '@/lib/wishlist';
import type { ProductRecord } from '@/lib/types';

export default function WishlistClient() {
  const { handles, hydrated } = useWishlist();
  const [items, setItems] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const handlesKey = handles.join(',');

  useEffect(() => {
    if (!hydrated) return;
    if (handles.length === 0) {
      setItems([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetch(`/api/products?handles=${encodeURIComponent(handlesKey)}`)
      .then((res) => res.json())
      .then((data: { products?: ProductRecord[] }) => {
        if (!cancelled) {
          setItems(data.products || []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, handlesKey, handles.length]);

  // Keep removed handles immediately filtered out even before refetch finishes
  const visibleItems = items.filter((item) => handles.includes(item.handle));

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-10 md:py-16">
      <div className="border-b border-line pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-2 text-center md:text-left">
        <div>
          <span className="text-xs font-semibold tracking-[0.2em] uppercase text-ink-2 block mb-2">
            Saved Jewellery
          </span>
          <h1 className="font-display text-3xl md:text-5xl text-ink font-normal">
            My Wishlist
          </h1>
        </div>
        {visibleItems.length > 0 && (
          <p className="text-xs uppercase tracking-[0.16em] text-ink-2">
            {visibleItems.length} saved {visibleItems.length === 1 ? 'piece' : 'pieces'}
          </p>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-8" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-square w-full skeleton-shimmer" />
              <div className="h-4 w-3/4 skeleton-shimmer" />
              <div className="h-3.5 w-1/3 skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : visibleItems.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-8">
          {visibleItems.map((prod) => (
            <ProductCard key={prod.id || prod.handle} product={prod} />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center max-w-md mx-auto">
          <p className="font-display text-2xl text-ink mb-2">Your wishlist is empty</p>
          <p className="text-sm text-ink-2 mb-8 leading-relaxed">
            Tap the heart on any 925 silver ring or natural gemstone as you explore to save it here.
          </p>
          <Link
            href="/collections/all"
            className="btn-sheen inline-flex items-center justify-center bg-ink text-white text-xs uppercase tracking-[0.2em] px-8 min-h-[48px] font-medium hover:bg-neutral-800 transition"
          >
            Explore Jewellery
          </Link>
        </div>
      )}
    </div>
  );
}
