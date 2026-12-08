'use client';

import { useMemo, useState } from 'react';
import type { ProductVariant } from '@/lib/types';

export interface InventoryProductItem {
  id: string;
  handle: string;
  title: string;
  variants: Pick<ProductVariant, 'sku' | 'stone' | 'size' | 'stock'>[];
}

interface RowSaveState {
  status: 'idle' | 'saving' | 'saved' | 'error';
  message?: string;
}

export default function InventoryClient({
  initialProducts,
}: {
  initialProducts: InventoryProductItem[];
}) {
  const [products] = useState<InventoryProductItem[]>(initialProducts);
  const [query, setQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );

  const buildInitialMap = () => {
    const map: Record<string, number> = {};
    for (const p of initialProducts) {
      for (const v of p.variants || []) {
        map[`${p.id}_${v.sku}`] = v.stock;
      }
    }
    return map;
  };

  const [savedValues, setSavedValues] = useState<Record<string, number>>(buildInitialMap);
  const [stockValues, setStockValues] = useState<Record<string, number>>(buildInitialMap);
  const [rowStatus, setRowStatus] = useState<Record<string, RowSaveState>>({});

  const handleStockChange = (key: string, val: number) => {
    const num = Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;
    setStockValues((prev) => ({ ...prev, [key]: num }));
    setRowStatus((prev) => ({ ...prev, [key]: { status: 'idle' } }));
    setBulkMessage(null);
  };

  const dirtyRows = useMemo(() => {
    const list: Array<{
      key: string;
      productId: string;
      sku: string;
      stone: string;
      size: string;
      stock: number;
    }> = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        const key = `${p.id}_${v.sku}`;
        const cur = stockValues[key] ?? v.stock;
        const saved = savedValues[key] ?? v.stock;
        if (cur !== saved) {
          list.push({
            key,
            productId: p.id,
            sku: v.sku,
            stone: v.stone,
            size: v.size,
            stock: cur,
          });
        }
      }
    }
    return list;
  }, [products, stockValues, savedValues]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .map((p) => {
        const matchingVariants = (p.variants || []).filter((v) => {
          const key = `${p.id}_${v.sku}`;
          const cur = stockValues[key] ?? v.stock;
          if (lowStockOnly && cur > 3) return false;
          if (!q) return true;
          return (
            p.title.toLowerCase().includes(q) ||
            v.sku.toLowerCase().includes(q) ||
            v.stone.toLowerCase().includes(q)
          );
        });
        return { ...p, variants: matchingVariants };
      })
      .filter((p) => p.variants.length > 0);
  }, [products, query, lowStockOnly, stockValues]);

  const handleSaveStock = async (
    productId: string,
    sku: string,
    stone: string,
    size: string,
    key: string
  ) => {
    const stock = stockValues[key] ?? 0;
    setRowStatus((prev) => ({ ...prev, [key]: { status: 'saving' } }));

    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, sku, stone, size, stock }),
      });

      const data = (await res.json()) as { error?: string; updatedStock?: number };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save stock');
      }

      const persisted = typeof data.updatedStock === 'number' ? data.updatedStock : stock;
      setSavedValues((prev) => ({ ...prev, [key]: persisted }));
      setStockValues((prev) => ({ ...prev, [key]: persisted }));
      setRowStatus((prev) => ({ ...prev, [key]: { status: 'saved' } }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      setStockValues((prev) => ({ ...prev, [key]: savedValues[key] ?? 0 }));
      setRowStatus((prev) => ({
        ...prev,
        [key]: { status: 'error', message: msg },
      }));
    }
  };

  const handleBulkSave = async () => {
    if (dirtyRows.length === 0 || bulkSaving) return;
    setBulkSaving(true);
    setBulkMessage(null);

    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          updates: dirtyRows.map((r) => ({
            productId: r.productId,
            sku: r.sku,
            stone: r.stone,
            size: r.size,
            stock: r.stock,
          })),
        }),
      });

      const data = (await res.json()) as { error?: string; updatedCount?: number };
      if (!res.ok) {
        throw new Error(data.error || 'Bulk update failed');
      }

      const nextSaved = { ...savedValues };
      const nextStatuses = { ...rowStatus };
      for (const r of dirtyRows) {
        nextSaved[r.key] = r.stock;
        nextStatuses[r.key] = { status: 'saved' };
      }
      setSavedValues(nextSaved);
      setRowStatus(nextStatuses);
      setBulkMessage({
        type: 'ok',
        text: `Saved ${data.updatedCount ?? dirtyRows.length} stock changes.`,
      });
    } catch (err: unknown) {
      setBulkMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Bulk save failed',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const renderSize = (size: string) =>
    size === 'adj' ? 'Adjustable' : size === 'one' ? 'Single' : size;

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-line p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product name, SKU, or gemstone..."
            aria-label="Search inventory"
            className="flex-1 min-h-[44px] px-3.5 border border-line bg-ground/40 focus:bg-white focus:border-ink text-sm outline-none transition-colors"
          />
          <button
            type="button"
            aria-pressed={lowStockOnly}
            onClick={() => setLowStockOnly((v) => !v)}
            className={`min-h-[44px] px-4 text-xs uppercase tracking-wider font-semibold border transition-colors shrink-0 ${
              lowStockOnly
                ? 'bg-ink text-white border-ink'
                : 'bg-white text-ink border-line hover:border-ink'
            }`}
          >
            Low Stock Only (&le; 3)
          </button>
        </div>

        {dirtyRows.length > 0 && (
          <button
            type="button"
            onClick={() => void handleBulkSave()}
            disabled={bulkSaving}
            className="min-h-[44px] px-5 bg-ink text-white text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 disabled:opacity-40 shrink-0"
          >
            {bulkSaving ? 'Saving All...' : `Save All Changes (${dirtyRows.length})`}
          </button>
        )}
      </div>

      {bulkMessage && (
        <div
          role={bulkMessage.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 text-xs font-medium border ${
            bulkMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-error'
              : 'bg-emerald-50 border-emerald-200 text-ok'
          }`}
        >
          {bulkMessage.text}
        </div>
      )}

      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-line p-10 text-center text-sm text-ink-2">
          No inventory variants match your current filter.
        </div>
      ) : (
        <>
          {/* Mobile Phone Card Layout with 44px steppers */}
          <div className="md:hidden space-y-4">
            {filteredProducts.map((p) => (
              <section key={p.id} className="bg-white border border-line p-4 shadow-sm">
                <h2 className="font-medium text-base text-ink border-b border-line pb-2.5 mb-3">
                  {p.title}
                </h2>
                <div className="space-y-3">
                  {(p.variants || []).map((v) => {
                    const inputKey = `${p.id}_${v.sku}`;
                    const currentVal = stockValues[inputKey] ?? v.stock;
                    const isDirty = currentVal !== (savedValues[inputKey] ?? v.stock);
                    const st = rowStatus[inputKey] || { status: 'idle' };
                    const isLow = currentVal <= 3;

                    return (
                      <div
                        key={inputKey}
                        className={`border p-3 flex flex-col gap-2.5 ${
                          isDirty
                            ? 'border-amber-400 bg-amber-50/40'
                            : 'border-line bg-ground/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="capitalize font-semibold text-ink">
                            {v.stone} · Size {renderSize(v.size)}
                          </span>
                          {isLow && (
                            <span className="text-xs font-semibold text-gold bg-amber-50 px-2 py-0.5 rounded">
                              Low Stock
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center border border-line bg-white">
                            <button
                              type="button"
                              onClick={() => handleStockChange(inputKey, currentVal - 1)}
                              aria-label={`Decrease stock for ${p.title} ${v.stone} size ${v.size}`}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink font-semibold"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min="0"
                              inputMode="numeric"
                              aria-label={`Stock quantity for ${p.title} ${v.stone} size ${v.size}`}
                              value={currentVal}
                              onChange={(e) =>
                                handleStockChange(inputKey, parseInt(e.target.value, 10) || 0)
                              }
                              className="w-16 min-h-[44px] text-center text-base font-semibold border-x border-line focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleStockChange(inputKey, currentVal + 1)}
                              aria-label={`Increase stock for ${p.title} ${v.stone} size ${v.size}`}
                              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink font-semibold"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={st.status === 'saving'}
                            onClick={() => handleSaveStock(p.id, v.sku, v.stone, v.size, inputKey)}
                            className="bg-ink text-white px-4 min-h-[44px] text-xs uppercase tracking-wider font-semibold disabled:opacity-40"
                          >
                            {st.status === 'saving'
                              ? 'Saving...'
                              : st.status === 'error'
                              ? 'Retry'
                              : 'Save'}
                          </button>
                        </div>

                        {st.status === 'saved' && (
                          <p role="status" className="text-xs text-ok font-semibold">
                            ✓ Saved
                          </p>
                        )}
                        {st.status === 'error' && (
                          <p role="alert" className="text-xs text-error font-semibold">
                            {st.message || 'Save failed. Reverted.'}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-line shadow-sm overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-ground border-b border-line text-xs uppercase tracking-wider text-ink-2">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-4 font-semibold">SKU</th>
                  <th className="py-3 px-4 font-semibold">Gemstone</th>
                  <th className="py-3 px-4 font-semibold">Size</th>
                  <th className="py-3 px-4 font-semibold">Stock Quantity</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredProducts.flatMap((p) =>
                  (p.variants || []).map((v) => {
                    const inputKey = `${p.id}_${v.sku}`;
                    const currentVal = stockValues[inputKey] ?? v.stock;
                    const isDirty = currentVal !== (savedValues[inputKey] ?? v.stock);
                    const st = rowStatus[inputKey] || { status: 'idle' };
                    const isLow = currentVal <= 3;

                    return (
                      <tr
                        key={inputKey}
                        className={`transition-colors ${
                          isDirty ? 'bg-amber-50/50' : 'hover:bg-neutral-50/80'
                        }`}
                      >
                        <td className="py-3 px-4 font-medium text-ink">{p.title}</td>
                        <td className="py-3 px-4 font-mono text-xs text-ink-2">{v.sku}</td>
                        <td className="py-3 px-4 capitalize text-ink-2">{v.stone}</td>
                        <td className="py-3 px-4 text-ink-2 font-semibold">{renderSize(v.size)}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              aria-label={`Stock quantity for ${p.title} ${v.stone} ${v.size}`}
                              value={currentVal}
                              onChange={(e) =>
                                handleStockChange(inputKey, parseInt(e.target.value, 10) || 0)
                              }
                              className="w-24 px-2.5 min-h-[44px] border border-line text-base font-semibold bg-white focus:outline-none focus:border-ink"
                            />
                            {isLow && (
                              <span className="text-xs font-semibold text-gold bg-amber-50 px-2 py-0.5 rounded">
                                Low
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {isDirty && st.status === 'idle' && (
                            <span className="text-xs font-medium text-gold">Unsaved</span>
                          )}
                          {st.status === 'saved' && (
                            <span role="status" className="text-xs font-semibold text-ok">
                              ✓ Saved
                            </span>
                          )}
                          {st.status === 'error' && (
                            <span role="alert" className="text-xs font-semibold text-error">
                              {st.message || 'Error'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleSaveStock(p.id, v.sku, v.stone, v.size, inputKey)}
                            disabled={st.status === 'saving'}
                            className="bg-ink text-white px-4 min-h-[44px] text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 disabled:opacity-40"
                          >
                            {st.status === 'saving'
                              ? 'Saving...'
                              : st.status === 'error'
                              ? 'Retry'
                              : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Sticky Unsaved Bulk Save Bar */}
      {dirtyRows.length > 0 && (
        <div className="sticky bottom-16 lg:bottom-4 z-20 bg-ink text-white px-4 py-3 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs uppercase tracking-wider font-medium">
            {dirtyRows.length} unsaved stock {dirtyRows.length === 1 ? 'change' : 'changes'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStockValues({ ...savedValues });
                setBulkMessage(null);
              }}
              className="min-h-[40px] px-3.5 border border-neutral-600 text-xs uppercase tracking-wider text-neutral-200 hover:text-white"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleBulkSave()}
              disabled={bulkSaving}
              className="min-h-[40px] px-5 bg-white text-ink text-xs uppercase tracking-wider font-semibold hover:bg-neutral-200 disabled:opacity-40"
            >
              {bulkSaving ? 'Saving...' : 'Save All'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
