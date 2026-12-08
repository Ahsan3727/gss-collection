import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import ProductGrid from '@/components/store/ProductGrid';
import CollectionFilters from '@/components/store/CollectionFilters';
import { buildCollectionHref } from '@/lib/collection-url';
import { getCategoryBySlug } from '@/lib/categories';
import {
  COLLECTION_PAGE_SIZE,
  getCollectionProducts,
  getCollectionStoneFacets,
  getStaticPageBySlug,
} from '@/lib/catalogue';
import { STONES } from '@/lib/constants';
import { getSiteUrl } from '@/lib/env';

export const revalidate = 300;

interface CollectionPageProps {
  params: Promise<{ handle: string }>;
  searchParams?: Promise<{
    stone?: string;
    sort?: string;
    page?: string;
    price?: string;
    inStock?: string;
  }>;
}

const BUILTIN_TITLES: Record<string, { title: string; subtitle: string; desc: string }> = {
  all: {
    title: 'All Fine Jewellery',
    subtitle: 'The Complete Catalogue',
    desc: 'Explore handcrafted 925 sterling silver rings, bracelets, and earth-mined gemstones.',
  },
  'new-arrivals': {
    title: 'New Arrivals',
    subtitle: 'Latest Studio Additions',
    desc: 'Freshly cast and set sterling silver pieces from our master artisan workshop.',
  },
  'best-sellers': {
    title: 'Best Sellers',
    subtitle: 'Customer Favorites',
    desc: 'Our most cherished and requested gemstone rings and silver signets.',
  },
  sale: {
    title: 'Curated Offers',
    subtitle: 'Special Values',
    desc: 'Limited pieces offered with special pricing while atelier stock lasts.',
  },
};

interface CollectionMetaResult {
  title: string;
  subtitle: string;
  desc: string;
  redirectTo?: string;
  guidePageSlug?: string;
}

async function resolveCollectionMeta(handle: string): Promise<CollectionMetaResult | null> {
  const lower = handle.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(BUILTIN_TITLES, lower)) {
    return BUILTIN_TITLES[lower];
  }

  const dbCategory = await getCategoryBySlug(lower);
  if (dbCategory) {
    if (dbCategory.targetType === 'page' && dbCategory.pageSlug) {
      return {
        title: dbCategory.name,
        subtitle: dbCategory.subtitle || 'Information',
        desc: dbCategory.description || dbCategory.name,
        redirectTo: `/pages/${dbCategory.pageSlug}`,
      };
    }
    return {
      title: dbCategory.name,
      subtitle: dbCategory.subtitle || 'Collection',
      desc:
        dbCategory.description ||
        `Explore handcrafted ${dbCategory.name.toLowerCase()} in 925 sterling silver with natural untreated gemstones.`,
      guidePageSlug: dbCategory.pageSlug || undefined,
    };
  }

  const matchedStone = Object.values(STONES).find(
    (s) => s.handle === lower || s.name.toLowerCase() === lower.replace(/-/g, ' ')
  );
  const stoneByKey = Object.prototype.hasOwnProperty.call(STONES, lower) ? STONES[lower] : undefined;
  const stone = stoneByKey || matchedStone;

  if (stone) {
    return {
      title: `${stone.name} Collection`,
      subtitle: 'Natural Gemstone',
      desc: `${stone.blurb} Set in handcrafted 925 sterling silver.`,
    };
  }

  return null;
}

function resolvePriceRange(priceParam: string): { minPrice?: number; maxPrice?: number } {
  if (priceParam === 'under-10k') return { maxPrice: 10000 };
  if (priceParam === '10k-20k') return { minPrice: 10000, maxPrice: 20000 };
  if (priceParam === '20k-plus') return { minPrice: 20000 };
  return {};
}

export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { handle: rawHandle } = await params;
  const handle = rawHandle.toLowerCase();
  const info = await resolveCollectionMeta(handle);
  if (!info) {
    return { title: 'Collection Not Found' };
  }
  return {
    title: info.title,
    description: info.desc,
    alternates: {
      canonical: info.redirectTo || `/collections/${handle}`,
    },
    openGraph: {
      title: `${info.title} | GSS Collection`,
      description: info.desc,
      url: info.redirectTo || `/collections/${handle}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${info.title} | GSS Collection`,
      description: info.desc,
    },
  };
}

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const [{ handle: rawHandle }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ?? Promise.resolve(undefined),
  ]);
  const handle = rawHandle.toLowerCase();
  const info = await resolveCollectionMeta(handle);

  if (!info) {
    notFound();
  }
  if (info.redirectTo) {
    redirect(info.redirectTo);
  }

  const activeStone = (resolvedSearchParams?.stone || '').toLowerCase().trim();
  const activeSort = resolvedSearchParams?.sort || 'newest';
  const activePrice = (resolvedSearchParams?.price || '').trim();
  const inStockOnly = resolvedSearchParams?.inStock === '1';
  const currentPage = Math.max(1, parseInt(resolvedSearchParams?.page || '1', 10) || 1);
  const priceBounds = resolvePriceRange(activePrice);

  const [{ products, total, page, totalPages }, stoneFacets, guidePage] = await Promise.all([
    getCollectionProducts(handle, activeStone, activeSort, currentPage, COLLECTION_PAGE_SIZE, {
      ...priceBounds,
      inStock: inStockOnly,
    }),
    getCollectionStoneFacets(handle),
    info.guidePageSlug ? getStaticPageBySlug(info.guidePageSlug) : Promise.resolve(null),
  ]);

  const siteUrl = getSiteUrl();
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      {
        '@type': 'ListItem',
        position: 2,
        name: info.title,
        item: `${siteUrl}/collections/${handle}`,
      },
    ],
  };

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: info.title,
    numberOfItems: total,
    itemListElement: products.map((product, index) => ({
      '@type': 'ListItem',
      position: (page - 1) * COLLECTION_PAGE_SIZE + index + 1,
      url: `${siteUrl}/products/${product.handle}`,
      name: product.title,
    })),
  };

  const filterState = {
    stone: activeStone,
    sort: activeSort,
    price: activePrice,
    inStock: inStockOnly,
  };

  const startItem = total === 0 ? 0 : (page - 1) * COLLECTION_PAGE_SIZE + 1;
  const endItem = Math.min(total, page * COLLECTION_PAGE_SIZE);

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-10 md:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />

      <div className="border-b border-line pb-6 mb-8">
        <span className="text-xs font-semibold tracking-[0.2em] uppercase text-ink-2 block mb-1.5">
          {info.subtitle}
        </span>
        <h1 className="font-display text-3xl md:text-5xl font-normal text-ink mb-2">
          {info.title}
        </h1>
        <p className="text-sm text-ink-2 max-w-xl leading-relaxed">{info.desc}</p>
        {guidePage && (
          <div className="mt-4">
            <Link
              href={`/pages/${guidePage.slug}`}
              className="inline-flex items-center min-h-[44px] px-4 border border-ink text-xs uppercase tracking-[0.14em] font-semibold text-ink hover:bg-ink hover:text-white transition-colors"
            >
              {guidePage.title} →
            </Link>
          </div>
        )}

        <CollectionFilters
          handle={handle}
          facets={stoneFacets}
          state={filterState}
          total={total}
        />
      </div>

      {products.length > 0 ? (
        <>
          <div className="text-xs text-ink-2 mb-2">
            Showing {startItem}–{endItem} of {total} piece{total === 1 ? '' : 's'}
          </div>
          <ProductGrid products={products} />

          {totalPages > 1 && (
            <nav
              aria-label="Collection pagination"
              className="mt-10 pt-6 border-t border-line flex items-center justify-between gap-4"
            >
              {page > 1 ? (
                <Link
                  href={buildCollectionHref(handle, { ...filterState, page: page - 1 })}
                  className="border border-line px-5 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-medium text-ink hover:border-ink"
                >
                  ← Previous
                </Link>
              ) : (
                <span />
              )}

              <span className="text-xs text-ink-2">
                Page {page} of {totalPages}
              </span>

              {page < totalPages ? (
                <Link
                  href={buildCollectionHref(handle, { ...filterState, page: page + 1 })}
                  className="bg-ink text-white px-5 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-medium hover:bg-neutral-800"
                >
                  Next Page →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      ) : (
        <div className="py-16 text-center max-w-md mx-auto">
          <p className="font-display text-2xl text-ink mb-2">No items found</p>
          <p className="text-xs text-ink-2 mb-6">
            There are currently no pieces matching your selected filter criteria.
          </p>
          <Link
            href={`/collections/${handle}`}
            className="inline-flex items-center justify-center min-h-[44px] px-5 border border-ink text-xs uppercase tracking-wider text-ink hover:bg-ground"
          >
            Clear Filters
          </Link>
        </div>
      )}
    </div>
  );
}
