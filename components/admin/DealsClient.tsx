'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import ConfirmDialog from '@/components/admin/ConfirmDialog';
import {
  applyDealPrice,
  classifyDealStatus,
  DEAL_LIMITS,
  endOfPktDay,
  formatPktDateTime,
  pktDateKey,
  resolveActiveDealFromPool,
  toPktInputValue,
  type DealDiscountType,
  type DealMode,
  type DealProductSnapshot,
  type DealRecord,
  type DealStatus,
} from '@/lib/deals-shared';
import { formatMoney } from '@/lib/money';

export interface DealProductOption extends DealProductSnapshot {
  totalStock: number;
  minPrice: number;
}

interface FormValues {
  productId: string;
  title: string;
  badgeLabel: string;
  discountType: DealDiscountType;
  discountValue: string;
  mode: DealMode;
  startsAtInput: string;
  endsAtInput: string;
  maxClaims: string;
  showInAnnouncement: boolean;
  allowPromoStacking: boolean;
  sortOrder: number;
  active: boolean;
  resetClaims: boolean;
}

type FilterTab = 'all' | 'active' | 'rotation' | 'ended';

const STATUS_BADGE: Record<DealStatus, { label: string; cls: string }> = {
  live: { label: 'Live Now', cls: 'bg-emerald-100 text-ok' },
  scheduled: { label: 'Scheduled', cls: 'bg-amber-100 text-amber-900' },
  rotation: { label: 'Rotation Pool', cls: 'bg-stone-200 text-ink' },
  'sold-out': { label: 'Cap Reached', cls: 'bg-red-100 text-red-800' },
  paused: { label: 'Paused', cls: 'bg-neutral-200 text-ink-2' },
  ended: { label: 'Ended', cls: 'bg-neutral-200 text-ink-2' },
};

const labelClass = 'block uppercase tracking-wider font-semibold text-ink mb-1';
const inputClass =
  'w-full min-w-0 px-3 py-2 min-h-[44px] border border-line text-base md:text-sm bg-white focus:outline-none focus:border-ink';
const cardClass = 'bg-white border border-line shadow-sm';
const cardTitleClass = 'font-display text-xl font-normal text-ink';

function buildTodayPreset(): { startsAtInput: string; endsAtInput: string } {
  const now = new Date();
  const midnightEnd = endOfPktDay(pktDateKey(now));
  return {
    startsAtInput: toPktInputValue(now),
    endsAtInput: toPktInputValue(midnightEnd),
  };
}

function build24hPreset(): { startsAtInput: string; endsAtInput: string } {
  const now = new Date();
  const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return {
    startsAtInput: toPktInputValue(now),
    endsAtInput: toPktInputValue(end),
  };
}

function buildTomorrowPreset(): { startsAtInput: string; endsAtInput: string } {
  const tomorrowStart = endOfPktDay(pktDateKey(new Date()));
  const tomorrowEnd = new Date(tomorrowStart.getTime() + 24 * 60 * 60 * 1000);
  return {
    startsAtInput: toPktInputValue(tomorrowStart),
    endsAtInput: toPktInputValue(tomorrowEnd),
  };
}

function makeBlankForm(defaultProductId: string, sortOrder: number): FormValues {
  const window = buildTodayPreset();
  return {
    productId: defaultProductId,
    title: 'Deal of the Day',
    badgeLabel: 'Deal of the Day',
    discountType: 'pct',
    discountValue: '15',
    mode: 'scheduled',
    startsAtInput: window.startsAtInput,
    endsAtInput: window.endsAtInput,
    maxClaims: '0',
    showInAnnouncement: true,
    allowPromoStacking: false,
    sortOrder,
    active: true,
    resetClaims: false,
  };
}

function toFormValues(deal: DealRecord): FormValues {
  return {
    productId: deal.productId,
    title: deal.title || 'Deal of the Day',
    badgeLabel: deal.badgeLabel || 'Deal of the Day',
    discountType: deal.discountType,
    discountValue: String(deal.discountValue),
    mode: deal.mode,
    startsAtInput: toPktInputValue(deal.startsAt),
    endsAtInput: toPktInputValue(deal.endsAt),
    maxClaims: String(deal.maxClaims ?? 0),
    showInAnnouncement: Boolean(deal.showInAnnouncement),
    allowPromoStacking: Boolean(deal.allowPromoStacking),
    sortOrder: Number.isFinite(deal.sortOrder) ? deal.sortOrder : 0,
    active: Boolean(deal.active),
    resetClaims: false,
  };
}

export default function DealsClient({
  initialDeals,
  products,
}: {
  initialDeals: DealRecord[];
  products: DealProductOption[];
}) {
  const [deals, setDeals] = useState<DealRecord[]>(initialDeals);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [mode, setMode] = useState<'none' | 'new' | 'edit'>('none');
  const [activeId, setActiveId] = useState('');
  const defaultProductId = products[0]?.id || '';
  const [values, setValues] = useState<FormValues>(() => makeBlankForm(defaultProductId, 1));
  const [saved, setSaved] = useState<FormValues>(() => makeBlankForm(defaultProductId, 1));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const scrollPending = useRef(false);

  const productByKey = useMemo(() => {
    const map = new Map<string, DealProductOption>();
    for (const p of products) {
      map.set(p.id, p);
      map.set(p.handle, p);
    }
    return map;
  }, [products]);

  const liveDeal = useMemo(
    () => resolveActiveDealFromPool(deals, productByKey),
    [deals, productByKey]
  );

  const isNew = mode === 'new';
  const isEdit = mode === 'edit';
  const dirty = mode !== 'none' && JSON.stringify(values) !== JSON.stringify(saved);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!scrollPending.current) return;
    scrollPending.current = false;
    if (window.innerWidth < 1024) editorRef.current?.scrollIntoView({ block: 'start' });
  }, [mode, activeId]);

  const runIfClean = (action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    setConfirmState({
      title: 'Discard unsaved changes?',
      description: 'You have unsaved Daily Deal edits. Leaving will discard them.',
      confirmLabel: 'Discard',
      onConfirm: action,
    });
  };

  const openDeal = (deal: DealRecord) => {
    if (!deal._id || (isEdit && activeId === deal._id)) return;
    runIfClean(() => {
      const next = toFormValues(deal);
      setMode('edit');
      setActiveId(deal._id!);
      setValues(next);
      setSaved(next);
      setError('');
      setMessage('');
      scrollPending.current = true;
    });
  };

  const openNew = () => {
    runIfClean(() => {
      const nextSort = deals.reduce((max, d) => Math.max(max, Number(d.sortOrder) || 0), 0) + 1;
      const blank = makeBlankForm(defaultProductId, nextSort);
      setMode('new');
      setActiveId('');
      setValues(blank);
      setSaved(blank);
      setError('');
      setMessage('');
      scrollPending.current = true;
    });
  };

  const rerunForToday = (deal: DealRecord) => {
    runIfClean(() => {
      const todayWindow = buildTodayPreset();
      const nextSort = deals.reduce((max, d) => Math.max(max, Number(d.sortOrder) || 0), 0) + 1;
      const cloned: FormValues = {
        ...toFormValues(deal),
        mode: 'scheduled',
        startsAtInput: todayWindow.startsAtInput,
        endsAtInput: todayWindow.endsAtInput,
        active: true,
        sortOrder: nextSort,
        resetClaims: false,
      };
      setMode('new');
      setActiveId('');
      setValues(cloned);
      setSaved(cloned);
      setError('');
      setMessage('Prefilled with today’s PKT window. Click Create Deal to publish.');
      scrollPending.current = true;
    });
  };

  const closeEditor = () => {
    runIfClean(() => {
      const blank = makeBlankForm(defaultProductId, 1);
      setMode('none');
      setActiveId('');
      setValues(blank);
      setSaved(blank);
      setError('');
      setMessage('');
    });
  };

  const filteredDeals = useMemo(() => {
    const now = new Date();
    return deals.filter((d) => {
      const st = classifyDealStatus(d, now);
      if (filterTab === 'active') return st === 'live' || st === 'scheduled';
      if (filterTab === 'rotation') return d.mode === 'rotation';
      if (filterTab === 'ended') return st === 'ended' || st === 'paused' || st === 'sold-out';
      return true;
    });
  }, [deals, filterTab]);

  const activeRecord = isEdit ? deals.find((d) => d._id === activeId) : undefined;
  const chosenProduct = productByKey.get(values.productId);
  const numericDiscount = Number(values.discountValue) || 0;
  const previewPrice =
    chosenProduct && numericDiscount > 0
      ? applyDealPrice(chosenProduct.minPrice, chosenProduct.compareAt, {
          discountType: values.discountType,
          discountValue: numericDiscount,
        })
      : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || mode === 'none') return;

    setError('');
    setMessage('');

    if (!values.productId) {
      setError('Select an active product.');
      return;
    }
    if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
      setError('Enter a valid discount greater than zero.');
      return;
    }

    setSaving(true);
    try {
      const url = isNew
        ? '/api/admin/deals'
        : `/api/admin/deals/${encodeURIComponent(activeId)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: values.productId,
          title: values.title.trim(),
          badgeLabel: values.badgeLabel.trim(),
          discountType: values.discountType,
          discountValue: numericDiscount,
          mode: values.mode,
          startsAt: values.startsAtInput,
          endsAt: values.endsAtInput,
          maxClaims: Math.max(0, Math.floor(Number(values.maxClaims) || 0)),
          showInAnnouncement: values.showInAnnouncement,
          allowPromoStacking: values.allowPromoStacking,
          sortOrder: Number(values.sortOrder) || 0,
          active: values.active,
          resetClaims: values.resetClaims,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.deal) {
        throw new Error(data.error || 'Could not save Daily Deal.');
      }

      const record = data.deal as DealRecord;
      setDeals((curr) =>
        isNew
          ? [record, ...curr]
          : curr.map((d) => (d._id === activeId ? record : d))
      );

      const next = toFormValues(record);
      setMode('edit');
      setActiveId(record._id || '');
      setValues(next);
      setSaved(next);
      setMessage(
        isNew
          ? 'Daily Deal created and live storefront refreshed.'
          : 'Daily Deal updated and storefront refreshed.'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save Daily Deal.');
    } finally {
      setSaving(false);
    }
  };

  const performDelete = async () => {
    if (!isEdit || !activeId || saving) return;
    setError('');
    setMessage('');
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/deals/${encodeURIComponent(activeId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not delete Daily Deal.');

      setDeals((curr) => curr.filter((d) => d._id !== activeId));
      const blank = makeBlankForm(defaultProductId, 1);
      setMode('none');
      setActiveId('');
      setValues(blank);
      setSaved(blank);
      setMessage('Daily Deal removed.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete Daily Deal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Status Strip */}
      <div className="border border-line bg-ground p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {liveDeal ? (
          <div className="flex items-start gap-3 min-w-0">
            <span className="px-2.5 py-1 bg-ink text-white text-xs font-semibold uppercase tracking-wider shrink-0">
              Live Today
            </span>
            <div className="min-w-0 text-xs space-y-0.5">
              <p className="font-semibold text-ink flex flex-wrap items-baseline gap-x-1.5">
                <span>
                  {liveDeal.product.title} — {formatMoney(liveDeal.dealBasePrice)}
                </span>
                <span className="line-through text-ink-2 font-normal">
                  {formatMoney(liveDeal.regularBasePrice)}
                </span>
              </p>
              <p className="text-ink-2 break-words">
                {liveDeal.info.mode === 'rotation' ? 'Auto-rotation pick · ' : ''}
                Ends {formatPktDateTime(liveDeal.info.endsAt)} PKT
                {liveDeal.info.maxClaims > 0
                  ? ` · ${liveDeal.info.claimedQty} / ${liveDeal.info.maxClaims} claimed`
                  : ` · ${liveDeal.info.claimedQty} claimed`}
              </p>
            </div>
          </div>
        ) : (
          <div className="text-xs text-ink-2">
            <strong className="text-ink uppercase tracking-wider mr-2">Status:</strong>
            No Daily Deal is currently live on the storefront.
          </div>
        )}

        <button
          type="button"
          onClick={openNew}
          disabled={products.length === 0}
          className="bg-ink text-white px-5 min-h-[44px] text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 disabled:opacity-40 transition shrink-0"
        >
          + Schedule Daily Deal
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Deals List */}
        <aside className={`lg:col-span-5 ${cardClass}`} aria-label="Daily Deals queue">
          <div className="p-3 border-b border-line flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['active', 'Live & Upcoming'],
                ['rotation', 'Rotation Pool'],
                ['ended', 'Ended / Paused'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterTab(key)}
                className={`px-3 min-h-[40px] text-xs uppercase tracking-wider font-semibold border transition ${
                  filterTab === key
                    ? 'bg-ink text-white border-ink'
                    : 'bg-white text-ink-2 border-line hover:border-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredDeals.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-2">
              No deals in this view yet. Click &ldquo;Schedule Daily Deal&rdquo; to launch one.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filteredDeals.map((deal) => {
                const st = classifyDealStatus(deal);
                const badge = STATUS_BADGE[st];
                const prod = productByKey.get(deal.productId) || productByKey.get(deal.productHandle);
                const selected = isEdit && activeId === deal._id;
                const isLiveMatch = liveDeal?.info.dealId === deal._id;
                return (
                  <li
                    key={deal._id || `${deal.productId}-${deal.startsAt}`}
                    className={`p-4 space-y-2 border-l-2 ${
                      selected ? 'bg-ground border-ink' : 'border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openDeal(deal)}
                      aria-current={selected ? 'true' : undefined}
                      className="w-full text-left flex gap-3 items-start group"
                    >
                      <div className="relative w-12 h-12 bg-mist border border-line shrink-0 overflow-hidden">
                        {prod?.photos?.[0] ? (
                          <Image
                            src={prod.photos[0]}
                            alt={prod.title}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-ink-2">
                            GSS
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-sm text-ink group-hover:underline truncate">
                            {prod?.title || deal.productHandle}
                          </span>
                          <span className="text-xs font-semibold text-ink shrink-0">
                            {deal.discountType === 'pct'
                              ? `${deal.discountValue}% OFF`
                              : `-${formatMoney(deal.discountValue)}`}
                          </span>
                        </div>
                        <p className="text-xs text-ink-2 mt-0.5 break-words">
                          {deal.mode === 'rotation'
                            ? 'Rotates daily automatically'
                            : `${formatPktDateTime(deal.startsAt)} – ${formatPktDateTime(deal.endsAt)} PKT`}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2 text-xs">
                          <span className={`px-2 py-0.5 font-semibold uppercase ${badge.cls}`}>
                            {isLiveMatch ? 'Showing on Site' : badge.label}
                          </span>
                          <span className="px-2 py-0.5 bg-ground border border-line text-ink-2">
                            {deal.maxClaims > 0
                              ? `${deal.claimedQty}/${deal.maxClaims} claimed`
                              : `${deal.claimedQty} claimed`}
                          </span>
                        </div>
                      </div>
                    </button>

                    {(st === 'ended' || st === 'paused') && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => rerunForToday(deal)}
                          className="text-xs font-semibold uppercase tracking-wider underline text-ink-2 hover:text-ink min-h-[36px]"
                        >
                          Run Again Today ↗
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Editor */}
        <div ref={editorRef} className="lg:col-span-7 scroll-mt-28">
          {mode === 'none' ? (
            <div className={`${cardClass} p-6 md:p-8`}>
              <h2 className={`${cardTitleClass} mb-2`}>Create or edit a Daily Deal</h2>
              <p className="text-xs text-ink-2 leading-relaxed max-w-lg mb-4">
                Pick any active article, choose percentage or fixed PKR savings, and either pin a PKT
                date window or add it to the evergreen Daily Rotation pool. Checkout automatically
                enforces prices and claim limits server-side.
              </p>
              {message && (
                <p
                  role="status"
                  className="text-xs font-semibold text-emerald-800 bg-emerald-50 p-3 border border-emerald-200"
                >
                  {message}
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={handleSave} noValidate className={`${cardClass} p-5 md:p-6 text-xs`}>
              <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2 mb-4 border-b border-line">
                <h2 className={cardTitleClass}>
                  {isNew ? 'Schedule Daily Deal' : `Edit Deal: ${chosenProduct?.title || saved.productId}`}
                  {dirty && (
                    <span className="ml-3 text-xs font-sans font-semibold text-amber-800">
                      Unsaved changes
                    </span>
                  )}
                </h2>
              </div>

              {error && (
                <p role="alert" className="mb-4 text-xs text-red-700 bg-red-50 p-3 border border-red-200">
                  {error}
                </p>
              )}
              {message && (
                <p
                  role="status"
                  className="mb-4 text-xs font-semibold text-emerald-800 bg-emerald-50 p-3 border border-emerald-200"
                >
                  {message}
                </p>
              )}

              <div className="space-y-4">
                <div>
                  <label htmlFor="deal-product" className={labelClass}>
                    Featured Product *
                  </label>
                  <select
                    id="deal-product"
                    value={values.productId}
                    onChange={(e) => setValues((v) => ({ ...v, productId: e.target.value }))}
                    className={inputClass}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({formatMoney(p.minPrice)} · {p.totalStock} in stock)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="deal-discount-type" className={labelClass}>
                      Discount Type *
                    </label>
                    <select
                      id="deal-discount-type"
                      value={values.discountType}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, discountType: e.target.value as DealDiscountType }))
                      }
                      className={inputClass}
                    >
                      <option value="pct">Percentage Off (%)</option>
                      <option value="fixed">Fixed Amount Off (PKR)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="deal-discount-value" className={labelClass}>
                      {values.discountType === 'pct'
                        ? `Discount % (1–${DEAL_LIMITS.maxPctDiscount}) *`
                        : 'Discount Amount (Rs.) *'}
                    </label>
                    <input
                      id="deal-discount-value"
                      type="number"
                      min="1"
                      max={values.discountType === 'pct' ? DEAL_LIMITS.maxPctDiscount : undefined}
                      value={values.discountValue}
                      onChange={(e) => setValues((v) => ({ ...v, discountValue: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                {chosenProduct && previewPrice && (
                  <div className="bg-ground border border-line p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-ink-2 uppercase tracking-wider block">
                        Lowest Variant Deal Price Preview
                      </span>
                      <span className="text-sm font-bold text-ink">
                        {formatMoney(previewPrice.price)}
                      </span>{' '}
                      <span className="text-xs text-ink-2 line-through ml-1">
                        {formatMoney(chosenProduct.minPrice)}
                      </span>
                    </div>
                    <span className="px-2.5 py-1 bg-ink text-white font-semibold uppercase">
                      Save {previewPrice.discountPct}% ({formatMoney(previewPrice.savings)})
                    </span>
                  </div>
                )}

                <div>
                  <label htmlFor="deal-mode" className={labelClass}>
                    Scheduling Mode *
                  </label>
                  <select
                    id="deal-mode"
                    value={values.mode}
                    onChange={(e) => setValues((v) => ({ ...v, mode: e.target.value as DealMode }))}
                    className={inputClass}
                  >
                    <option value="scheduled">Pinned Date &amp; Time Window (PKT)</option>
                    <option value="rotation">Auto Daily Rotation Pool (Fallback)</option>
                  </select>
                </div>

                {values.mode === 'scheduled' && (
                  <div className="border border-line bg-ground p-3.5 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setValues((v) => ({ ...v, ...buildTodayPreset() }))}
                        className="px-3 min-h-[40px] border border-line bg-white hover:border-ink text-ink font-semibold uppercase"
                      >
                        Today until Midnight PKT
                      </button>
                      <button
                        type="button"
                        onClick={() => setValues((v) => ({ ...v, ...build24hPreset() }))}
                        className="px-3 min-h-[40px] border border-line bg-white hover:border-ink text-ink font-semibold uppercase"
                      >
                        24 Hours from Now
                      </button>
                      <button
                        type="button"
                        onClick={() => setValues((v) => ({ ...v, ...buildTomorrowPreset() }))}
                        className="px-3 min-h-[40px] border border-line bg-white hover:border-ink text-ink font-semibold uppercase"
                      >
                        Tomorrow (Full Day PKT)
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="deal-starts-at" className={labelClass}>
                          Starts At (PKT) *
                        </label>
                        <input
                          id="deal-starts-at"
                          type="datetime-local"
                          value={values.startsAtInput}
                          onChange={(e) => setValues((v) => ({ ...v, startsAtInput: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="deal-ends-at" className={labelClass}>
                          Ends At (PKT) *
                        </label>
                        <input
                          id="deal-ends-at"
                          type="datetime-local"
                          value={values.endsAtInput}
                          onChange={(e) => setValues((v) => ({ ...v, endsAtInput: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="deal-badge-label" className={labelClass}>
                      Badge Label
                    </label>
                    <input
                      id="deal-badge-label"
                      type="text"
                      maxLength={DEAL_LIMITS.badgeMax}
                      value={values.badgeLabel}
                      onChange={(e) => setValues((v) => ({ ...v, badgeLabel: e.target.value }))}
                      placeholder="Deal of the Day"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="deal-title" className={labelClass}>
                      Showcase Headline
                    </label>
                    <input
                      id="deal-title"
                      type="text"
                      maxLength={DEAL_LIMITS.titleMax}
                      value={values.title}
                      onChange={(e) => setValues((v) => ({ ...v, title: e.target.value }))}
                      placeholder="Today’s Signature Piece"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="deal-max-claims" className={labelClass}>
                      Max Deal Units (0 = unlimited)
                    </label>
                    <input
                      id="deal-max-claims"
                      type="number"
                      min="0"
                      max={DEAL_LIMITS.maxClaims}
                      value={values.maxClaims}
                      onChange={(e) => setValues((v) => ({ ...v, maxClaims: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="deal-sort" className={labelClass}>
                      Priority / Order
                    </label>
                    <input
                      id="deal-sort"
                      type="number"
                      value={values.sortOrder}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, sortOrder: Number(e.target.value) || 0 }))
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-line">
                  <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                    <input
                      id="deal-active"
                      type="checkbox"
                      checked={values.active}
                      onChange={(e) => setValues((v) => ({ ...v, active: e.target.checked }))}
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="font-medium text-ink">Active</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                    <input
                      id="deal-announcement"
                      type="checkbox"
                      checked={values.showInAnnouncement}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, showInAnnouncement: e.target.checked }))
                      }
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="font-medium text-ink">Show in Announcement Bar</span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px]">
                    <input
                      id="deal-stacking"
                      type="checkbox"
                      checked={values.allowPromoStacking}
                      onChange={(e) =>
                        setValues((v) => ({ ...v, allowPromoStacking: e.target.checked }))
                      }
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="font-medium text-ink">Allow Promo Stacking</span>
                  </label>
                </div>

                {isEdit && activeRecord && activeRecord.claimedQty > 0 && (
                  <label className="flex items-center gap-2.5 cursor-pointer min-h-[44px] bg-ground border border-line px-3">
                    <input
                      type="checkbox"
                      checked={values.resetClaims}
                      onChange={(e) => setValues((v) => ({ ...v, resetClaims: e.target.checked }))}
                      className="w-4 h-4 accent-ink"
                    />
                    <span className="text-ink">
                      Reset claimed counter ({activeRecord.claimedQty} claimed so far) on save
                    </span>
                  </label>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-ink text-white px-7 min-h-[44px] py-2.5 uppercase tracking-wider font-semibold hover:bg-neutral-800 disabled:opacity-40 transition"
                >
                  {saving ? 'Saving...' : isNew ? 'Create Deal' : 'Save Changes'}
                </button>

                {isEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setConfirmState({
                        title: `Delete "${activeRecord?.title || 'Daily Deal'}"?`,
                        description: 'Removes this Daily Deal entry permanently.',
                        confirmLabel: 'Delete Deal',
                        onConfirm: () => {
                          void performDelete();
                        },
                      })
                    }
                    className="px-4 min-h-[44px] border border-line text-red-700 hover:border-red-700 uppercase tracking-wider font-semibold disabled:opacity-40"
                  >
                    Delete
                  </button>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeEditor}
                  className="sm:ml-auto min-h-[44px] px-2 text-ink-2 hover:text-ink underline uppercase tracking-wider font-semibold"
                >
                  {isNew ? 'Cancel' : 'Close'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive
        onConfirm={() => confirmState?.onConfirm()}
      />
    </div>
  );
}
