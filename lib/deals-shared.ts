import type { ProductKindInfo } from '@/lib/kinds-shared';

export const DEAL_DISCOUNT_TYPES = ['pct', 'fixed'] as const;
export const DEAL_MODES = ['scheduled', 'rotation'] as const;

export type DealDiscountType = (typeof DEAL_DISCOUNT_TYPES)[number];
export type DealMode = (typeof DEAL_MODES)[number];
export type DealStatus = 'live' | 'scheduled' | 'rotation' | 'sold-out' | 'paused' | 'ended';

export const DEAL_LIMITS = {
  titleMax: 80,
  badgeMax: 32,
  minDealFloorPrice: 100,
  maxPctDiscount: 80,
  maxClaims: 1000,
} as const;

export const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DealBadgeInfo {
  dealId: string;
  title: string;
  badgeLabel: string;
  discountType: DealDiscountType;
  discountValue: number;
  endsAt: string;
  mode: DealMode;
  maxClaims: number;
  claimedQty: number;
  remainingClaims?: number;
  allowPromoStacking: boolean;
  showInAnnouncement: boolean;
}

export interface DealRecord {
  _id?: string;
  title: string;
  badgeLabel: string;
  productId: string;
  productHandle: string;
  discountType: DealDiscountType;
  discountValue: number;
  mode: DealMode;
  startsAt: string;
  endsAt: string;
  maxClaims: number;
  claimedQty: number;
  claimedDateKey: string;
  showInAnnouncement: boolean;
  allowPromoStacking: boolean;
  sortOrder: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DealProductSnapshot {
  id: string;
  handle: string;
  title: string;
  setting: string;
  cat: string;
  kind?: string;
  kindInfo?: ProductKindInfo;
  dealInfo?: DealBadgeInfo;
  base: number;
  compareAt?: number;
  stones: string[];
  sizes: string[];
  photos?: string[];
  status?: string;
  variants?: {
    sku: string;
    stone: string;
    size: string;
    price: number;
    compareAt?: number;
    stock: number;
  }[];
  stoneDeltas?: Record<string, number>;
  inventory?: Record<string, number>;
}

export interface ActiveDailyDeal {
  deal: DealRecord;
  info: DealBadgeInfo;
  product: DealProductSnapshot;
  regularBasePrice: number;
  dealBasePrice: number;
  discountPct: number;
  remainingClaims?: number;
}

/** Returns calendar date in Asia/Karachi (`YYYY-MM-DD`). */
export function pktDateKey(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + PKT_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/** Deterministic integer day counter in Asia/Karachi (for daily rotation indexing). */
export function pktDayNumber(now: Date = new Date()): number {
  return Math.floor((now.getTime() + PKT_OFFSET_MS) / DAY_MS);
}

export function startOfPktDay(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00+05:00`);
}

export function endOfPktDay(dateKey: string): Date {
  const start = startOfPktDay(dateKey);
  return new Date(start.getTime() + DAY_MS);
}

export function toPktInputValue(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 16);
}

export function parsePktInputValue(raw: string): Date {
  const clean = raw.trim();
  if (!clean) return new Date(Number.NaN);
  // Bare datetime-local values ('2026-12-04T23:59') are interpreted in Asia/Karachi (+05:00).
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(clean)) {
    const withSec = clean.length === 16 ? `${clean}:00` : clean;
    return new Date(`${withSec}+05:00`);
  }
  return new Date(clean);
}

export function formatPktDateTime(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  });
}

export function effectiveClaimedQty(
  deal: Pick<DealRecord, 'mode' | 'claimedQty' | 'claimedDateKey'>,
  now: Date = new Date()
): number {
  if (deal.mode === 'rotation' && (deal.claimedDateKey || '') !== pktDateKey(now)) {
    return 0;
  }
  return Math.max(0, Math.floor(Number(deal.claimedQty) || 0));
}

export function remainingDealClaims(
  deal: Pick<DealRecord, 'mode' | 'maxClaims' | 'claimedQty' | 'claimedDateKey'>,
  now: Date = new Date()
): number | undefined {
  if (!deal.maxClaims || deal.maxClaims <= 0) return undefined;
  return Math.max(0, deal.maxClaims - effectiveClaimedQty(deal, now));
}

export function classifyDealStatus(
  deal: Pick<DealRecord, 'active' | 'mode' | 'startsAt' | 'endsAt' | 'maxClaims' | 'claimedQty' | 'claimedDateKey'>,
  now: Date = new Date()
): DealStatus {
  if (!deal.active) return 'paused';
  const remaining = remainingDealClaims(deal, now);
  if (remaining !== undefined && remaining <= 0) return 'sold-out';
  if (deal.mode === 'rotation') return 'rotation';

  const startMs = new Date(deal.startsAt).getTime();
  const endMs = new Date(deal.endsAt).getTime();
  const nowMs = now.getTime();
  if (nowMs < startMs) return 'scheduled';
  if (nowMs >= endMs) return 'ended';
  return 'live';
}

export function applyDealPrice(
  regularPrice: number,
  regularCompareAt: number | undefined,
  deal: Pick<DealBadgeInfo | DealRecord, 'discountType' | 'discountValue'>
): {
  price: number;
  compareAt: number;
  savings: number;
  discountPct: number;
} {
  const safeRegular = Math.max(1, Math.round(regularPrice));
  const rawPrice =
    deal.discountType === 'pct'
      ? Math.round(safeRegular * (1 - deal.discountValue / 100))
      : safeRegular - Math.round(deal.discountValue);

  const price = Math.max(1, Math.min(safeRegular, rawPrice));
  const compareAt = Math.max(safeRegular, Math.round(regularCompareAt || 0));
  const savings = Math.max(0, safeRegular - price);
  const discountPct =
    safeRegular > 0 ? Math.max(0, Math.round((savings / safeRegular) * 100)) : 0;

  return { price, compareAt, savings, discountPct };
}

export function snapshotTotalStock(product: Pick<DealProductSnapshot, 'variants' | 'inventory'>): number {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + Math.max(0, Math.floor(v.stock || 0)), 0);
  }
  if (product.inventory && typeof product.inventory === 'object') {
    return Object.values(product.inventory).reduce(
      (sum, val) => sum + (typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0),
      0
    );
  }
  return 0;
}

export function minSnapshotVariantPrice(product: Pick<DealProductSnapshot, 'base' | 'variants'>): number {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const valid = product.variants
      .map((v) => v.price)
      .filter((price) => Number.isFinite(price) && price > 0);
    if (valid.length > 0) return Math.min(...valid);
  }
  return Math.max(0, Math.round(product.base || 0));
}

export function resolveActiveDealFromPool(
  deals: DealRecord[],
  productsByKey: Map<string, DealProductSnapshot>,
  now: Date = new Date()
): ActiveDailyDeal | null {
  const availableProductFor = (deal: DealRecord): DealProductSnapshot | undefined => {
    const product = productsByKey.get(deal.productId) || productsByKey.get(deal.productHandle);
    if (!product || (product.status && product.status !== 'active')) return undefined;
    if (snapshotTotalStock(product) <= 0) return undefined;
    return product;
  };

  const nowMs = now.getTime();
  const eligible = deals.filter((deal) => {
    if (!deal.active) return false;
    const rem = remainingDealClaims(deal, now);
    if (rem !== undefined && rem <= 0) return false;
    return Boolean(availableProductFor(deal));
  });

  const scheduledLive = eligible
    .filter((d) => {
      if (d.mode !== 'scheduled') return false;
      const s = new Date(d.startsAt).getTime();
      const e = new Date(d.endsAt).getTime();
      return Number.isFinite(s) && Number.isFinite(e) && s <= nowMs && nowMs < e;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());

  let chosen: DealRecord | undefined = scheduledLive[0];
  let windowEndIso = chosen?.endsAt || '';

  if (!chosen) {
    const rotationPool = eligible
      .filter((d) => d.mode === 'rotation')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.productHandle.localeCompare(b.productHandle));
    if (rotationPool.length > 0) {
      const idx = pktDayNumber(now) % rotationPool.length;
      chosen = rotationPool[idx];
      windowEndIso = endOfPktDay(pktDateKey(now)).toISOString();
    }
  }

  if (!chosen) return null;
  const product = availableProductFor(chosen);
  if (!product) return null;

  const dealId = chosen._id || `${chosen.productId}:${chosen.mode}`;
  const claimedToday = effectiveClaimedQty(chosen, now);
  const remaining = remainingDealClaims(chosen, now);
  const regularBasePrice = minSnapshotVariantPrice(product) || product.base;
  const priced = applyDealPrice(regularBasePrice, product.compareAt, chosen);
  const title = chosen.title?.trim() || 'Deal of the Day';
  const badgeLabel = chosen.badgeLabel?.trim() || 'Deal of the Day';

  const info: DealBadgeInfo = {
    dealId,
    title,
    badgeLabel,
    discountType: chosen.discountType,
    discountValue: chosen.discountValue,
    endsAt: windowEndIso,
    mode: chosen.mode,
    maxClaims: chosen.maxClaims,
    claimedQty: claimedToday,
    remainingClaims: remaining,
    allowPromoStacking: Boolean(chosen.allowPromoStacking),
    showInAnnouncement: Boolean(chosen.showInAnnouncement),
  };

  return {
    deal: chosen,
    info,
    product,
    regularBasePrice,
    dealBasePrice: priced.price,
    discountPct: priced.discountPct,
    remainingClaims: remaining,
  };
}

export function attachDealInfo<
  T extends { id?: string; handle?: string; dealInfo?: DealBadgeInfo },
>(products: T[], activeDeal: ActiveDailyDeal | null): T[] {
  if (!activeDeal || products.length === 0) return products;
  const targetId = activeDeal.product.id;
  const targetHandle = activeDeal.product.handle;

  return products.map((product) => {
    const matches =
      (product.id && product.id === targetId) ||
      (product.handle && product.handle === targetHandle);
    return matches ? { ...product, dealInfo: activeDeal.info } : product;
  });
}

export function formatDealBadge(info: Pick<DealBadgeInfo, 'badgeLabel' | 'discountType' | 'discountValue'>): string {
  const offer =
    info.discountType === 'pct'
      ? `${Math.round(info.discountValue)}% OFF`
      : `Rs. ${Math.round(info.discountValue).toLocaleString()} OFF`;
  const prefix = info.badgeLabel?.trim();
  return prefix ? `${prefix} · ${offer}` : offer;
}
