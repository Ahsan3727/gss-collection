import { describe, expect, it } from 'vitest';
import {
  applyDealPrice,
  attachDealInfo,
  classifyDealStatus,
  effectiveClaimedQty,
  endOfPktDay,
  formatDealBadge,
  formatPktDateTime,
  parsePktInputValue,
  pktDateKey,
  pktDayNumber,
  remainingDealClaims,
  resolveActiveDealFromPool,
  startOfPktDay,
  toPktInputValue,
  type DealProductSnapshot,
  type DealRecord,
} from '@/lib/deals-shared';
import { parseDealWrite } from '@/lib/deal-write';
import { computeCartPromoDiscount, resolveDealVariantSelection } from '@/lib/pricing';

const sampleProduct: DealProductSnapshot = {
  id: 'ring-1',
  handle: 'crimson-halo-ring',
  title: 'Crimson Halo Ring',
  setting: '925 Sterling Silver',
  cat: 'ladies',
  kind: 'ring',
  base: 10000,
  stones: ['garnet', 'peridot'],
  sizes: ['6', '7'],
  status: 'active',
  variants: [
    { sku: 'CHR-GAR-6', stone: 'garnet', size: '6', price: 10000, stock: 3 },
    { sku: 'CHR-PER-7', stone: 'peridot', size: '7', price: 12000, stock: 2 },
  ],
};

describe('Daily Deals shared math, PKT schedule helpers, and validators', () => {
  it('computes Asia/Karachi calendar keys, day numbers, and PKT input parsing accurately', () => {
    // 2026-12-04 19:00:00Z is exactly 2026-12-05 00:00:00+05:00 in PKT
    const justBeforePktMidnight = new Date('2026-12-04T18:59:00Z');
    const rightAtPktMidnight = new Date('2026-12-04T19:00:00Z');

    expect(pktDateKey(justBeforePktMidnight)).toBe('2026-12-04');
    expect(pktDateKey(rightAtPktMidnight)).toBe('2026-12-05');
    expect(pktDayNumber(rightAtPktMidnight)).toBe(pktDayNumber(justBeforePktMidnight) + 1);

    const start = startOfPktDay('2026-12-05');
    const end = endOfPktDay('2026-12-05');
    expect(start.toISOString()).toBe('2026-12-04T19:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-05T19:00:00.000Z');
    expect(toPktInputValue(start)).toBe('2026-12-05T00:00');
    expect(parsePktInputValue('2026-12-05T00:00').toISOString()).toBe(start.toISOString());
    expect(formatPktDateTime(start)).toContain('Dec');
  });

  it('validates parseDealWrite across modes and invalid inputs', () => {
    expect('error' in parseDealWrite(null)).toBe(true);
    expect('error' in parseDealWrite({ productId: '' })).toBe(true);
    expect('error' in parseDealWrite({ productId: 'p1', discountType: 'pct', discountValue: 85 })).toBe(
      true
    );
    expect(
      'error' in
        parseDealWrite({
          productId: 'p1',
          discountType: 'fixed',
          discountValue: 500,
          mode: 'scheduled',
          startsAt: '2026-12-05T10:00',
          endsAt: '2026-12-05T09:00',
        })
    ).toBe(true);
    expect(
      'error' in
        parseDealWrite({
          productId: 'p1',
          discountType: 'pct',
          discountValue: 20,
          mode: 'scheduled',
          maxClaims: 5000,
        })
    ).toBe(true);

    const validScheduled = parseDealWrite({
      productId: 'ring-1',
      discountType: 'pct',
      discountValue: 20,
      mode: 'scheduled',
      startsAt: '2026-12-05T00:00',
      endsAt: '2026-12-06T00:00',
      maxClaims: 5,
    });
    expect('data' in validScheduled).toBe(true);
    if ('data' in validScheduled) {
      expect(validScheduled.data.title).toBe('Deal of the Day');
      expect(validScheduled.data.allowPromoStacking).toBe(false);
      expect(validScheduled.data.maxClaims).toBe(5);
    }

    const validRotation = parseDealWrite({
      productId: 'ring-1',
      discountType: 'fixed',
      discountValue: 1500,
      mode: 'rotation',
      allowPromoStacking: true,
    });
    expect('data' in validRotation).toBe(true);
    if ('data' in validRotation) {
      expect(validRotation.data.mode).toBe('rotation');
      expect(validRotation.data.allowPromoStacking).toBe(true);
    }
  });

  it('resolves scheduled priority, daily rotation rollover, status classification, and deal prices', () => {
    const now = new Date('2026-12-05T12:00:00+05:00');
    const secondProduct: DealProductSnapshot = {
      ...sampleProduct,
      id: 'ring-2',
      handle: 'emerald-signet',
      title: 'Emerald Signet',
      base: 15000,
      variants: [{ sku: 'EM-8', stone: 'emerald', size: '8', price: 15000, stock: 2 }],
    };
    const byKey = new Map<string, DealProductSnapshot>([
      ['ring-1', sampleProduct],
      ['crimson-halo-ring', sampleProduct],
      ['ring-2', secondProduct],
      ['emerald-signet', secondProduct],
    ]);

    const rotationDeal: DealRecord = {
      _id: 'rot-1',
      title: 'Evergreen Daily Pick',
      badgeLabel: 'Daily Special',
      productId: 'ring-2',
      productHandle: 'emerald-signet',
      discountType: 'fixed',
      discountValue: 2000,
      mode: 'rotation',
      startsAt: now.toISOString(),
      endsAt: now.toISOString(),
      maxClaims: 3,
      claimedQty: 3,
      claimedDateKey: '2026-12-04', // stale day resets cleanly on 2026-12-05
      showInAnnouncement: true,
      allowPromoStacking: false,
      sortOrder: 1,
      active: true,
    };

    expect(effectiveClaimedQty(rotationDeal, now)).toBe(0);
    expect(remainingDealClaims(rotationDeal, now)).toBe(3);
    expect(classifyDealStatus(rotationDeal, now)).toBe('rotation');

    const scheduledLive: DealRecord = {
      _id: 'sched-1',
      title: 'Flash Onyx Friday',
      badgeLabel: 'Flash Deal',
      productId: 'ring-1',
      productHandle: 'crimson-halo-ring',
      discountType: 'pct',
      discountValue: 20,
      mode: 'scheduled',
      startsAt: '2026-12-05T00:00:00+05:00',
      endsAt: '2026-12-06T00:00:00+05:00',
      maxClaims: 5,
      claimedQty: 2,
      claimedDateKey: '',
      showInAnnouncement: true,
      allowPromoStacking: false,
      sortOrder: 1,
      active: true,
    };

    expect(classifyDealStatus(scheduledLive, now)).toBe('live');

    // Scheduled deal beats rotation pool when active window matches
    const chosen = resolveActiveDealFromPool([rotationDeal, scheduledLive], byKey, now);
    expect(chosen?.product.id).toBe('ring-1');
    expect(chosen?.dealBasePrice).toBe(8000);
    expect(chosen?.regularBasePrice).toBe(10000);
    expect(chosen?.remainingClaims).toBe(3);

    // After scheduled deal expires, rotation pool takes over seamlessly
    const nextDay = new Date('2026-12-06T01:00:00+05:00');
    const fallback = resolveActiveDealFromPool([rotationDeal, scheduledLive], byKey, nextDay);
    expect(fallback?.product.id).toBe('ring-2');
    expect(fallback?.dealBasePrice).toBe(13000);

    // attachDealInfo & variant resolution
    const [hydrated] = attachDealInfo([sampleProduct], chosen);
    expect(hydrated.dealInfo?.title).toBe('Flash Onyx Friday');
    expect(formatDealBadge(hydrated.dealInfo!)).toBe('Flash Deal · 20% OFF');

    const peridotResolved = resolveDealVariantSelection(hydrated, 'peridot', '7');
    expect(peridotResolved.price).toBe(9600);
    expect(peridotResolved.regularPrice).toBe(12000);
    expect(peridotResolved.isDeal).toBe(true);

    const floorCheck = applyDealPrice(500, undefined, { discountType: 'fixed', discountValue: 700 });
    expect(floorCheck.price).toBe(1);
  });

  it('enforces promo non-stacking for deal-only vs mixed carts', () => {
    const promo = {
      code: 'WELCOME10',
      type: 'pct' as const,
      value: 10,
      minOrder: 0,
      active: true,
      uses: 0,
      limit: 0,
    };

    const dealOnly = computeCartPromoDiscount(promo, 8000, 8000, 300, false);
    expect(dealOnly.valid).toBe(false);

    // Mixed cart: Rs. 8,000 deal item + Rs. 15,000 regular item => 10% off Rs. 15,000 = 1,500
    const mixed = computeCartPromoDiscount(promo, 23000, 8000, 300, false);
    expect(mixed.valid).toBe(true);
    if (mixed.valid) {
      expect(mixed.amount).toBe(1500);
    }

    // Stackable deal applies promo to full subtotal
    const stacked = computeCartPromoDiscount(promo, 8000, 8000, 300, true);
    expect(stacked.valid).toBe(true);
    if (stacked.valid) {
      expect(stacked.amount).toBe(800);
    }
  });
});
