import type { Metadata, Viewport } from 'next';
import dynamic from 'next/dynamic';
import localFont from 'next/font/local';
import './globals.css';
import Footer from '@/components/store/Footer';
import RouteProgress from '@/components/store/RouteProgress';
import WhatsAppConcierge from '@/components/store/WhatsAppConcierge';
import { StoreFooterShell, StoreHeaderShell } from '@/components/store/StoreShell';
import type { AnnouncementMessage } from '@/components/store/AnnouncementBar';
import { CartProvider } from '@/lib/cart-context';
import WebVitals from '@/components/store/WebVitals';
import { getActiveCategories } from '@/lib/categories';
import { getActiveDailyDeal } from '@/lib/deals';
import { getStoreSettings } from '@/lib/settings';
import { getSiteUrl } from '@/lib/env';
import { formatDisplayPhone, whatsappLink } from '@/lib/contact';
import { getCategoryHref, normalizeSocialUrl, type SocialPlatform } from '@/lib/types';

const CartDrawer = dynamic(() => import('@/components/store/CartDrawer'));

const inter = localFont({
  src: './fonts/inter-latin.woff2',
  weight: '400 700',
  variable: '--font-inter',
  display: 'swap',
  adjustFontFallback: 'Arial',
});

const cormorant = localFont({
  src: './fonts/cormorant-garamond-latin.woff2',
  weight: '400 600',
  variable: '--font-display',
  display: 'swap',
  adjustFontFallback: 'Times New Roman',
});

const siteUrl = getSiteUrl();

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0B0B0B',
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: 'GSS Collection',
  title: {
    default: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
    template: '%s | GSS Collection',
  },
  description:
    'Handcrafted 925 sterling silver ladies rings, gents rings, and untreated natural gemstones.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_PK',
    url: '/',
    siteName: 'GSS Collection',
    title: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
    description:
      'Handcrafted 925 sterling silver ladies rings, gents rings, and untreated natural gemstones.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GSS Collection | 925 Sterling Silver Rings & Natural Gemstones',
    description:
      'Handcrafted 925 sterling silver ladies rings, gents rings, and untreated natural gemstones.',
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, activeCategories, activeDeal] = await Promise.all([
    getStoreSettings(),
    getActiveCategories(),
    getActiveDailyDeal(),
  ]);
  const announcementMessages: AnnouncementMessage[] = [];
  if (activeDeal && activeDeal.info.showInAnnouncement) {
    announcementMessages.push({
      text: `${activeDeal.info.badgeLabel}: Save ${activeDeal.discountPct}% on ${activeDeal.product.title} — Shop Today's Deal →`,
      href: `/products/${activeDeal.product.handle}`,
      isDeal: true,
    });
  }
  for (const line of settings.announcements || []) {
    const clean = (line || '').trim();
    if (clean) {
      announcementMessages.push({ text: clean });
    }
  }
  const waConciergeHref =
    whatsappLink(
      settings.contact.phone,
      'Hello GSS Collection! I would love assistance choosing a 925 silver piece.'
    ) || undefined;
  const dealAnnouncement = announcementMessages[0]?.text;
  const dealAnnouncementHref = announcementMessages[0]?.href;
  const navCategories = activeCategories
    .filter((cat) => cat.showInNav)
    .map((cat) => ({
      slug: cat.slug,
      name: cat.name,
      href: getCategoryHref(cat),
      targetType: cat.targetType,
    }));
  const phone = formatDisplayPhone(settings.contact.phone);
  const storeName = settings.storeName || 'GSS Collection';
  const sameAs = (['tiktok', 'instagram', 'facebook'] as SocialPlatform[])
    .map((platform) => normalizeSocialUrl(settings.social?.[platform] || '', platform))
    .filter((href): href is string => Boolean(href));

  const siteJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: storeName,
        alternateName: ['GSS', 'GSS Collection Pakistan'],
        url: siteUrl,
        inLanguage: 'en',
        publisher: {
          '@id': `${siteUrl}/#organization`,
        },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/search?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: storeName,
        alternateName: 'GSS',
        url: siteUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${siteUrl}/icons/512.png`,
          width: 512,
          height: 512,
        },
        image: `${siteUrl}/opengraph-image`,
        description:
          settings.tagline ||
          'Handcrafted 925 sterling silver ladies rings, gents rings, and untreated natural gemstones.',
        ...(phone ? { telephone: phone } : {}),
        ...(settings.contact.email ? { email: settings.contact.email } : {}),
        ...(settings.contact.address
          ? {
              address: {
                '@type': 'PostalAddress',
                streetAddress: settings.contact.address,
                addressCountry: 'PK',
              },
            }
          : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
    ],
  };

  return (
    <html lang="en" className={`${inter.variable} ${cormorant.variable}`}>
      <body className="min-h-screen flex flex-col bg-white text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-ink focus:text-white focus:px-4 focus:py-2 focus:text-xs focus:font-semibold"
        >
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
        <CartProvider>
          <RouteProgress />
          <StoreHeaderShell
            announcement={dealAnnouncement}
            announcementHref={dealAnnouncementHref}
            announcements={announcementMessages}
            categories={navCategories}
            hasActiveDeal={Boolean(activeDeal)}
            whatsappHref={waConciergeHref}
          />
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <StoreFooterShell>
            <Footer settings={settings} categories={navCategories} />
            <WhatsAppConcierge href={waConciergeHref} />
          </StoreFooterShell>
          <CartDrawer />
        </CartProvider>
        <WebVitals />
      </body>
    </html>
  );
}
