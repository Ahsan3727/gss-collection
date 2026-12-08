import Image from 'next/image';
import Link from 'next/link';
import DailyCountdown from '@/components/store/DailyCountdown';
import RingArt from '@/components/store/RingArt';
import { Reveal } from '@/components/store/Motion';
import { STONES } from '@/lib/constants';
import { formatDealBadge, type ActiveDailyDeal } from '@/lib/deals-shared';
import { resolveKindInfo } from '@/lib/kinds-shared';
import { formatMoney } from '@/lib/money';

export default function DailyDealShowcase({
  deal,
  isDealsPage = false,
}: {
  deal: ActiveDailyDeal;
  isDealsPage?: boolean;
}) {
  const { product, info, regularBasePrice, dealBasePrice, discountPct, remainingClaims } = deal;
  const coverPhoto = product.photos?.[0]?.trim();
  const kindLabel = resolveKindInfo(product).cardLabel;
  const badgeText = formatDealBadge(info);
  const progressPct =
    info.maxClaims > 0
      ? Math.min(100, Math.round((info.claimedQty / info.maxClaims) * 100))
      : 0;

  return (
    <section
      aria-label="Daily Deal Showcase"
      className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-12"
    >
      <Reveal>
        <div className="border border-ink bg-ground grid grid-cols-1 md:grid-cols-12 items-stretch shadow-sm">
          <div className="md:col-span-5 relative aspect-square md:aspect-auto md:min-h-[340px] bg-mist border-b md:border-b-0 md:border-r border-line overflow-hidden group">
            <Link href={`/products/${product.handle}`} className="block w-full h-full relative">
              {coverPhoto ? (
                <Image
                  src={coverPhoto}
                  alt={product.title}
                  fill
                  sizes="(max-width: 768px) 100vw, 40vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-700 ease-luxury"
                />
              ) : (
                <RingArt setting={product.setting} stone={product.stones[0] || 'garnet'} />
              )}
              <span className="absolute top-3 left-3 bg-ink text-white text-xs font-semibold uppercase tracking-wider px-3 py-1">
                {badgeText}
              </span>
            </Link>
          </div>

          <div className="md:col-span-7 p-6 sm:p-8 md:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <span className="text-xs uppercase tracking-[0.2em] font-semibold text-ink inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-gold animate-pulse-soft"
                  />
                  {info.title}
                </span>
                <DailyCountdown endsAt={info.endsAt} />
              </div>

              <div>
                <span className="text-xs uppercase tracking-wider text-ink-2 block mb-1">
                  {kindLabel}
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-normal text-ink leading-tight">
                  <Link href={`/products/${product.handle}`} className="hover:underline underline-offset-4">
                    {product.title}
                  </Link>
                </h2>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-bold text-ink">
                  {formatMoney(dealBasePrice)}
                </span>
                <span className="text-base text-ink-2 line-through">
                  {formatMoney(regularBasePrice)}
                </span>
                {discountPct > 0 && (
                  <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 bg-ink text-white">
                    Save {discountPct}%
                  </span>
                )}
              </div>

              {product.stones.length > 0 && (
                <p className="text-xs text-ink-2">
                  Available stones:{' '}
                  <span className="text-ink font-medium">
                    {product.stones
                      .map((s) => STONES[s]?.name || s.charAt(0).toUpperCase() + s.slice(1))
                      .join(', ')}
                  </span>
                </p>
              )}

              {remainingClaims !== undefined && info.maxClaims > 0 && (
                <div className="max-w-sm space-y-1.5 pt-1">
                  <div className="flex justify-between text-xs font-medium text-ink">
                    <span>{remainingClaims} left at today&apos;s deal price</span>
                    <span className="text-ink-2">
                      {info.claimedQty}/{info.maxClaims} claimed
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-200 overflow-hidden">
                    <div
                      className="h-full bg-ink transition-[width] duration-700 ease-luxury"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/products/${product.handle}`}
                className="btn-sheen bg-ink text-white px-7 min-h-[48px] inline-flex items-center justify-center text-xs uppercase tracking-[0.18em] font-semibold hover:bg-neutral-800 active:scale-[0.98] transition-all"
              >
                Shop Today&apos;s Deal →
              </Link>
              {!isDealsPage && (
                <Link
                  href="/deals"
                  className="border border-ink text-ink px-6 min-h-[48px] inline-flex items-center justify-center text-xs uppercase tracking-[0.18em] font-semibold hover:bg-white active:scale-[0.98] transition-all"
                >
                  Deal Details
                </Link>
              )}
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
