'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import type { AdminNavCounts } from '@/lib/admin-dashboard';

interface NavLinkItem {
  href: string;
  label: string;
  badgeKey?: keyof AdminNavCounts;
  icon: React.ReactNode;
}

interface NavGroup {
  title: string;
  items: NavLinkItem[];
}

function IconGrid() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M4 5a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm9 0a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1V5zM4 14a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1v-5zm9 0a1 1 0 011-1h5a1 1 0 011 1v5a1 1 0 01-1 1h-5a1 1 0 01-1-1v-5z" />
    </svg>
  );
}

function IconBag() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m9-4.13a4 4 0 10-8 0 4 4 0 008 0z" />
    </svg>
  );
}

function IconMail() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  );
}

function IconStar() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.98 10.1c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
    </svg>
  );
}

function IconGem() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M6 3h12l4 6-10 12L2 9l4-6z" />
    </svg>
  );
}

function IconFolder() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M3 7a2 2 0 012-2h5l2 2h7a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
    </svg>
  );
}

function IconTag() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M7 7h.01M7 3h5a2 2 0 011.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" />
    </svg>
  );
}

function IconBox() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  );
}

function IconBolt() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  );
}

function IconPercent() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M19 5L5 19M7 7h.01M17 17h.01" />
    </svg>
  );
}

function IconDoc() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
}

function IconCog() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  );
}

function IconMenu() {
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ href: '/admin', label: 'Dashboard', icon: <IconGrid /> }],
  },
  {
    title: 'Sales & Care',
    items: [
      { href: '/admin/orders', label: 'Orders', badgeKey: 'unfulfilledOrders', icon: <IconBag /> },
      { href: '/admin/customers', label: 'Customers', icon: <IconUsers /> },
      { href: '/admin/inbox', label: 'Inquiries', badgeKey: 'unreadInquiries', icon: <IconMail /> },
      { href: '/admin/reviews', label: 'Reviews', badgeKey: 'pendingReviews', icon: <IconStar /> },
    ],
  },
  {
    title: 'Catalogue',
    items: [
      { href: '/admin/products', label: 'Products', icon: <IconGem /> },
      { href: '/admin/categories', label: 'Categories', icon: <IconFolder /> },
      { href: '/admin/kinds', label: 'Kinds', icon: <IconTag /> },
      { href: '/admin/inventory', label: 'Inventory', badgeKey: 'lowStockCount', icon: <IconBox /> },
    ],
  },
  {
    title: 'Growth & Setup',
    items: [
      { href: '/admin/deals', label: 'Daily Deals', icon: <IconBolt /> },
      { href: '/admin/discounts', label: 'Discounts', icon: <IconPercent /> },
      { href: '/admin/pages', label: 'Pages', icon: <IconDoc /> },
      { href: '/admin/settings', label: 'Settings', icon: <IconCog /> },
    ],
  },
];

const MOBILE_PRIMARY_TABS: NavLinkItem[] = [
  { href: '/admin', label: 'Home', icon: <IconGrid /> },
  { href: '/admin/orders', label: 'Orders', badgeKey: 'unfulfilledOrders', icon: <IconBag /> },
  { href: '/admin/products', label: 'Products', icon: <IconGem /> },
  { href: '/admin/inventory', label: 'Stock', badgeKey: 'lowStockCount', icon: <IconBox /> },
];

export default function AdminShell({
  counts,
  adminEmail,
  children,
}: {
  counts: AdminNavCounts;
  adminEmail?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  // Keep /admin/login clean & centered without sidebar chrome
  if (pathname === '/admin/login') {
    return <div className="min-h-screen bg-ground text-ink flex flex-col">{children}</div>;
  }

  const isRouteActive = (href: string) =>
    pathname === href || (href !== '/admin' && pathname.startsWith(href));

  const secondaryAttentionCount = counts.unreadInquiries + counts.pendingReviews;

  return (
    <div className="min-h-screen bg-ground text-ink flex flex-col lg:flex-row">
      {/* Laptop Fixed Left Sidebar (lg+) */}
      <aside
        aria-label="Admin sidebar"
        className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 lg:left-0 bg-ink text-white border-r border-neutral-800 z-40 print:hidden"
      >
        <div className="h-16 px-5 border-b border-neutral-800 flex items-center justify-between shrink-0">
          <Link href="/admin" className="flex flex-col">
            <span className="font-display font-medium text-xl tracking-[0.14em] uppercase text-white leading-none">
              GSS Admin
            </span>
            <span className="text-[11px] uppercase tracking-[0.18em] text-neutral-400 mt-1">
              Merchant Cockpit
            </span>
          </Link>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <span className="px-3 text-[11px] uppercase tracking-[0.16em] text-neutral-400 font-semibold block mb-1.5">
                {group.title}
              </span>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isRouteActive(item.href);
                  const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-[40px] px-3 flex items-center justify-between gap-2 text-xs uppercase tracking-wider font-medium rounded-sm transition-colors ${
                        active
                          ? 'bg-white text-ink font-semibold'
                          : 'text-neutral-200 hover:bg-neutral-900 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {badgeVal > 0 && (
                        <span
                          className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold leading-none ${
                            active
                              ? 'bg-ink text-white'
                              : item.badgeKey === 'lowStockCount'
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                : 'bg-white text-ink'
                          }`}
                        >
                          {badgeVal > 99 ? '99+' : badgeVal}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-neutral-800 space-y-2 shrink-0">
          {adminEmail && (
            <p className="px-2 text-xs text-neutral-400 truncate" title={adminEmail}>
              {adminEmail}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/"
              target="_blank"
              className="border border-neutral-700 text-neutral-200 hover:text-white hover:border-neutral-500 min-h-[40px] flex items-center justify-center text-xs uppercase tracking-wider transition-colors"
            >
              Store ↗
            </Link>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: '/admin/login' })}
              className="border border-neutral-800 text-neutral-300 hover:text-red-300 hover:border-red-900 min-h-[40px] flex items-center justify-center text-xs uppercase tracking-wider transition-colors"
            >
              Log Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area (offset by 240px on laptop) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        {/* Top Utility Header (compact on both mobile and laptop) */}
        <header className="bg-ink text-white lg:bg-white lg:text-ink border-b border-neutral-800 lg:border-line sticky top-0 z-30 print:hidden">
          <div className="max-w-site mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/admin"
                className="lg:hidden flex items-center gap-2 shrink-0 min-h-[44px]"
              >
                <span className="font-display font-medium text-xl tracking-[0.14em] uppercase whitespace-nowrap">
                  GSS Admin
                </span>
              </Link>
              <span className="hidden lg:inline text-xs uppercase tracking-[0.16em] text-ink-2 font-medium truncate">
                GSS Collection Administration
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs shrink-0">
              <Link
                href="/admin/products/new"
                className="hidden sm:inline-flex items-center justify-center bg-ink text-white hover:bg-neutral-800 px-3.5 min-h-[40px] uppercase tracking-wider font-medium transition-colors"
              >
                + New Product
              </Link>
              <Link
                href="/"
                target="_blank"
                className="lg:hidden text-neutral-200 hover:text-white border border-neutral-700 px-3 min-h-[44px] inline-flex items-center uppercase tracking-wider text-xs"
              >
                Store ↗
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/admin/login' })}
                className="lg:hidden text-neutral-300 hover:text-red-300 px-2 min-h-[44px] uppercase tracking-wider text-xs"
              >
                Log Out
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 pb-24 lg:pb-12">{children}</div>
      </div>

      {/* Mobile Scrollable Grouped "More" Drawer */}
      {moreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More admin tools"
          className="lg:hidden fixed inset-0 z-50 bg-ink text-white flex flex-col animate-fade-in print:hidden"
        >
          <div className="flex items-center justify-between border-b border-neutral-800 px-5 h-16 shrink-0">
            <div>
              <span className="font-display text-2xl uppercase tracking-wider block leading-none">
                Admin Menu
              </span>
              {adminEmail && (
                <span className="text-xs text-neutral-400 block mt-0.5 truncate max-w-[220px]">
                  {adminEmail}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Close admin menu"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white text-xl"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 pb-[max(6rem,env(safe-area-inset-bottom))] space-y-6">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <span className="text-[11px] uppercase tracking-[0.16em] text-neutral-400 font-semibold block mb-2">
                  {group.title}
                </span>
                <div className="divide-y divide-neutral-800 border-y border-neutral-800">
                  {group.items.map((item) => {
                    const active = isRouteActive(item.href);
                    const badgeVal = item.badgeKey ? counts[item.badgeKey] : 0;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className={`min-h-[50px] flex items-center justify-between gap-3 text-sm uppercase tracking-wider font-medium transition-colors ${
                          active ? 'text-white font-semibold' : 'text-neutral-200 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        {badgeVal > 0 && (
                          <span className="bg-white text-ink text-xs px-2 py-0.5 rounded-full font-semibold">
                            {badgeVal}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <Link
                href="/"
                target="_blank"
                onClick={() => setMoreOpen(false)}
                className="border border-neutral-700 text-white min-h-[46px] flex items-center justify-center text-xs uppercase tracking-wider font-medium"
              >
                View Store ↗
              </Link>
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: '/admin/login' })}
                className="border border-red-900/70 text-red-200 min-h-[46px] flex items-center justify-center text-xs uppercase tracking-wider font-medium"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar with Icons */}
      <nav
        aria-label="Admin mobile tabs"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-ink text-white border-t border-neutral-800 pb-[env(safe-area-inset-bottom)] grid grid-cols-5 print:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((link) => {
          const active = isRouteActive(link.href);
          const badgeVal = link.badgeKey ? counts[link.badgeKey] : 0;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMoreOpen(false)}
              className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium px-1 transition-colors ${
                active ? 'text-white bg-neutral-900' : 'text-neutral-300'
              }`}
            >
              <span className="relative">
                {link.icon}
                {badgeVal > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-2.5 bg-white text-ink text-[10px] min-w-[16px] h-[16px] px-1 rounded-full flex items-center justify-center font-bold leading-none"
                  >
                    {badgeVal > 9 ? '9+' : badgeVal}
                  </span>
                )}
              </span>
              <span className="leading-none">{link.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 text-[11px] font-medium px-1 transition-colors ${
            moreOpen ? 'text-white bg-neutral-900' : 'text-neutral-300'
          }`}
        >
          <span className="relative">
            <IconMenu />
            {secondaryAttentionCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-amber-400"
              />
            )}
          </span>
          <span className="leading-none">More</span>
        </button>
      </nav>
    </div>
  );
}
