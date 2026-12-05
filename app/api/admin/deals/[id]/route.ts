import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdminApi } from '@/lib/admin-auth';
import { parseDealWrite } from '@/lib/deal-write';
import { revalidateDealCaches } from '@/lib/deals';
import {
  DEAL_LIMITS,
  minSnapshotVariantPrice,
  type DealProductSnapshot,
} from '@/lib/deals-shared';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Product } from '@/lib/models/Product';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid deal ID' }, { status: 400 });
  }

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    if (!bodyResult.data || typeof bodyResult.data !== 'object' || Array.isArray(bodyResult.data)) {
      return NextResponse.json({ error: 'Daily deal details are required.' }, { status: 400 });
    }

    const parsed = parseDealWrite(bodyResult.data);
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await connectDB();
    const [deal, product] = await Promise.all([
      DailyDeal.findById(id),
      Product.findOne({
        $or: [{ id: parsed.data.productId }, { handle: parsed.data.productId.toLowerCase() }],
      }).lean(),
    ]);

    if (!deal) {
      return NextResponse.json({ error: 'Daily deal not found' }, { status: 404 });
    }
    if (!product) {
      return NextResponse.json({ error: 'Selected product was not found.' }, { status: 404 });
    }
    if (product.status !== 'active') {
      return NextResponse.json(
        { error: 'Only active products can be scheduled for a Daily Deal.' },
        { status: 400 }
      );
    }

    const minVariant = minSnapshotVariantPrice(product as unknown as DealProductSnapshot);
    if (
      parsed.data.discountType === 'fixed' &&
      minVariant - parsed.data.discountValue < DEAL_LIMITS.minDealFloorPrice
    ) {
      return NextResponse.json(
        {
          error: `Discount of Rs. ${parsed.data.discountValue.toLocaleString()} leaves the lowest variant below Rs. ${DEAL_LIMITS.minDealFloorPrice}.`,
        },
        { status: 400 }
      );
    }

    const resetClaims = Boolean((bodyResult.data as Record<string, unknown>).resetClaims);
    deal.set({
      ...parsed.data,
      productId: product.id,
      productHandle: product.handle,
      ...(resetClaims ? { claimedQty: 0, claimedDateKey: '' } : {}),
    });
    await deal.save();

    await logAdminAction(
      auth.user.email,
      'deal_update',
      'DailyDeal',
      String(deal._id),
      {
        productHandle: deal.productHandle,
        discountType: deal.discountType,
        discountValue: deal.discountValue,
        active: deal.active,
        resetClaims,
      },
      clientIpFromRequest(req)
    );

    revalidateDealCaches();

    return NextResponse.json({ success: true, deal: JSON.parse(JSON.stringify(deal)) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update daily deal';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid deal ID' }, { status: 400 });
  }

  try {
    await connectDB();
    const deleted = await DailyDeal.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Daily deal not found' }, { status: 404 });
    }

    await logAdminAction(
      auth.user.email,
      'deal_delete',
      'DailyDeal',
      String(deleted._id),
      { productHandle: deleted.productHandle, title: deleted.title },
      clientIpFromRequest(req)
    );

    revalidateDealCaches();

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[Deal DELETE Error]:', err);
    return NextResponse.json({ error: 'Failed to delete daily deal' }, { status: 500 });
  }
}
