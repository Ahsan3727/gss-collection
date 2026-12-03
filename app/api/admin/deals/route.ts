import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdminApi } from '@/lib/admin-auth';
import { parseDealWrite } from '@/lib/deal-write';
import { revalidateDealCaches } from '@/lib/deals';
import {
  applyDealPrice,
  classifyDealStatus,
  DEAL_LIMITS,
  minSnapshotVariantPrice,
  snapshotTotalStock,
  type DealProductSnapshot,
  type DealRecord,
} from '@/lib/deals-shared';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Product } from '@/lib/models/Product';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

const STATUS_RANK: Record<ReturnType<typeof classifyDealStatus>, number> = {
  live: 0,
  scheduled: 1,
  rotation: 2,
  'sold-out': 3,
  paused: 4,
  ended: 5,
};

export async function GET() {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    await connectDB();
    const [rawDeals, rawProducts] = await Promise.all([
      DailyDeal.find().sort({ sortOrder: 1, startsAt: -1, createdAt: -1 }).lean(),
      Product.find({ status: 'active' })
        .sort({ createdAt: -1 })
        .select('id handle title setting cat kind base compareAt stones sizes photos status variants inventory')
        .lean(),
    ]);

    const now = new Date();
    const deals = (JSON.parse(JSON.stringify(rawDeals || [])) as DealRecord[]).sort(
      (a, b) =>
        STATUS_RANK[classifyDealStatus(a, now)] - STATUS_RANK[classifyDealStatus(b, now)] ||
        a.sortOrder - b.sortOrder
    );

    const products = (JSON.parse(JSON.stringify(rawProducts || [])) as DealProductSnapshot[]).map(
      (p) => ({
        ...p,
        totalStock: snapshotTotalStock(p),
        minPrice: minSnapshotVariantPrice(p),
      })
    );

    return NextResponse.json({ deals, products });
  } catch (err) {
    console.error('[Deals GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load daily deals' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    const parsed = parseDealWrite(bodyResult.data);
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await connectDB();
    const product = await Product.findOne({
      $or: [{ id: parsed.data.productId }, { handle: parsed.data.productId.toLowerCase() }],
    }).lean();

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
    const lowestDeal = applyDealPrice(minVariant, product.compareAt, parsed.data);
    if (parsed.data.discountType === 'fixed' && minVariant - parsed.data.discountValue < DEAL_LIMITS.minDealFloorPrice) {
      return NextResponse.json(
        {
          error: `Discount of Rs. ${parsed.data.discountValue.toLocaleString()} leaves the lowest variant below Rs. ${DEAL_LIMITS.minDealFloorPrice}.`,
        },
        { status: 400 }
      );
    }
    if (lowestDeal.savings <= 0) {
      return NextResponse.json(
        { error: 'Deal discount must reduce the product price.' },
        { status: 400 }
      );
    }

    const created = await DailyDeal.create({
      ...parsed.data,
      productId: product.id,
      productHandle: product.handle,
      claimedQty: 0,
      claimedDateKey: '',
    });

    await logAdminAction(
      auth.user.email,
      'deal_create',
      'DailyDeal',
      String(created._id),
      {
        productHandle: created.productHandle,
        discountType: created.discountType,
        discountValue: created.discountValue,
        mode: created.mode,
      },
      clientIpFromRequest(req)
    );

    revalidateDealCaches();

    return NextResponse.json(
      { success: true, deal: JSON.parse(JSON.stringify(created)) },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create daily deal';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
