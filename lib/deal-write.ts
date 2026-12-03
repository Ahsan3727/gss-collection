import {
  DEAL_DISCOUNT_TYPES,
  DEAL_LIMITS,
  DEAL_MODES,
  parsePktInputValue,
  type DealDiscountType,
  type DealMode,
} from '@/lib/deals-shared';

export { DEAL_DISCOUNT_TYPES, DEAL_LIMITS, DEAL_MODES, type DealDiscountType, type DealMode };

export interface DealWriteInput {
  productId: string;
  title: string;
  badgeLabel: string;
  discountType: DealDiscountType;
  discountValue: number;
  mode: DealMode;
  startsAt: Date;
  endsAt: Date;
  maxClaims: number;
  showInAnnouncement: boolean;
  allowPromoStacking: boolean;
  sortOrder: number;
  active: boolean;
}

export function parseDealWrite(
  body: unknown,
  now: Date = new Date()
): { data: DealWriteInput } | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Daily deal details are required.' };
  }

  const input = body as Record<string, unknown>;
  const productId = String(input.productId || '').trim();
  const title = String(input.title ?? '').trim() || 'Deal of the Day';
  const badgeLabel = String(input.badgeLabel ?? '').trim() || 'Deal of the Day';
  const discountType = String(input.discountType || 'pct').trim();
  const discountValue = Number(input.discountValue);
  const mode = String(input.mode || 'scheduled').trim();
  const rawMaxClaims =
    input.maxClaims === undefined || input.maxClaims === '' ? 0 : Number(input.maxClaims);
  const rawSort =
    input.sortOrder === undefined || input.sortOrder === '' ? 0 : Number(input.sortOrder);

  if (!productId) {
    return { error: 'Select a product for this Daily Deal.' };
  }
  if (title.length > DEAL_LIMITS.titleMax) {
    return { error: `Headline must be ${DEAL_LIMITS.titleMax} characters or fewer.` };
  }
  if (badgeLabel.length > DEAL_LIMITS.badgeMax) {
    return { error: `Badge label must be ${DEAL_LIMITS.badgeMax} characters or fewer.` };
  }
  if (!DEAL_DISCOUNT_TYPES.includes(discountType as DealDiscountType)) {
    return { error: 'Discount type must be pct or fixed.' };
  }

  const normalizedType = discountType as DealDiscountType;
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    return { error: 'Discount value must be greater than zero.' };
  }
  if (normalizedType === 'pct' && discountValue > DEAL_LIMITS.maxPctDiscount) {
    return { error: `Percentage discount cannot exceed ${DEAL_LIMITS.maxPctDiscount}%.` };
  }

  if (!DEAL_MODES.includes(mode as DealMode)) {
    return { error: 'Mode must be scheduled or rotation.' };
  }
  const normalizedMode = mode as DealMode;

  let startsAt: Date;
  let endsAt: Date;
  if (normalizedMode === 'rotation') {
    startsAt = now;
    endsAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  } else {
    startsAt = parsePktInputValue(String(input.startsAt || ''));
    endsAt = parsePktInputValue(String(input.endsAt || ''));
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      return { error: 'Enter valid start and end times for a scheduled Daily Deal.' };
    }
    if (endsAt.getTime() <= startsAt.getTime()) {
      return { error: 'End time must be after the start time.' };
    }
  }

  if (!Number.isFinite(rawMaxClaims) || rawMaxClaims < 0 || rawMaxClaims > DEAL_LIMITS.maxClaims) {
    return { error: `Max claim limit must be between 0 and ${DEAL_LIMITS.maxClaims}.` };
  }
  if (!Number.isFinite(rawSort)) {
    return { error: 'Sort order must be a valid number.' };
  }

  return {
    data: {
      productId,
      title,
      badgeLabel,
      discountType: normalizedType,
      discountValue: Math.round(discountValue),
      mode: normalizedMode,
      startsAt,
      endsAt,
      maxClaims: Math.floor(rawMaxClaims),
      showInAnnouncement:
        input.showInAnnouncement === undefined ? true : Boolean(input.showInAnnouncement),
      allowPromoStacking: Boolean(input.allowPromoStacking),
      sortOrder: Math.max(-999, Math.min(999, Math.round(rawSort))),
      active: input.active === undefined ? true : Boolean(input.active),
    },
  };
}
