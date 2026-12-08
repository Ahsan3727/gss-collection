'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/lib/cart-context';
import { useWishlist } from '@/lib/wishlist';
import SearchOverlay from '@/components/store/SearchOverlay';

export interface NavCategoryItem {
  slug: string;
  name: string;
  href?: string;
  targetType?: 'collection' | 'page';
}

const DEFAULT_NAV_CATEGORIES: NavCategoryItem[] = [
  { slug: 'ladies', name: 'Ladies Rings', href: '/collections/ladies', targetType: 'collection' },
  { slug: 'gents', name: 'Gents Rings', href: '/collections/gents', targetType: 'collection' },
  { slug: 'gems', name: 'Natural Gems', href: '/collections/gems', targetType: 'collection' },
];

export default function Header({
  categories = DEFAULT_NAV_CATEGORIES,
  hasActiveDeal = false,
  whatsappHref = '',
}: {
  categories?: NavCategoryItem[];
  hasActiveDeal?: boolean;
  whatsappHref?: string;
}) {
  const pathname = usePathname();
  const { totalCount, openDrawer } = useCart();
  const { count: wishlistCount } = useWishlist();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [bagPulse, setBagPulse] = useState(false);
  const prevBagCountRef = useRef(totalCount);

  // Elevate header gently on scroll
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Animate bag badge whenever count increases
  useEffect(() => {
    if (totalCount > prevBagCountRef.current) {
      setBagPulse(true);
      const t = window.setTimeout(() => setBagPulse(false), 380);
      prevBagCountRef.current = totalCount;
      return () => window.clearTimeout(t);
    }
    prevBagCountRef.current = totalCount;
  }, [totalCount]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Escape dismiss + body scroll lock for mobile drawer
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const desktopNavItems = [
    { href: '/collections/all', label: 'All Jewellery', isDeal: false },
    ...categories.map((cat) => ({
      href: cat.href || `/collections/${cat.slug}`,
      label: cat.name,
      isDeal: false,
    })),
    ...(hasActiveDeal
      ? [{ href: '/deals', label: 'Daily Deal', isDeal: true }]
      : []),
  ];

  const mobileNavLinks = [
    { href: '/collections/all', label: 'All Jewellery' },
    ...categories.map((cat) => ({
      href: cat.href || `/collections/${cat.slug}`,
      label: cat.name,
    })),
    { href: '/deals', label: hasActiveDeal ? "Today's Daily Deal" : 'Daily Deals' },
    { href: '/wishlist', label: wishlistCount > 0 ? `Wishlist (${wishlistCount})` : 'Wishlist' },
    { href: '/track-order', label: 'Track Order' },
  ];

  return (
    <>
      <header
        className={`sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-line transition-shadow duration-300 ease-luxury print:hidden ${
          scrolled ? 'shadow-[0_8px_24px_-14px_rgba(11,11,11,0.18)]' : 'shadow-none'
        }`}
      >
        {/* Tier 1: Balanced 3-zone header (never collides regardless of category count) */}
        <div className="max-w-site mx-auto px-2 sm:px-4 md:px-6 h-14 md:h-[68px] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left slot: Mobile menu + Search / Desktop Search trigger */}
          <div className="flex items-center gap-0.5 sm:gap-1 justify-self-start">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center text-ink hover:text-ink-2 transition-colors"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-store-nav"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="min-w-[44px] min-h-[44px] md:px-2 flex items-center gap-2 justify-center text-ink hover:text-ink-2 transition-colors"
              aria-label="Search store"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <span className="hidden md:inline text-xs uppercase tracking-[0.16em] font-medium">
                Search
              </span>
            </button>
          </div>

          {/* Center slot: Brand wordmark */}
          <Link href="/" className="flex flex-col items-center py-1 min-w-0 justify-self-center group">
            <span className="font-display font-semibold text-lg sm:text-2xl md:text-[28px] tracking-[0.08em] sm:tracking-[0.16em] uppercase text-ink whitespace-nowrap leading-none group-hover:opacity-80 transition-opacity">
              GSS Collection
            </span>
            <span className="hidden md:block text-[11px] tracking-[0.22em] text-ink-2 uppercase mt-1 leading-none">
              Fine Silver &amp; Natural Gemstones
            </span>
          </Link>

          {/* Right slot: Track Order (desktop) + Wishlist + Bag */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 justify-self-end shrink-0">
            <Link
              href="/track-order"
              className="hidden lg:inline-flex min-h-[44px] px-2 items-center text-xs uppercase tracking-[0.14em] font-medium text-ink-2 hover:text-ink transition-colors whitespace-nowrap"
            >
              Track Order
            </Link>

            <Link
              href="/wishlist"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center text-ink hover:text-ink-2 transition-colors"
              aria-label={wishlistCount > 0 ? `View wishlist (${wishlistCount} saved)` : 'View wishlist'}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
              {wishlistCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1 bg-ink text-white text-[11px] min-w-[17px] h-[17px] px-1 rounded-full flex items-center justify-center font-semibold leading-none"
                >
                  {wishlistCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center text-ink hover:text-ink-2 transition-colors"
              aria-label={`View shopping bag (${totalCount} items)`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                  d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                />
              </svg>
              {totalCount > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 right-1 bg-ink text-white text-[11px] min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center font-bold leading-none ${
                    bagPulse ? 'animate-badge-pop' : ''
                  }`}
                >
                  {totalCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tier 2 (md+): Dedicated single-row centered editorial category strip */}
        <div className="hidden md:block border-t border-line/80 bg-white/90">
          <nav
            aria-label="Primary categories"
            className="max-w-site mx-auto px-6 h-11 flex items-center justify-center gap-6 lg:gap-8 overflow-x-auto no-scrollbar"
          >
            {desktopNavItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={`${item.href}-${item.label}`}
                  href={item.href}
                  data-active={isActive ? 'true' : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  className={`nav-link-underline text-xs tracking-[0.14em] uppercase font-medium py-2 whitespace-nowrap shrink-0 transition-colors ${
                    item.isDeal
                      ? 'text-gold font-semibold inline-flex items-center gap-1.5'
                      : isActive
                        ? 'text-ink font-semibold'
                        : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {item.isDeal && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse-soft"
                    />
                  )}
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Mobile Dark Slide-Down Drawer (preserves #0B0B0B bg & white links for contrast & E2E) */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden fixed inset-x-0 top-14 bottom-0 bg-black/50 backdrop-blur-[1px] z-30 animate-fade-in"
            />
            <nav
              id="mobile-store-nav"
              aria-label="Mobile menu"
              className="md:hidden relative z-40 border-t border-neutral-800 bg-ink text-white max-h-[calc(100dvh-3.5rem)] overflow-y-auto px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-fade-in"
            >
              <div className="divide-y divide-neutral-800">
                {mobileNavLinks.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={`${item.href}-${item.label}`}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[48px] flex items-center justify-between text-xs uppercase tracking-[0.16em] font-medium transition-colors focus-visible:outline-white focus-visible:outline-offset-[-2px] ${
                        isActive ? 'text-white font-semibold' : 'text-white hover:text-neutral-300'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true" className="text-neutral-400 text-sm">
                        →
                      </span>
                    </Link>
                  );
                })}
              </div>

              {whatsappHref && (
                <div className="mt-4 pt-4 border-t border-neutral-800">
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[46px] w-full border border-neutral-600 text-white hover:bg-neutral-900 flex items-center justify-center gap-2 text-xs uppercase tracking-[0.16em] font-medium transition-colors"
                  >
                    <span>WhatsApp Jewellery Concierge</span>
                  </a>
                </div>
              )}
            </nav>
          </>
        )}
      </header>

      <SearchOverlay open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
