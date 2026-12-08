import { unstable_cache } from 'next/cache';
import { connectDB } from '@/lib/db';
import { ensureCategories, getActiveCategories, loadCategories } from '@/lib/categories';
import { getActiveDailyDeal, withDealInfo } from '@/lib/deals';
import { attachDealInfo } from '@/lib/deals-shared';
import { loadKindsSafe } from '@/lib/kinds';
import { attachKindInfo, matchesHomeKindFilter } from '@/lib/kinds-shared';
import { Product } from '@/lib/models/Product';
import { Page } from '@/lib/models/Page';
import { Review } from '@/lib/models/Review';
import { STONES } from '@/lib/constants';
import {
  DEFAULT_CATEGORY_SLUGS,
  type HomeCategoryShowcase,
  type PageRecord,
  type ProductRecord,
  type ReviewRecord,
} from '@/lib/types';

export const COLLECTION_PAGE_SIZE = 12;
export const HOME_CATEGORY_VISIBLE_LIMIT = 3;

export const STATIC_COLLECTION_HANDLES = new Set([
  'all',
  ...DEFAULT_CATEGORY_SLUGS,
  'new-arrivals',
  'best-sellers',
  'sale',
]);

export function isValidCollectionHandle(handle: string): boolean {
  const lower = handle.toLowerCase();
  if (STATIC_COLLECTION_HANDLES.has(lower)) return true;
  if (Object.prototype.hasOwnProperty.call(STONES, lower)) return true;
  return Object.values(STONES).some((s) => s.handle === lower);
}

const STONE_HANDLE_TO_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(STONES).flatMap(([key, def]) => [
    [key, key],
    [def.handle, key],
  ])
);

const getCachedHomeFeatured = unstable_cache(
  async (): Promise<ProductRecord[]> => {
    await connectDB();
    const [products, kinds] = await Promise.all([
      Product.find({ status: 'active' }).sort({ createdAt: -1 }).limit(8).lean(),
      loadKindsSafe(),
    ]);
    const serialized = JSON.parse(JSON.stringify(products || [])) as ProductRecord[];
    return attachKindInfo(serialized, kinds);
  },
  ['home-featured-products'],
  { tags: ['products', 'kinds'], revalidate: 300 }
);

export async function getHomeFeaturedProducts(): Promise<ProductRecord[]> {
  const products = await getCachedHomeFeatured();
  return withDealInfo(products);
}

/**
 * Picks 4 product photo URLs for a category's More+ collage background.
 * Prioritizes additional unseen items in the same category (#4..#7), then visible category
 * items (#1..#3), then active store fallback photos so all 4 collage cells stay populated.
 */
export function selectMoreCollagePhotos(
  categoryItems: Pick<ProductRecord, 'photos'>[],
  fallbackPhotos: string[] = []
): string[] {
  const picked: string[] = [];
  const pushUnique = (url?: string) => {
    const clean = url?.trim();
    if (clean && !picked.includes(clean)) {
      picked.push(clean);
    }
  };

  for (const item of categoryItems.slice(HOME_CATEGORY_VISIBLE_LIMIT)) {
    pushUnique(item.photos?.[0]);
    if (picked.length >= 4) return picked.slice(0, 4);
  }
  for (const item of categoryItems) {
    for (const url of item.photos || []) {
      pushUnique(url);
      if (picked.length >= 4) return picked.slice(0, 4);
    }
  }
  for (const url of fallbackPhotos) {
    pushUnique(url);
    if (picked.length >= 4) return picked.slice(0, 4);
  }

  // If the entire database has 1..3 photos total, cycle them so the 2x2 mosaic still renders cleanly.
  if (picked.length > 0) {
    const base = [...picked];
    while (picked.length < 4) {
      picked.push(base[picked.length % base.length]);
    }
  }
  return picked.slice(0, 4);
}

const getCachedHomeCategoryShowcases = unstable_cache(
  async (): Promise<HomeCategoryShowcase[]> => {
    await connectDB();
    const [rawCategories, kinds] = await Promise.all([loadCategories(false), loadKindsSafe()]);
    const activeCategories = rawCategories.filter(
      (c) => c.targetType !== 'page' && c.showOnHome
    );
    if (activeCategories.length === 0) return [];

    const slugs = activeCategories.map((c) => c.slug);
    const [grouped, photoPool] = await Promise.all([
      Product.aggregate<{ _id: string; items: (ProductRecord & { totalStock?: number })[] }>([
        { $match: { status: 'active', cat: { $in: slugs } } },
        { $sort: { sortOrder: 1, sold: -1, createdAt: -1 } },
        {
          $project: {
            _id: 0,
            id: 1,
            handle: 1,
            title: 1,
            setting: 1,
            cat: 1,
            kind: 1,
            base: 1,
            compareAt: 1,
            stones: 1,
            photos: { $slice: ['$photos', 2] },
            status: 1,
            sortOrder: 1,
            sold: 1,
            createdAt: 1,
            totalStock: {
              $sum: {
                $map: {
                  input: { $ifNull: ['$variants', []] },
                  as: 'v',
                  in: { $ifNull: ['$$v.stock', 0] },
                },
              },
            },
          },
        },
        { $group: { _id: '$cat', items: { $push: '$$ROOT' } } },
      ]),
      Product.find({ status: 'active', 'photos.0': { $exists: true } })
        .sort({ sortOrder: 1, sold: -1, createdAt: -1 })
        .limit(12)
        .select({ _id: 0, photos: 1 })
        .lean(),
    ]);

    const fallbackPhotos = (photoPool || [])
      .map((p) => p.photos?.[0])
      .filter((url): url is string => Boolean(url && url.trim()));

    const itemsByCat = new Map<string, ProductRecord[]>();
    for (const row of grouped) {
      if (row._id) itemsByCat.set(String(row._id).toLowerCase(), row.items || []);
    }

    const showcases: HomeCategoryShowcase[] = [];
    for (const cfg of activeCategories) {
      const catItems = itemsByCat.get(cfg.slug) || [];
      const filtered = catItems.filter((p) => matchesHomeKindFilter(p, cfg.homeKindFilter));
      if (filtered.length === 0) continue;

      const serialized = JSON.parse(JSON.stringify(filtered.slice(0, 7))) as ProductRecord[];
      showcases.push({
        handle: cfg.slug,
        title: cfg.name,
        subtitle: cfg.subtitle,
        href: `/collections/${cfg.slug}`,
        totalCount: filtered.length,
        products: attachKindInfo(serialized.slice(0, HOME_CATEGORY_VISIBLE_LIMIT), kinds),
        collagePhotos: selectMoreCollagePhotos(serialized, fallbackPhotos),
      });
    }

    return showcases;
  },
  ['home-category-showcases'],
  { tags: ['products', 'categories', 'kinds'], revalidate: 300 }
);

export async function getHomeCategoryShowcases(): Promise<HomeCategoryShowcase[]> {
  const [showcases, activeDeal] = await Promise.all([
    getCachedHomeCategoryShowcases(),
    getActiveDailyDeal(),
  ]);
  if (!activeDeal || showcases.length === 0) return showcases;
  return showcases.map((showcase) => ({
    ...showcase,
    products: attachDealInfo(showcase.products, activeDeal),
  }));
}

export interface CollectionQueryResult {
  products: ProductRecord[];
  total: number;
  page: number;
  totalPages: number;
}

export interface CollectionFilterOptions {
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
}

export interface StoneFacet {
  key: string;
  label: string;
  color: string;
  count: number;
}

function buildBaseCollectionQuery(
  handle: string,
  activeCats: Array<{ slug: string; targetType?: string }>
): Record<string, unknown> {
  const query: Record<string, unknown> = { status: 'active' };
  if (handle === 'sale') {
    query.compareAt = { $exists: true, $ne: null };
  } else if (handle !== 'all' && handle !== 'new-arrivals' && handle !== 'best-sellers') {
    if (activeCats.some((c) => c.slug === handle && c.targetType !== 'page')) {
      query.cat = handle;
    } else {
      const mappedKey = STONE_HANDLE_TO_KEY[handle] || handle.replace(/-/g, '');
      query.stones = { $in: [handle, mappedKey] };
    }
  }
  return query;
}

export async function getCollectionStoneFacets(rawHandle: string): Promise<StoneFacet[]> {
  const handle = rawHandle.toLowerCase();
  return unstable_cache(
    async (): Promise<StoneFacet[]> => {
      await connectDB();
      await ensureCategories();
      const activeCats = await getActiveCategories();
      const baseQuery = buildBaseCollectionQuery(handle, activeCats);

      const rows = await Product.aggregate<{ _id: string; count: number }>([
        { $match: baseQuery },
        { $unwind: '$stones' },
        {
          $group: {
            _id: { $toLower: '$stones' },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 20 },
      ]);

      return rows
        .filter((r) => Boolean(r._id && String(r._id).trim()))
        .map((r) => {
          const key = String(r._id).trim();
          const compact = key.replace(/[\s_-]+/g, '');
          const def =
            STONES[key] ||
            STONES[compact] ||
            Object.values(STONES).find((s) => s.handle === key);
          return {
            key,
            label: def?.name || key.charAt(0).toUpperCase() + key.slice(1).replace(/-/g, ' '),
            color: def?.color || '#6E6E6E',
            count: r.count,
          };
        });
    },
    ['collection-stone-facets', handle],
    { tags: ['products', 'categories'], revalidate: 300 }
  )();
}

export async function getCollectionProducts(
  rawHandle: string,
  stone?: string,
  sort = 'newest',
  page = 1,
  limit = COLLECTION_PAGE_SIZE,
  filters?: CollectionFilterOptions
): Promise<CollectionQueryResult> {
  const handle = rawHandle.toLowerCase();
  const safeStone = (stone || '').toLowerCase().trim();
  const safeSort = sort || 'newest';
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(48, Math.max(1, limit));
  const minPrice =
    filters?.minPrice !== undefined && Number.isFinite(filters.minPrice) && filters.minPrice > 0
      ? Math.floor(filters.minPrice)
      : 0;
  const maxPrice =
    filters?.maxPrice !== undefined && Number.isFinite(filters.maxPrice) && filters.maxPrice > 0
      ? Math.floor(filters.maxPrice)
      : 0;
  const inStockOnly = Boolean(filters?.inStock);

  const result = await unstable_cache(
    async (): Promise<CollectionQueryResult> => {
      await connectDB();
      await ensureCategories();
      const activeCats = await getActiveCategories();
      const query = buildBaseCollectionQuery(handle, activeCats);

      if (safeStone) {
        const mappedSafe = STONE_HANDLE_TO_KEY[safeStone] || safeStone;
        const stoneCond =
          mappedSafe !== safeStone ? { $in: [safeStone, mappedSafe] } : safeStone;
        if (query.stones) {
          query.$and = [{ stones: query.stones }, { stones: stoneCond }];
          delete query.stones;
        } else {
          query.stones = stoneCond;
        }
      }

      if (minPrice > 0 || maxPrice > 0) {
        const priceRange: Record<string, number> = {};
        if (minPrice > 0) priceRange.$gte = minPrice;
        if (maxPrice > 0) priceRange.$lte = maxPrice;
        query.base = priceRange;
      }

      if (inStockOnly) {
        query['variants.stock'] = { $gt: 0 };
      }

      let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
      if (safeSort === 'price-asc') sortOption = { base: 1 };
      else if (safeSort === 'price-desc') sortOption = { base: -1 };
      else if (safeSort === 'best' || handle === 'best-sellers') sortOption = { sold: -1 };

      const [total, rawProducts, kinds] = await Promise.all([
        Product.countDocuments(query),
        Product.find(query)
          .sort(sortOption)
          .skip((safePage - 1) * safeLimit)
          .limit(safeLimit)
          .lean(),
        loadKindsSafe(),
      ]);

      const serialized = JSON.parse(JSON.stringify(rawProducts || [])) as ProductRecord[];
      return {
        products: attachKindInfo(serialized, kinds),
        total,
        page: safePage,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      };
    },
    [
      'collection-products',
      handle,
      safeStone,
      safeSort,
      String(safePage),
      String(safeLimit),
      String(minPrice),
      String(maxPrice),
      inStockOnly ? '1' : '0',
    ],
    { tags: ['products', 'categories', 'kinds'], revalidate: 300 }
  )();
  return {
    ...result,
    products: await withDealInfo(result.products),
  };
}

export async function getProductByHandle(handle: string): Promise<ProductRecord | null> {
  try {
    const product = await unstable_cache(
      async () => {
        await connectDB();
        const [doc, kinds] = await Promise.all([
          Product.findOne({ handle, status: 'active' }).lean(),
          loadKindsSafe(),
        ]);
        if (!doc) return null;
        const serialized = JSON.parse(JSON.stringify(doc)) as ProductRecord;
        return attachKindInfo([serialized], kinds)[0];
      },
      ['product', handle],
      { tags: ['products', 'kinds', `product:${handle}`], revalidate: 300 }
    )();
    if (!product) return null;
    const [withDeal] = await withDealInfo([product]);
    return withDeal;
  } catch (err) {
    console.error('[Product Detail] DB read failed:', err);
    return null;
  }
}

export async function getRelatedProducts(
  cat: string,
  currentHandle: string
): Promise<ProductRecord[]> {
  try {
    const related = await unstable_cache(
      async () => {
        await connectDB();
        const [docs, kinds] = await Promise.all([
          Product.find({
            cat,
            handle: { $ne: currentHandle },
            status: 'active',
          })
            .limit(4)
            .lean(),
          loadKindsSafe(),
        ]);
        const serialized = JSON.parse(JSON.stringify(docs || [])) as ProductRecord[];
        return attachKindInfo(serialized, kinds);
      },
      ['related-products', cat, currentHandle],
      { tags: ['products', 'kinds'], revalidate: 300 }
    )();
    return withDealInfo(related);
  } catch (err) {
    console.error('[Related Products] DB read failed:', err);
    return [];
  }
}

export async function getApprovedReviews(productId: string): Promise<ReviewRecord[]> {
  try {
    return await unstable_cache(
      async () => {
        await connectDB();
        const list = await Review.find({ productId, approved: true })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean();
        return JSON.parse(JSON.stringify(list || [])) as ReviewRecord[];
      },
      ['product-reviews', productId],
      { tags: [`reviews:${productId}`], revalidate: 300 }
    )();
  } catch (err) {
    console.error('[Product Reviews] DB read failed:', err);
    return [];
  }
}

export async function getStaticPageBySlug(slug: string): Promise<PageRecord | null> {
  try {
    return await unstable_cache(
      async () => {
        await connectDB();
        const doc = await Page.findOne({ slug }).lean();
        return doc ? (JSON.parse(JSON.stringify(doc)) as PageRecord) : null;
      },
      ['page', slug],
      { tags: ['pages', `page:${slug}`], revalidate: 3600 }
    )();
  } catch (err) {
    console.error(`[Page] Failed to fetch page ${slug}:`, err);
    return null;
  }
}
