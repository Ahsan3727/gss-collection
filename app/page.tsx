import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import ProductGrid from '@/components/store/ProductGrid';
import DailyDealShowcase from '@/components/store/DailyDealShowcase';
import { Reveal } from '@/components/store/Motion';
import { getHomeCategoryShowcases } from '@/lib/catalogue';
import { getActiveDailyDeal } from '@/lib/deals';
import { formatMoney } from '@/lib/money';
import { getStoreSettings } from '@/lib/settings';
import { DEFAULT_HERO, type HomeCategoryShowcase } from '@/lib/types';

export const revalidate = 60;

export const metadata: Metadata = {
  title: {
    absolute: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
  },
  description:
    'Shop handcrafted 925 sterling silver rings for ladies and gents, set with untreated natural gemstones. Cash on delivery across Pakistan.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'GSS Collection',
    title: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
    description:
      'Shop handcrafted 925 sterling silver rings for ladies and gents, set with untreated natural gemstones. Cash on delivery across Pakistan.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
    description:
      'Shop handcrafted 925 sterling silver rings for ladies and gents, set with untreated natural gemstones. Cash on delivery across Pakistan.',
  },
};

export default async function HomePage() {
  const [settings, activeDeal, showcasesResult] = await Promise.all([
    getStoreSettings(),
    getActiveDailyDeal(),
    getHomeCategoryShowcases()
      .then((data) => ({ data, error: false as const }))
      .catch((err) => {
        console.error('[HomePage] Failed to load category showcases:', err);
        return { data: [] as HomeCategoryShowcase[], error: true as const };
      }),
  ]);

  const showcases = showcasesResult.data;
  const loadError = showcasesResult.error;
  const hero = settings.hero ?? DEFAULT_HERO;
  const secondaryCategory = showcases.find((s) => s.handle !== 'ladies') || showcases[0];

  const allHomeProducts = showcases.flatMap((s) => s.products);
  const spotlight =
    allHomeProducts.find((p) => p.photos && p.photos.length > 0) || allHomeProducts[0];
  const hasCustomHeroImage = Boolean(hero.imageUrl && hero.imageUrl.trim().length > 0);
  const heroImageSrc = hasCustomHeroImage ? hero.imageUrl.trim() : spotlight?.photos?.[0];
  const heroImageAlt = hasCustomHeroImage
    ? hero.imageAlt?.trim() || hero.headline
    : spotlight?.title || 'Handcrafted 925 sterling silver gemstone ring';
  const rawHeroLink = hero.linkHref?.trim() || '';
  const isKnownStoreHref =
    rawHeroLink === '/' ||
    rawHeroLink === '/deals' ||
    rawHeroLink === '/search' ||
    rawHeroLink === '/wishlist' ||
    rawHeroLink === '/track-order' ||
    rawHeroLink === '/cart' ||
    rawHeroLink.startsWith('/collections/') ||
    rawHeroLink.startsWith('/products/') ||
    rawHeroLink.startsWith('/pages/');
  const heroLinkHref = hasCustomHeroImage
    ? isKnownStoreHref
      ? rawHeroLink
      : '/collections/all'
    : spotlight
      ? `/products/${spotlight.handle}`
      : '/collections/all';

  return (
    <div className="pb-16">
      {/* Mobile-first Editorial Hero (copy & picture configurable in /admin/settings) */}
      <section className="bg-ink text-white py-8 md:py-16 overflow-hidden">
        <div className="max-w-site mx-auto px-4 md:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center">
          {/* Hero product or custom campaign image: shown at top on phones */}
          <div className="md:col-span-5 md:order-2">
            <Link
              href={heroLinkHref}
              className="group block relative aspect-[4/3] sm:aspect-square w-full max-w-md mx-auto bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden shadow-2xl"
            >
              {heroImageSrc ? (
                <Image
                  src={heroImageSrc}
                  alt={heroImageAlt}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 440px"
                  className="object-cover animate-hero-ken group-hover:scale-105 transition-transform duration-700 ease-luxury"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <span className="font-display text-3xl tracking-widest uppercase text-white mb-2">
                    Pure Silver
                  </span>
                  <span className="text-xs tracking-[0.2em] text-neutral-300 uppercase">
                    Hallmarked 925
                  </span>
                </div>
              )}
              {hasCustomHeroImage && hero.price && hero.price > 0 ? (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex items-end justify-between gap-3 text-white">
                  <div className="min-w-0">
                    <span className="text-xs uppercase tracking-wider text-neutral-200 block">
                      Featured Piece
                    </span>
                    <span className="font-display text-lg font-medium line-clamp-1">
                      {hero.eyebrow || 'Signature Piece'}
                    </span>
                  </div>
                  <span className="text-base sm:text-lg font-semibold shrink-0">
                    {formatMoney(hero.price)}
                  </span>
                </div>
              ) : (
                !hasCustomHeroImage &&
                spotlight && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex items-end justify-between gap-3 text-white">
                    <div className="min-w-0">
                      <span className="text-xs uppercase tracking-wider text-neutral-200 block">
                        Featured Piece
                      </span>
                      <span className="font-display text-lg font-medium line-clamp-1">
                        {spotlight.title}
                      </span>
                    </div>
                    <span className="text-sm sm:text-base font-semibold shrink-0">
                      {formatMoney(hero.price && hero.price > 0 ? hero.price : spotlight.base)}
                    </span>
                  </div>
                )
              )}
            </Link>
          </div>

          <div className="md:col-span-7 md:order-1 text-center md:text-left">
            {hero.eyebrow && (
              <span className="text-xs font-semibold tracking-[0.2em] uppercase text-neutral-300 mb-2 block animate-hero-up">
                {hero.eyebrow}
              </span>
            )}
            <h1
              className="font-display text-3xl sm:text-5xl md:text-6xl font-normal tracking-tight leading-[1.08] mb-4 animate-hero-up"
              style={{ animationDelay: '80ms' }}
            >
              {hero.headline}
            </h1>
            {hero.description && (
              <p
                className="text-neutral-200 text-sm sm:text-base md:text-lg font-light leading-relaxed mb-6 max-w-xl mx-auto md:mx-0 animate-hero-up"
                style={{ animationDelay: '150ms' }}
              >
                {hero.description}
              </p>
            )}
            <div
              className="flex flex-wrap gap-3 justify-center md:justify-start animate-hero-up"
              style={{ animationDelay: '220ms' }}
            >
              <Link
                href="/collections/all"
                className="btn-sheen btn-sheen-dark bg-white text-ink text-xs uppercase tracking-[0.18em] font-semibold px-7 min-h-[48px] inline-flex items-center justify-center hover:bg-neutral-200 active:scale-[0.98] transition-all"
              >
                Shop Collection
              </Link>
              <Link
                href={secondaryCategory ? secondaryCategory.href : '/collections/new-arrivals'}
                className="border border-white text-white text-xs uppercase tracking-[0.18em] font-semibold px-7 min-h-[48px] inline-flex items-center justify-center hover:bg-white hover:text-ink active:scale-[0.98] transition-all"
              >
                {secondaryCategory ? secondaryCategory.title : 'New Arrivals'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Deal Showcase */}
      {activeDeal && <DailyDealShowcase deal={activeDeal} />}

      {/* Per-Category 3-Piece Rows + 4-Photo Collage More+ Tiles */}
      <div className="max-w-site mx-auto px-4 md:px-6 pt-6 md:pt-10 divide-y divide-line">
        {loadError ? (
          <div className="py-12 border border-line bg-ground text-center p-6 my-4">
            <p className="font-display text-2xl text-ink mb-2">Catalogue temporarily unavailable</p>
            <p className="text-sm text-ink-2">
              Please refresh in a moment to view our sterling silver jewellery.
            </p>
          </div>
        ) : showcases.length === 0 ? (
          <div className="py-12 text-center text-ink-2">
            <p>No active pieces available right now.</p>
          </div>
        ) : (
          showcases.map((showcase) => (
            <ProductGrid
              key={showcase.handle}
              products={showcase.products}
              title={showcase.title}
              subtitle={showcase.subtitle}
              moreTile={{
                href: showcase.href,
                label: showcase.title,
                totalCount: showcase.totalCount,
                collagePhotos: showcase.collagePhotos,
              }}
            />
          ))
        )}
      </div>

      {/* Compact Trust & Craftsmanship Bar */}
      <section aria-label="Store guarantees" className="max-w-site mx-auto px-4 md:px-6 mt-14">
        <div className="border border-line bg-ground grid grid-cols-2 md:grid-cols-4 gap-6 p-6 md:p-8 text-center">
          <Reveal delay={0} className="flex flex-col items-center">
            <span className="w-9 h-9 rounded-full border border-line bg-white flex items-center justify-center text-ink mb-2.5" aria-hidden="true">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </span>
            <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-ink mb-1">
              Solid 925 Silver
            </h2>
            <p className="text-xs text-ink-2">Never plated, hallmarked purity</p>
          </Reveal>
          <Reveal delay={70} className="flex flex-col items-center">
            <span className="w-9 h-9 rounded-full border border-line bg-white flex items-center justify-center text-ink mb-2.5" aria-hidden="true">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M6 3h12l4 6-10 12L2 9l4-6z" />
              </svg>
            </span>
            <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-ink mb-1">
              Natural Gems
            </h2>
            <p className="text-xs text-ink-2">Authentic mined earth stones</p>
          </Reveal>
          <Reveal delay={140} className="flex flex-col items-center">
            <span className="w-9 h-9 rounded-full border border-line bg-white flex items-center justify-center text-ink mb-2.5" aria-hidden="true">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </span>
            <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-ink mb-1">
              Cash on Delivery
            </h2>
            <p className="text-xs text-ink-2">Available nationwide in Pakistan</p>
          </Reveal>
          <Reveal delay={210} className="flex flex-col items-center">
            <span className="w-9 h-9 rounded-full border border-line bg-white flex items-center justify-center text-ink mb-2.5" aria-hidden="true">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            </span>
            <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-ink mb-1">
              Free Delivery
            </h2>
            <p className="text-xs text-ink-2">Free insured dispatch &amp; velvet box</p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
