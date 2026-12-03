import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Discount } from '@/lib/models/Discount';
import { getActiveDailyDealLive } from '@/lib/deals';
import { loadSettings } from '@/lib/settings';
import { computeCartPromoDiscount, resolveShippingOption } from '@/lib/pricing';
import { DiscountValidateInputSchema } from '@/lib/schemas';
import { clientIpFromRequest, rateLimit, rateLimitExceededResponse } from '@/lib/ratelimit';
import { parseJsonBody } from '@/lib/http';

export async function POST(req: Request) {
  try {
    const ip = clientIpFromRequest(req);
    const limit = await rateLimit(`discount:${ip}`, 20, 300);
    if (!limit.success) {
      return rateLimitExceededResponse(limit.reset, 'Too many discount attempts. Please wait a few minutes.');
    }

    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    const parsed = DiscountValidateInputSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || 'Please enter a discount code' },
        { status: 400 }
      );
    }

    const { code, subtotal, dealItemsSubtotal = 0, country = 'PK', shippingMethodId = 'std' } = parsed.data;

    await connectDB();
    const [discount, settings, activeDeal] = await Promise.all([
      Discount.findOne({
        code: code.trim().toUpperCase(),
        active: true,
      }).lean(),
      loadSettings(),
      dealItemsSubtotal > 0 ? getActiveDailyDealLive().catch(() => null) : Promise.resolve(null),
    ]);

    if (!discount) {
      return NextResponse.json({ error: 'Invalid or expired promotional code' }, { status: 404 });
    }

    const baseShipping = resolveShippingOption(settings, subtotal, country, shippingMethodId, false);
    const allowStacking = Boolean(activeDeal?.info.allowPromoStacking);
    const calc = computeCartPromoDiscount(
      discount,
      subtotal,
      dealItemsSubtotal,
      baseShipping.price,
      allowStacking
    );

    if (!calc.valid) {
      return NextResponse.json({ error: calc.reason }, { status: 400 });
    }

    return NextResponse.json({
      valid: true,
      code: calc.code,
      type: calc.type,
      value: discount.value,
      discountAmount: calc.amount,
      freeShipping: calc.freeShipping,
      eligibleSubtotal:
        dealItemsSubtotal > 0 && !allowStacking
          ? Math.max(0, subtotal - dealItemsSubtotal)
          : subtotal,
    });
  } catch (err: unknown) {
    console.error('[Discount Validate Error]:', err);
    return NextResponse.json({ error: 'Failed to validate discount code' }, { status: 500 });
  }
}
