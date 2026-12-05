import type { Metadata } from 'next';
import Link from 'next/link';
import DailyDealShowcase from '@/components/store/DailyDealShowcase';
import { getActiveDailyDeal, getUpcomingScheduledDeals } from '@/lib/deals';
import { formatPktDateTime } from '@/lib/deals-shared';
import { getSiteUrl } from '@/lib/env';
import { formatMoney } from '@/lib/money';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Daily Deal',
  description:
    'Shop today’s limited-time handcrafted 925 sterling silver and natural gemstone offer from GSS Collection.',
  alternates: {
    canonical: '/deals',
  },
  openGraph: {
    type: 'website',
    url: '/deals',
    title: 'Daily Deal | GSS Collection',
    description:
      'Shop today’s limited-time handcrafted 925 sterling silver and natural gemstone offer from GSS Collection.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Daily Deal | GSS Collection',
    description:
      'Shop today’s limited-time handcrafted 925 sterling silver and natural gemstone offer from GSS Collection.',
  },
};

export default async function DailyDealsPage() {
  const [activeDeal, upcomingDeals] = await Promise.all([
    getActiveDailyDeal(),
    getUpcomingScheduledDeals(),
  ]);
  const siteUrl = getSiteUrl();
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: 'Daily Deal', item: `${siteUrl}/deals` },
    ],
  };

  return (
    <div className="pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="max-w-site mx-auto px-4 md:px-6 pt-10 md:pt-14 pb-2 border-b border-line">
        <span className="text-xs font-semibold tracking-[0.2em] uppercase text-ink-2 block mb-2">
          Limited Time Offer · PKT
        </span>
        <h1 className="font-display text-3xl md:text-5xl font-normal text-ink pb-6">
          Today&apos;s Daily Deal
        </h1>
      </div>

      {activeDeal ? (
        <DailyDealShowcase deal={activeDeal} isDealsPage />
      ) : (
        <div className="max-w-site mx-auto px-4 md:px-6 py-14">
          <div className="border border-line bg-ground p-8 sm:p-12 text-center max-w-2xl mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl text-ink font-normal mb-2">
              No Daily Deal Active Right Now
            </h2>
            <p className="text-sm text-ink-2 mb-6 leading-relaxed">
              Check back soon for our next featured sterling silver ring or natural gemstone offer,
              or browse our complete studio collection.
            </p>
            <Link
              href="/collections/all"
              className="bg-ink text-white px-7 min-h-[48px] inline-flex items-center justify-center text-xs uppercase tracking-[0.18em] font-semibold hover:bg-neutral-800 transition"
            >
              Browse All Jewellery →
            </Link>
          </div>
        </div>
      )}

      {upcomingDeals.length > 0 && (
        <section
          aria-label="Upcoming scheduled deals"
          className="max-w-site mx-auto px-4 md:px-6 mt-4"
        >
          <div className="border border-line bg-white p-6">
            <span className="text-xs uppercase tracking-[0.18em] font-semibold text-ink-2 block mb-1">
              Coming Up Next
            </span>
            <h2 className="font-display text-2xl font-normal text-ink mb-4">
              Upcoming Studio Offers
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {upcomingDeals.map((up) => (
                <div key={up.info.dealId} className="border border-line bg-ground p-4 text-xs space-y-1">
                  <span className="font-semibold uppercase tracking-wider text-ink block">
                    {up.discountPct}% OFF · {up.product.title}
                  </span>
                  <span className="text-ink-2 block">
                    Starts {formatPktDateTime(up.deal.startsAt)} PKT
                  </span>
                  <span className="text-ink font-semibold block pt-1">
                    Preview: {formatMoney(up.dealBasePrice)}{' '}
                    <span className="line-through text-ink-2 font-normal ml-1">
                      {formatMoney(up.regularBasePrice)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
