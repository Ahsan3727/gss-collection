import Link from 'next/link';
import Image from 'next/image';
import RingArt from './RingArt';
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
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const primaryStone = product.stones?.[0] || 'garnet';
  const photoUrl = product.photos?.[0];
  const hasPhoto = Boolean(photoUrl && photoUrl.trim().length > 0);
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

  return (
    <article className="group flex flex-col">
      <Link
        href={`/products/${product.handle}`}
        className="relative block w-full aspect-square bg-mist overflow-hidden border border-transparent group-hover:border-neutral-300 transition-all"
      >
        {hasPhoto ? (
          <Image
            src={photoUrl!}
            alt={product.title}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
          />
        ) : (
          <div className="group-hover:scale-105 transition-transform duration-700 ease-out h-full">
            <RingArt setting={product.setting} stone={primaryStone} />
          </div>
        )}

        {hasDealSavings && product.dealInfo ? (
          <span className="absolute top-2 left-2 bg-ink text-white text-xs font-semibold uppercase tracking-wider px-2 py-0.5">
            {formatDealBadge(product.dealInfo)}
          </span>
        ) : (
          displayCompareAt &&
          displayCompareAt > displayPrice && (
            <span className="absolute top-2 left-2 bg-ink text-white text-xs font-semibold uppercase tracking-wider px-2 py-0.5">
              Sale
            </span>
          )
        )}
      </Link>

      <div className="pt-3 pb-1 flex flex-col flex-1">
        <h3 className="text-sm font-medium text-ink group-hover:underline underline-offset-4 line-clamp-1">
          <Link href={`/products/${product.handle}`}>{product.title}</Link>
        </h3>

        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-sm font-semibold text-ink">
            {formatMoney(displayPrice)}
          </span>
          {displayCompareAt && displayCompareAt > displayPrice && (
            <span className="text-xs text-ink-2 line-through">
              {formatMoney(displayCompareAt)}
            </span>
          )}
        </div>

        <p className="text-xs uppercase tracking-wider text-ink-2 mt-1">
          {categoryLabel}
        </p>
      </div>
    </article>
  );
}
