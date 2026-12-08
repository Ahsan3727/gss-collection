'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import RingArt from './RingArt';
import DailyCountdown from './DailyCountdown';
import { STONES } from '@/lib/constants';
import { formatMoney } from '@/lib/money';
import { useCart } from '@/lib/cart-context';
import { useWishlist } from '@/lib/wishlist';
import { recordRecentlyViewed } from '@/lib/recently-viewed';
import { productStoneDelta, resolveDealVariantSelection } from '@/lib/pricing';
import { whatsappLink } from '@/lib/contact';
import { formatDealBadge } from '@/lib/deals-shared';
import { inferKindSlug, resolveKindInfo } from '@/lib/kinds-shared';
import type { PageImage, ProductRecord, RingSizesConfig } from '@/lib/types';

const SizeGuideModal = dynamic(() => import('./SizeGuideModal'), {
  ssr: false,
});

const PhotoLightbox = dynamic(() => import('./PhotoLightbox'), {
  ssr: false,
});

export interface ProductDetailClientProps {
  product: ProductRecord;
  whatsappPhone: string;
  siteUrl: string;
  ringSizes?: RingSizesConfig;
  sizeGuideImages?: PageImage[];
}

export default function ProductDetailClient({
  product,
  whatsappPhone,
  siteUrl,
  ringSizes,
  sizeGuideImages,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { addItem } = useCart();
  const { isSaved, toggle: toggleSaved } = useWishlist();

  const stonesList = product.stones && product.stones.length > 0 ? product.stones : ['garnet'];
  const sizesList = product.sizes && product.sizes.length > 0 ? product.sizes : ['7'];

  const [selectedStone, setSelectedStone] = useState<string>(stonesList[0]);
  const [selectedSize, setSelectedSize] = useState<string>(sizesList[0]);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [showSizeModal, setShowSizeModal] = useState<boolean>(false);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [showStickyBar, setShowStickyBar] = useState<boolean>(false);
  const [justAdded, setJustAdded] = useState<boolean>(false);
  const [heartPop, setHeartPop] = useState<boolean>(false);
  const [openAccordion, setOpenAccordion] = useState<string>('craft');

  const galleryRef = useRef<HTMLDivElement>(null);
  const mainCtaRef = useRef<HTMLDivElement>(null);
  const isWishlisted = isSaved(product.handle);

  // Record product view for the Recently Viewed rail
  useEffect(() => {
    recordRecentlyViewed(product.handle);
  }, [product.handle]);

  // Show compact sticky mobile Add-to-Bag bar whenever the main purchase button leaves the screen.
  useEffect(() => {
    const target = mainCtaRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setShowStickyBar(!entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const stoneDef = STONES[selectedStone] || {
    name: selectedStone.charAt(0).toUpperCase() + selectedStone.slice(1),
    handle: selectedStone,
    color: '#8E2A3B',
    mohs: [7, 7] as [number, number],
    delta: 0,
    opaque: false,
    blurb: 'Natural earth-mined gemstone.',
    care: 'Clean with lukewarm soapy water and a soft cloth.',
    words: '',
  };

  // Uses the exact same pricing + stock resolver as POST /api/cart/validate and POST /api/orders.
  const resolved = resolveDealVariantSelection(product, selectedStone, selectedSize);
  const delta = productStoneDelta(product, selectedStone);

  const isAvailablePrice = resolved.price !== null;
  const currentPrice = resolved.price;
  const currentStock = resolved.stock;
  const isOutOfStock = !isAvailablePrice || currentStock <= 0;

  const kindInfo = resolveKindInfo(product);
  const kindSlug = inferKindSlug(product);
  const isRingChart = kindInfo.sizeMode === 'ring-chart';
  const isSizeSelectable = kindInfo.sizeMode === 'ring-chart' || kindInfo.sizeMode === 'list';
  const isStone = kindSlug === 'stone';
  const photos = product.photos || [];
  const hasPhotos = photos.length > 0;
  const coverPhoto = hasPhotos ? photos[activePhotoIdx] || photos[0] : null;

  const scrollToSlide = (idx: number) => {
    const clamped = Math.min(Math.max(0, idx), Math.max(0, photos.length - 1));
    setActivePhotoIdx(clamped);
    const el = galleryRef.current;
    if (!el) return;
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
  };

  const handleGalleryScroll = () => {
    const el = galleryRef.current;
    if (!el || el.clientWidth === 0) return;
    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIdx !== activePhotoIdx && nextIdx >= 0 && nextIdx < photos.length) {
      setActivePhotoIdx(nextIdx);
    }
  };

  const handleAddToCart = () => {
    if (isOutOfStock || currentPrice === null) return;
    addItem({
      productId: product.id || product.handle,
      handle: product.handle,
      title: product.title,
      stone: selectedStone,
      size: selectedSize,
      price: currentPrice,
      ...(resolved.isDeal && resolved.regularPrice
        ? { regularPrice: resolved.regularPrice, isDeal: true }
        : {}),
      maxStock: currentStock,
      photo: coverPhoto || undefined,
      qty: 1,
      sku: resolved.sku,
    });
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
  };

  const handleBuyNow = () => {
    if (isOutOfStock || currentPrice === null) return;
    handleAddToCart();
    router.push('/checkout');
  };

  const toggleWishlist = () => {
    const nowSaved = toggleSaved(product.handle);
    if (nowSaved) {
      setHeartPop(true);
      window.setTimeout(() => setHeartPop(false), 380);
    }
  };

  const cleanBaseUrl = siteUrl.replace(/\/+$/, '');
  const formattedPriceText = currentPrice !== null ? formatMoney(currentPrice) : 'Price unavailable';
  const sizeText =
    selectedSize === 'adj'
      ? 'Adjustable'
      : selectedSize === 'one'
      ? 'Single piece'
      : `Size ${selectedSize}`;
  const waHref = whatsappLink(
    whatsappPhone,
    `Hello GSS Collection, I would like to order: ${product.title} (${stoneDef.name}, ${sizeText}, ${formattedPriceText}). Link: ${cleanBaseUrl}/products/${product.handle}`
  );

  const accordions = [
    {
      id: 'craft',
      title: 'Craftsmanship & Specifications',
      body: (
        <ul className="space-y-1.5 text-xs sm:text-sm text-ink-2">
          <li>
            <span className="font-medium text-ink">Metal:</span>{' '}
            {isStone ? 'Loose natural earth-mined specimen' : 'Solid Hallmarked 925 Sterling Silver'}
          </li>
          <li>
            <span className="font-medium text-ink">Gemstone:</span> {stoneDef.name} (Mohs hardness{' '}
            {stoneDef.mohs.join(' – ')})
          </li>
          {product.weight ? (
            <li>
              <span className="font-medium text-ink">Approximate Weight:</span> {product.weight} g
            </li>
          ) : null}
          {product.width ? (
            <li>
              <span className="font-medium text-ink">Band / Face Width:</span> {product.width} mm
            </li>
          ) : null}
          {resolved.sku ? (
            <li>
              <span className="font-medium text-ink">Atelier SKU:</span>{' '}
              <span className="font-mono">{resolved.sku}</span>
            </li>
          ) : null}
        </ul>
      ),
    },
    {
      id: 'care',
      title: `${stoneDef.name} & 925 Silver Care`,
      body: (
        <div className="space-y-2 text-xs sm:text-sm text-ink-2 leading-relaxed">
          <p>{stoneDef.care}</p>
          <p>
            Store your sterling silver in the provided velvet presentation box away from direct
            perfume, chlorine, and humidity to preserve its mirror finish.
          </p>
        </div>
      ),
    },
    {
      id: 'shipping',
      title: 'Insured Delivery & Returns',
      body: (
        <div className="space-y-2 text-xs sm:text-sm text-ink-2 leading-relaxed">
          <p>
            Dispatched in a signature velvet gift box with tracked courier delivery nationwide
            across Pakistan (2–4 working days). Cash on Delivery and Direct Bank Transfer accepted.
          </p>
          <p>
            Complimentary free delivery is included on every order with no minimum spend.
          </p>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16 items-start">
        {/* Sticky Desktop / Swipeable Mobile Media Gallery */}
        <div className="flex flex-col gap-3 min-w-0 lg:sticky lg:top-32">
          <div className="relative bg-mist border border-line overflow-hidden group">
            {hasPhotos ? (
              <div
                ref={galleryRef}
                tabIndex={0}
                role="region"
                onScroll={handleGalleryScroll}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' && activePhotoIdx < photos.length - 1) {
                    scrollToSlide(activePhotoIdx + 1);
                  } else if (e.key === 'ArrowLeft' && activePhotoIdx > 0) {
                    scrollToSlide(activePhotoIdx - 1);
                  }
                }}
                className="flex w-full snap-x snap-mandatory overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-ink no-scrollbar"
                aria-label="Product gallery"
              >
                {photos.map((photoUrl, idx) => (
                  <div
                    key={`${photoUrl}-${idx}`}
                    className="relative aspect-square w-full shrink-0 snap-center overflow-hidden"
                  >
                    <Image
                      src={photoUrl}
                      alt={`${product.title} view ${idx + 1} with ${stoneDef.name}`}
                      fill
                      priority={idx === 0}
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="object-cover transition-transform duration-700 ease-luxury lg:group-hover:scale-[1.04]"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="relative aspect-square w-full flex items-center justify-center">
                <RingArt setting={product.setting} stone={selectedStone} />
              </div>
            )}

            {/* Desktop Prev/Next Overlay Controls */}
            {hasPhotos && photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollToSlide(activePhotoIdx > 0 ? activePhotoIdx - 1 : photos.length - 1)}
                  aria-label="Previous product photo"
                  className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] items-center justify-center rounded-full bg-white/90 text-ink border border-line shadow-sm opacity-90 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white transition-all duration-200"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSlide(activePhotoIdx < photos.length - 1 ? activePhotoIdx + 1 : 0)}
                  aria-label="Next product photo"
                  className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] items-center justify-center rounded-full bg-white/90 text-ink border border-line shadow-sm opacity-90 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white transition-all duration-200"
                >
                  →
                </button>
              </>
            )}

            {/* Full-screen Zoom Trigger */}
            {hasPhotos && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Open full-screen photo zoom"
                className="absolute bottom-3 left-3 min-h-[40px] px-3 bg-white/92 backdrop-blur-md border border-line text-ink text-xs uppercase tracking-wider font-medium flex items-center gap-1.5 hover:bg-white hover:border-ink transition-colors shadow-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.6"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"
                  />
                </svg>
                <span>Zoom</span>
              </button>
            )}

            {/* Wishlist toggle */}
            <button
              type="button"
              onClick={toggleWishlist}
              aria-pressed={isWishlisted}
              aria-label={
                isWishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`
              }
              className={`absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full backdrop-blur-md transition-colors shadow-sm ${
                isWishlisted ? 'bg-ink text-white' : 'bg-white/90 text-ink hover:bg-white'
              }`}
            >
              <svg
                className={`w-5 h-5 ${heartPop ? 'animate-heart-pop' : ''}`}
                fill={isWishlisted ? 'currentColor' : 'none'}
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
            </button>
          </div>

          {/* Dot indicator + Thumbnail scroll row */}
          {hasPhotos && photos.length > 1 && (
            <>
              <div className="flex justify-center gap-0 sm:hidden" role="group" aria-label="Gallery slides">
                {photos.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    aria-current={activePhotoIdx === idx ? 'true' : undefined}
                    className="min-w-[44px] min-h-[44px] -my-2 inline-flex items-center justify-center"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 rounded-full transition-all duration-300 ease-luxury ${
                        activePhotoIdx === idx ? 'w-5 bg-ink' : 'w-2 bg-neutral-300'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                {photos.map((photo, idx) => (
                  <button
                    key={`${photo}-thumb-${idx}`}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`Select photo ${idx + 1}`}
                    className={`relative w-20 h-20 shrink-0 bg-ground border overflow-hidden transition-all duration-200 ${
                      activePhotoIdx === idx
                        ? 'border-ink ring-1 ring-ink'
                        : 'border-line opacity-75 hover:opacity-100 hover:border-neutral-400'
                    }`}
                  >
                    <Image
                      src={photo}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Product Details & Selection Panel */}
        <div className="flex flex-col min-w-0">
          <span className="text-xs uppercase tracking-[0.18em] text-ink-2 font-medium mb-1.5">
            {kindInfo.detailLabel || kindInfo.cardLabel}
          </span>

          <h1 className="font-display text-3xl md:text-5xl font-normal text-ink mb-4 leading-tight">
            {product.title}
          </h1>

          {resolved.isDeal && product.dealInfo && (
            <div className="mb-4 border border-ink bg-ground px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-ink text-white px-2.5 py-0.5 font-semibold uppercase tracking-wider">
                  {formatDealBadge(product.dealInfo)}
                </span>
                {product.dealInfo.remainingClaims !== undefined && (
                  <span className="text-ink font-medium">
                    {product.dealInfo.remainingClaims} left today
                  </span>
                )}
              </div>
              <DailyCountdown endsAt={product.dealInfo.endsAt} compact />
            </div>
          )}

          {/* Pricing & Stock Status */}
          <div className="flex flex-wrap items-baseline gap-3 mb-5">
            <span className="text-2xl md:text-3xl font-semibold text-ink">
              {currentPrice !== null ? formatMoney(currentPrice) : 'Unavailable'}
            </span>
            {currentPrice !== null && resolved.compareAt && resolved.compareAt > currentPrice && (
              <span className="text-base text-ink-2 line-through">
                {formatMoney(resolved.compareAt)}
              </span>
            )}
            <span
              className={`text-xs px-2.5 py-1 rounded-sm font-semibold ${
                !isAvailablePrice
                  ? 'bg-neutral-200 text-ink'
                  : currentStock <= 0
                  ? 'bg-red-50 text-error'
                  : currentStock <= 3
                  ? 'bg-amber-50 text-gold'
                  : 'bg-emerald-50 text-ok'
              }`}
            >
              {!isAvailablePrice
                ? 'Unavailable'
                : currentStock <= 0
                ? 'Sold Out'
                : currentStock <= 3
                ? `Only ${currentStock} left`
                : 'In Stock'}
            </span>
          </div>

          <p className="text-sm sm:text-base text-ink-2 leading-relaxed mb-6">
            {product.desc ||
              'Handcrafted by master silversmiths using high-purity 925 sterling silver and authentic mined gemstones.'}
          </p>

          <div className="border-t border-b border-line py-5 space-y-6">
            {/* Gemstone Selector */}
            <div>
              <div className="flex justify-between items-center mb-2.5">
                <span className="text-xs uppercase tracking-wider font-semibold text-ink">
                  Gemstone: <span className="font-normal text-ink-2">{stoneDef.name}</span>
                </span>
                {delta > 0 && (
                  <span className="text-xs text-ink-2 font-medium">+{formatMoney(delta)}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {stonesList.map((st) => {
                  const def = STONES[st] || {
                    name: st.charAt(0).toUpperCase() + st.slice(1),
                    color: '#8E2A3B',
                  };
                  const stDelta = productStoneDelta(product, st);
                  const isSelected = selectedStone === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedStone(st)}
                      className={`flex items-center gap-2 px-3.5 min-h-[44px] text-xs border transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'border-ink bg-ground text-ink font-semibold ring-1 ring-ink'
                          : 'border-line hover:border-neutral-400 text-ink-2'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20 flex-shrink-0"
                        style={{ backgroundColor: def.color }}
                        aria-hidden="true"
                      />
                      <span>{def.name}</span>
                      {stDelta > 0 && <span className="text-xs text-ink-2">+{stDelta}</span>}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-ink-2 mt-2.5">{stoneDef.blurb}</p>
            </div>

            {/* Size / Specimen Specs */}
            <div>
              <div className="flex justify-between items-center mb-2.5">
                <span className="text-xs uppercase tracking-wider font-semibold text-ink">
                  {kindInfo.sizeMode === 'ring-chart'
                    ? 'Select US Ring Size'
                    : kindInfo.sizeMode === 'list'
                      ? 'Select Size'
                      : 'Fit & Details'}
                </span>
                {isRingChart && (
                  <button
                    type="button"
                    onClick={() => setShowSizeModal(true)}
                    className="text-xs text-ink-2 underline hover:text-ink min-h-[44px] px-2 -mr-2 inline-flex items-center"
                  >
                    Size Guide
                  </button>
                )}
              </div>

              {isSizeSelectable ? (
                <div className="flex flex-wrap gap-2">
                  {sizesList.map((sz) => {
                    const isSelected = selectedSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSize(sz)}
                        className={`min-w-[44px] min-h-[44px] px-2 text-sm font-medium border flex items-center justify-center transition-all active:scale-[0.97] ${
                          isSelected
                            ? 'border-ink bg-ink text-white'
                            : 'border-line hover:border-neutral-400 text-ink bg-white'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs bg-ground border border-line p-3.5 text-ink-2 space-y-1">
                  {kindInfo.detailNote ? (
                    <p>{kindInfo.detailNote}</p>
                  ) : !isStone ? (
                    <p>Single standard size ({sizeText}).</p>
                  ) : null}
                  {isStone && (
                    <>
                      <p>Mohs hardness: {stoneDef.mohs.join(' – ')}</p>
                      {product.weight ? <p>Weight: {product.weight} g</p> : null}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action CTAs */}
          <div ref={mainCtaRef} className="mt-7 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className={`btn-sheen flex-1 min-h-[48px] px-6 text-xs uppercase tracking-[0.2em] font-semibold transition-all active:scale-[0.98] disabled:opacity-40 ${
                  justAdded
                    ? 'bg-ok text-white'
                    : 'bg-ink text-white hover:bg-neutral-800'
                }`}
              >
                {!isAvailablePrice
                  ? 'Unavailable'
                  : isOutOfStock
                  ? 'Sold Out'
                  : justAdded
                  ? 'Added to Bag ✓'
                  : 'Add to Shopping Bag'}
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className="flex-1 border border-ink text-ink min-h-[48px] px-6 text-xs uppercase tracking-[0.2em] font-semibold hover:bg-ground active:scale-[0.98] transition-all disabled:opacity-40"
              >
                Buy Now
              </button>
            </div>

            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full border border-ok text-ok bg-emerald-50/40 min-h-[48px] text-xs uppercase tracking-[0.16em] font-semibold flex items-center justify-center gap-2 hover:bg-emerald-50 transition-colors"
              >
                Order via WhatsApp Direct
              </a>
            )}
          </div>

          {/* Smooth Luxury Details Accordions */}
          <div className="mt-8 border-t border-line divide-y divide-line">
            {accordions.map((item) => {
              const isOpen = openAccordion === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenAccordion((prev) => (prev === item.id ? '' : item.id))}
                    className="w-full min-h-[48px] py-3 flex items-center justify-between gap-3 text-left text-xs uppercase tracking-[0.15em] font-semibold text-ink hover:text-ink-2 transition-colors"
                  >
                    <span>{item.title}</span>
                    <span
                      aria-hidden="true"
                      className={`text-base font-light transition-transform duration-300 ease-luxury ${
                        isOpen ? 'rotate-45' : 'rotate-0'
                      }`}
                    >
                      +
                    </span>
                  </button>
                  <div className="accordion-grid" data-open={isOpen ? 'true' : 'false'}>
                    <div>
                      <div className="pb-4">{item.body}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Trust Badges */}
          <div className="mt-6 pt-6 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-ink-2">
            <div className="flex items-start gap-2.5">
              <span className="text-ink font-bold" aria-hidden="true">✓</span>
              <div>
                <span className="font-semibold text-ink block">
                  {isStone ? 'Authentic Untreated Stone' : 'Guaranteed 925 Silver'}
                </span>
                <span>
                  {isStone
                    ? 'Sourced directly and verified untreated'
                    : 'Pure hallmarked precious sterling metal'}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="text-ink font-bold" aria-hidden="true">✓</span>
              <div>
                <span className="font-semibold text-ink block">Free Nationwide Delivery</span>
                <span>Free tracked courier dispatch on every order</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Add-to-Bag Bar */}
      {showStickyBar && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.08)] flex items-center justify-between gap-3 animate-sheet-up">
          <div className="min-w-0">
            <span className="font-semibold text-sm text-ink block truncate">
              {currentPrice !== null ? formatMoney(currentPrice) : 'Unavailable'}
            </span>
            <span className="text-xs text-ink-2 capitalize block truncate">
              {stoneDef.name} · {sizeText}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className="btn-sheen bg-ink text-white px-5 min-h-[44px] text-xs uppercase tracking-[0.16em] font-semibold shrink-0 hover:bg-neutral-800 active:scale-[0.98] transition-all disabled:opacity-40"
          >
            {!isAvailablePrice ? 'Unavailable' : isOutOfStock ? 'Sold Out' : 'Add to Bag'}
          </button>
        </div>
      )}

      {isRingChart && (
        <SizeGuideModal
          open={showSizeModal}
          onOpenChange={setShowSizeModal}
          ringSizes={ringSizes}
          guideImages={sizeGuideImages}
          defaultAudience={product.cat === 'gents' || product.aud === 'men' ? 'gents' : 'ladies'}
        />
      )}

      {hasPhotos && (
        <PhotoLightbox
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          photos={photos}
          initialIndex={activePhotoIdx}
          title={product.title}
        />
      )}
    </>
  );
}
