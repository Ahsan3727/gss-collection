'use client';

import { useEffect, useState } from 'react';
import ProductCard from '@/components/store/ProductCard';
import { readRecentlyViewed } from '@/lib/recently-viewed';
import type { ProductRecord } from '@/lib/types';

export default function RecentlyViewed({
  excludeHandle,
}: {
  excludeHandle?: string;
}) {
  const [products, setProducts] = useState<ProductRecord[]>([]);

  useEffect(() => {
    const handles = readRecentlyViewed()
      .filter((h) => h !== excludeHandle)
      .slice(0, 4);
    if (handles.length === 0) return;

    let cancelled = false;
    fetch(`/api/products?handles=${encodeURIComponent(handles.join(','))}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { products?: ProductRecord[] } | null) => {
        if (cancelled || !data?.products) return;
        // Preserve most-recently-viewed order
        const map = new Map(data.products.map((p) => [p.handle, p]));
        const ordered = handles
          .map((h) => map.get(h))
          .filter((p): p is ProductRecord => Boolean(p));
        setProducts(ordered);
      })
      .catch(() => {
        // Silent optional enhancement
      });

    return () => {
      cancelled = true;
    };
  }, [excludeHandle]);

  if (products.length === 0) return null;

  return (
    <section
      aria-label="Recently viewed pieces"
      className="mt-16 pt-10 border-t border-line"
    >
      <div className="mb-6">
        <span className="text-xs uppercase tracking-[0.18em] text-ink-2 font-medium block mb-1">
          Continue Exploring
        </span>
        <h2 className="font-display text-2xl md:text-3xl text-ink font-normal">
          Recently Viewed
        </h2>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-6">
        {products.map((prod) => (
          <ProductCard key={prod.id || prod.handle} product={prod} />
        ))}
      </div>
    </section>
  );
}
