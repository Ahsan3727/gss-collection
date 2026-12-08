import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { Review } from '@/lib/models/Review';
import { Product } from '@/lib/models/Product';
import { requireAdminApi } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const status = (searchParams.get('status') || 'all').toLowerCase();

    const query: Record<string, unknown> = {};
    if (status === 'pending') query.approved = false;
    else if (status === 'approved') query.approved = true;

    await connectDB();
    const [reviews, pendingCount, approvedCount] = await Promise.all([
      Review.find(query).sort({ createdAt: -1 }).limit(100).lean(),
      Review.countDocuments({ approved: false }),
      Review.countDocuments({ approved: true }),
    ]);

    const productKeys = Array.from(new Set(reviews.map((r) => r.productId).filter(Boolean)));
    const products = productKeys.length
      ? await Product.find({
          $or: [{ id: { $in: productKeys } }, { handle: { $in: productKeys } }],
        })
          .select('id handle title')
          .lean()
      : [];

    const titleMap = new Map<string, { title: string; handle: string }>();
    for (const p of products) {
      titleMap.set(p.id, { title: p.title, handle: p.handle });
      titleMap.set(p.handle, { title: p.title, handle: p.handle });
    }

    const enriched = reviews.map((r) => {
      const prod = titleMap.get(r.productId);
      return {
        ...JSON.parse(JSON.stringify(r)),
        productTitle: prod?.title || r.productId,
        productHandle: prod?.handle || '',
      };
    });

    return NextResponse.json({
      reviews: enriched,
      counts: {
        pending: pendingCount,
        approved: approvedCount,
        all: pendingCount + approvedCount,
      },
    });
  } catch (err) {
    console.error('[Admin Reviews GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load reviews' }, { status: 500 });
  }
}
