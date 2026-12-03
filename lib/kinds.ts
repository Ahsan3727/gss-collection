import { revalidatePath, revalidateTag } from 'next/cache';
import { connectDB } from '@/lib/db';
import { Category } from '@/lib/models/Category';
import { Kind } from '@/lib/models/Kind';
import { Product } from '@/lib/models/Product';
import {
  attachKindInfo,
  DEFAULT_KINDS,
  type KindRecord,
  type ProductKindInfo,
} from '@/lib/kinds-shared';

export function revalidateKindCaches(): void {
  revalidateTag('kinds');
  revalidateTag('products');
  revalidateTag('categories');
  revalidatePath('/', 'layout');
  revalidatePath('/');
  revalidatePath('/collections', 'layout');
  revalidatePath('/products', 'layout');
  revalidatePath('/sitemap.xml');
}

function normalizeKindRecord(raw: KindRecord): KindRecord {
  return {
    ...raw,
    sizes: Array.isArray(raw.sizes) ? raw.sizes.map(String) : [],
    fixedSize: raw.fixedSize || '',
    cardLabel: raw.cardLabel || raw.name,
    detailLabel: raw.detailLabel || '',
    detailNote: raw.detailNote || '',
    system: Boolean(raw.system),
    active: raw.active !== false,
  };
}

/**
 * Seeds the three built-in product kinds atomically once when the collection is empty so existing
 * rings, bracelets, and loose stones retain identical behaviour without manual setup.
 */
export async function ensureKinds(): Promise<void> {
  await connectDB();
  const count = await Kind.estimatedDocumentCount();
  if (count > 0) return;

  await Promise.all(
    DEFAULT_KINDS.map((doc) =>
      Kind.updateOne({ slug: doc.slug }, { $setOnInsert: doc }, { upsert: true }).catch((err: unknown) => {
        // Ignore duplicate-key races when concurrent requests cold-start an empty collection.
        const code = (err as { code?: number } | null)?.code;
        if (code !== 11000) throw err;
      })
    )
  );
}

/**
 * Direct DB reader (throws on DB errors so unstable_cache callers never cache failures).
 */
export async function loadKinds(includeInactive = false): Promise<KindRecord[]> {
  await ensureKinds();
  const query = includeInactive ? {} : { active: true };
  const rows = await Kind.find(query).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const serialized = JSON.parse(JSON.stringify(rows || [])) as KindRecord[];
  return serialized.map(normalizeKindRecord);
}

export async function loadKindsSafe(): Promise<KindRecord[]> {
  try {
    return await loadKinds(true);
  } catch (err) {
    console.warn('[Kinds] Failed to load kinds, using built-in defaults:', err);
    return DEFAULT_KINDS;
  }
}

export async function withKindInfo<
  T extends { kind?: string; cat?: string; kindInfo?: ProductKindInfo },
>(products: T[]): Promise<(T & { kindInfo: ProductKindInfo })[]> {
  if (products.length === 0) return [];
  const kinds = await loadKindsSafe();
  return attachKindInfo(products, kinds);
}

export async function getKindsWithCounts(): Promise<KindRecord[]> {
  const [kinds, productCounts, categories] = await Promise.all([
    loadKinds(true),
    Product.aggregate<{ _id: string; count: number }>([
      { $group: { _id: '$kind', count: { $sum: 1 } } },
    ]),
    Category.find()
      .select({ _id: 0, slug: 1, defaultKind: 1, homeKindFilter: 1 })
      .lean(),
  ]);

  const prodMap = new Map<string, number>();
  for (const row of productCounts) {
    if (row._id) prodMap.set(String(row._id).toLowerCase(), row.count);
  }

  const catRefs = new Map<string, Set<string>>();
  const trackCatRef = (kindSlug: string | undefined, catSlug: string) => {
    const clean = (kindSlug || '').toLowerCase().trim();
    if (!clean || clean === 'all') return;
    let set = catRefs.get(clean);
    if (!set) {
      set = new Set();
      catRefs.set(clean, set);
    }
    set.add(catSlug);
  };
  for (const cat of categories) {
    trackCatRef(cat.defaultKind, cat.slug);
    trackCatRef(cat.homeKindFilter, cat.slug);
  }

  return kinds.map((kind) => ({
    ...kind,
    productCount: prodMap.get(kind.slug) ?? 0,
    categoryCount: catRefs.get(kind.slug)?.size ?? 0,
  }));
}
