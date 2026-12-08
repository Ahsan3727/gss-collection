import Link from 'next/link';
import Image from 'next/image';
import RingArt from './RingArt';
import WishlistHeartButton from './WishlistHeartButton';
import { STONES } from '@/lib/constants';
import { applyDealPrice, formatDealBadge, type DealBadgeInfo } from '@/lib/deals-shared';
import { resolveKindInfo, type ProductKindInfo } from '@/lib/kinds-shared';
import { formatMoney } from '@/lib/money';

export interface ProductCardProps {
  product: {
    handle: string;
    title: string;
    setting: string;
    base: number;
    compareAt?: number;
    stones: string[];
    photos?: string[];
    status?: string;
    cat?: string;
    kind?: string;
    kindInfo?: ProductKindInfo;
    dealInfo?: DealBadgeInfo;
    variants?: Array<{ stock: number }>;
    totalStock?: number;
  };
}

function resolveStoneMeta(stoneKey: string): { label: string; color: string } {
  const lower = stoneKey.toLowerCase().trim();
  const compact = lower.replace(/[\s_-]+/g, '');
  const found =
    STONES[lower] ||
    STONES[compact] ||
    Object.values(STONES).find((s) => s.handle === lower);
  if (found) return { label: found.name, color: found.color };
  // Subtle neutral fallback for custom stones
  return {
    label: stoneKey.charAt(0).toUpperCase() + stoneKey.slice(1),
    color: '#6E6E6E',
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const primaryStone = product.stones?.[0] || 'garnet';
  const photoUrl = product.photos?.[0]?.trim();
  const secondPhotoUrl = product.photos?.[1]?.trim();
  const hasPhoto = Boolean(photoUrl);
  const hasSecondPhoto = Boolean(secondPhotoUrl && secondPhotoUrl !== photoUrl);
  const categoryLabel = resolveKindInfo(product).cardLabel;
  const dealEligible = Boolean(
    product.dealInfo &&
      (product.dealInfo.remainingClaims === undefined || product.dealInfo.remainingClaims > 0)
  );
  const dealPricing =
    dealEligible && product.dealInfo
      ? applyDealPrice(product.base, product.compareAt, product.dealInfo)
      : null;
  const displayPrice = dealPricing && dealPricing.savings > 0 ? dealPricing.price : product.base;
  const displayCompareAt =
    dealPricing && dealPricing.savings > 0 ? dealPricing.compareAt : product.compareAt;
  const hasDealSavings = Boolean(dealPricing && dealPricing.savings > 0 && product.dealInfo);

  const computedStock =
    typeof product.totalStock === 'number'
      ? product.totalStock
      : Array.isArray(product.variants) && product.variants.length > 0
        ? product.variants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0)
        : undefined;
  const isSoldOut = computedStock === 0;
  const isLowStock = typeof computedStock === 'number' && computedStock > 0 && computedStock <= 2;

  const uniqueStones = Array.from(
    new Set((product.stones || []).map((s) => s.trim()).filter(Boolean))
  );

  return (
    <article className="group flex flex-col">
      <div className="relative w-full aspect-square bg-mist overflow-hidden border border-transparent group-hover:border-neutral-300 transition-colors duration-300 ease-luxury">
        <Link
          href={`/products/${product.handle}`}
          className="relative block w-full h-full"
        >
          {hasPhoto ? (
            <>
              <Image
                src={photoUrl!}
                alt={product.title}
                fill
                sizes="(max-width: 768px) 50vw, 25vw"
                className={`object-cover transition-all duration-700 ease-luxury ${
                  hasSecondPhoto
                    ? 'group-hover:opacity-0 group-hover:scale-[1.03]'
                    : 'group-hover:scale-[1.05]'
                } ${isSoldOut ? 'opacity-75' : ''}`}
              />
              {hasSecondPhoto && (
                <Image
                  src={secondPhotoUrl!}
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-cover opacity-0 scale-[1.04] group-hover:opacity-100 group-hover:scale-100 transition-all duration-500 ease-luxury"
                />
              )}
            </>
          ) : (
            <div className="group-hover:scale-105 transition-transform duration-700 ease-luxury h-full">
              <RingArt setting={product.setting} stone={primaryStone} />
            </div>
          )}

          {/* Top-left Status Badges */}
          <div className="absolute top-2 left-2 flex flex-col items-start gap-1 pointer-events-none">
            {isSoldOut ? (
              <span className="bg-neutral-800 text-white text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5">
                Sold Out
              </span>
            ) : hasDealSavings && product.dealInfo ? (
              <span className="bg-ink text-white text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5">
                {formatDealBadge(product.dealInfo)}
              </span>
            ) : (
              displayCompareAt &&
              displayCompareAt > displayPrice && (
                <span className="bg-ink text-white text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5">
                  Sale
                </span>
              )
            )}
            {!isSoldOut && isLowStock && (
              <span className="bg-white/95 text-ink border border-line text-[11px] font-medium uppercase tracking-wider px-2 py-0.5">
                Only {computedStock} left
              </span>
            )}
          </div>
        </Link>

        {/* Top-right Wishlist Heart (sibling to Link, valid HTML) */}
        <WishlistHeartButton
          handle={product.handle}
          title={product.title}
          className="absolute top-0.5 right-0.5 z-10"
        />
      </div>

      <div className="pt-3 pb-1 flex flex-col flex-1">
        <h3 className="text-sm font-medium text-ink group-hover:underline underline-offset-4 line-clamp-2 leading-snug min-h-[2.5rem]">
          <Link href={`/products/${product.handle}`}>{product.title}</Link>
        </h3>

        <div className="mt-1 flex items-baseline gap-2 flex-wrap">
          <span className="text-sm font-semibold text-ink">
            {formatMoney(displayPrice)}
          </span>
          {displayCompareAt && displayCompareAt > displayPrice && (
            <span className="text-xs text-ink-2 line-through">
              {formatMoney(displayCompareAt)}
            </span>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-wider text-ink-2 truncate">
            {categoryLabel}
          </p>
          {uniqueStones.length > 0 && (
            <div
              className="flex items-center gap-1 shrink-0"
              aria-label={`Available stones: ${uniqueStones.map((s) => resolveStoneMeta(s).label).join(', ')}`}
            >
              {uniqueStones.slice(0, 4).map((stone) => {
                const meta = resolveStoneMeta(stone);
                return (
                  <span
                    key={stone}
                    title={meta.label}
                    className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                    style={{ backgroundColor: meta.color }}
                  />
                );
              })}
              {uniqueStones.length > 4 && (
                <span className="text-[11px] text-ink-2 font-medium leading-none">
                  +{uniqueStones.length - 4}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
