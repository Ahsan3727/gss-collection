import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { connectDB } from '@/lib/db';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Product } from '@/lib/models/Product';
import {
  attachDealInfo,
  resolveActiveDealFromPool,
  type ActiveDailyDeal,
  type DealBadgeInfo,
  type DealProductSnapshot,
  type DealRecord,
} from '@/lib/deals-shared';
import { readDeltaMap } from '@/lib/product-write';
import { attachKindInfo } from '@/lib/kinds-shared';
import { loadKindsSafe } from '@/lib/kinds';

interface CachedDealPool {
  deals: DealRecord[];
  products: DealProductSnapshot[];
}

export function revalidateDealCaches(): void {
  revalidateTag('deals');
  revalidateTag('products');
  revalidatePath('/');
  revalidatePath('/deals');
  revalidatePath('/collections', 'layout');
  revalidatePath('/products', 'layout');
  revalidatePath('/sitemap.xml');
}

function serializeDealPool(
  rawDeals: unknown[],
  rawProducts: Record<string, unknown>[],
  kinds: Awaited<ReturnType<typeof loadKindsSafe>>
): CachedDealPool {
  const deals = JSON.parse(JSON.stringify(rawDeals || [])) as DealRecord[];
  const serializedProducts = rawProducts.map((doc) => ({
    id: String(doc.id || doc.handle || ''),
    handle: String(doc.handle || ''),
    title: String(doc.title || ''),
    setting: String(doc.setting || '925 Sterling Silver'),
    cat: String(doc.cat || ''),
    kind: typeof doc.kind === 'string' ? doc.kind : undefined,
    base: Number(doc.base) || 0,
    compareAt: typeof doc.compareAt === 'number' ? doc.compareAt : undefined,
    stones: Array.isArray(doc.stones) ? doc.stones.map(String) : [],
    sizes: Array.isArray(doc.sizes) ? doc.sizes.map(String) : [],
    photos: Array.isArray(doc.photos) ? doc.photos.map(String) : [],
    status: typeof doc.status === 'string' ? doc.status : undefined,
    variants: Array.isArray(doc.variants)
      ? (doc.variants as DealProductSnapshot['variants'])
      : undefined,
    stoneDeltas: readDeltaMap(doc.stoneDeltas),
    inventory: readDeltaMap(doc.inventory),
  }));

  const products = attachKindInfo(serializedProducts, kinds);
  return { deals, products };
}

/** Direct DB reader for deal pool (throws on DB failures; used uncached in checkout/orders). */
export async function loadDealCandidates(): Promise<CachedDealPool> {
  await connectDB();
  const rawDeals = await DailyDeal.find({ active: true })
    .sort({ sortOrder: 1, startsAt: -1 })
    .lean();

  if (!rawDeals || rawDeals.length === 0) {
    return { deals: [], products: [] };
  }

  const productIds = Array.from(new Set(rawDeals.map((d) => String(d.productId)).filter(Boolean)));
  const productHandles = Array.from(
    new Set(rawDeals.map((d) => String(d.productHandle)).filter(Boolean))
  );

  const [rawProducts, kinds] = await Promise.all([
    Product.find({
      status: 'active',
      $or: [{ id: { $in: productIds } }, { handle: { $in: productHandles } }],
    }).lean(),
    loadKindsSafe(),
  ]);

  return serializeDealPool(
    rawDeals,
    rawProducts as unknown as Record<string, unknown>[],
    kinds
  );
}

const getCachedDealCandidates = unstable_cache(loadDealCandidates, ['daily-deal-candidates'], {
  tags: ['deals', 'products', 'kinds'],
  revalidate: 300,
});

function resolvePool(pool: CachedDealPool, now: Date): ActiveDailyDeal | null {
  if (!pool.deals.length || !pool.products.length) return null;
  const byKey = new Map<string, DealProductSnapshot>();
  for (const prod of pool.products) {
    if (prod.id) byKey.set(prod.id, prod);
    if (prod.handle) byKey.set(prod.handle, prod);
  }
  return resolveActiveDealFromPool(pool.deals, byKey, now);
}

/**
 * Resolves today's active deal using real server `now` outside `unstable_cache`
 * so midnight PKT expirations and activations take effect immediately.
 */
export async function getActiveDailyDeal(now: Date = new Date()): Promise<ActiveDailyDeal | null> {
  try {
    const pool = await getCachedDealCandidates();
    return resolvePool(pool, now);
  } catch (err) {
    console.warn('[DailyDeal] Failed to resolve active deal:', err);
    return null;
  }
}

/** Uncached reader for security-critical routes (/api/orders, /api/cart/validate, /api/discounts/validate). */
export async function getActiveDailyDealLive(now: Date = new Date()): Promise<ActiveDailyDeal | null> {
  const pool = await loadDealCandidates();
  return resolvePool(pool, now);
}

export async function getUpcomingScheduledDeals(now: Date = new Date()): Promise<ActiveDailyDeal[]> {
  try {
    const pool = await getCachedDealCandidates();
    const byKey = new Map<string, DealProductSnapshot>();
    for (const prod of pool.products) {
      if (prod.id) byKey.set(prod.id, prod);
      if (prod.handle) byKey.set(prod.handle, prod);
    }

    const upcoming = pool.deals
      .filter((d) => d.active && d.mode === 'scheduled' && new Date(d.startsAt).getTime() > now.getTime())
      .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
      .slice(0, 3);

    const out: ActiveDailyDeal[] = [];
    for (const deal of upcoming) {
      const resolved = resolveActiveDealFromPool(
        [{ ...deal, mode: 'scheduled' }],
        byKey,
        new Date(deal.startsAt)
      );
      if (resolved) out.push(resolved);
    }
    return out;
  } catch {
    return [];
  }
}

export async function withDealInfo<
  T extends { id?: string; handle?: string; dealInfo?: DealBadgeInfo },
>(products: T[], now: Date = new Date()): Promise<T[]> {
  if (products.length === 0) return products;
  const active = await getActiveDailyDeal(now);
  return attachDealInfo(products, active);
}
