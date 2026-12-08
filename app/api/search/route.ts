import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { withDealInfo } from '@/lib/deals';
import { withKindInfo } from '@/lib/kinds';
import { Product } from '@/lib/models/Product';
import { clientIpFromRequest, rateLimit, rateLimitExceededResponse } from '@/lib/ratelimit';
import type { ProductRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(req: Request) {
  try {
    const ip = clientIpFromRequest(req);
    const limit = await rateLimit(`search:${ip}`, 60, 60);
    if (!limit.success) {
      return rateLimitExceededResponse(limit.reset);
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const mode = (searchParams.get('mode') || '').trim().toLowerCase();
    const isSuggest = mode === 'suggest';

    if (!q || q.length < 2) {
      return NextResponse.json({ query: q, count: 0, results: [] });
    }

    // Limit length to avoid denial of service
    const sanitized = escapeRegex(q.slice(0, 64));

    await connectDB();
    const regex = new RegExp(sanitized, 'i');

    const products = await Product.find({
      status: 'active',
      $or: [
        { title: { $regex: regex } },
        { desc: { $regex: regex } },
        { tags: { $in: [regex] } },
        { stones: { $in: [regex] } },
        { cat: { $regex: regex } },
      ],
    })
      .select('id handle title setting cat kind base compareAt stones photos status')
      .sort({ sold: -1, createdAt: -1 })
      .limit(isSuggest ? 6 : 16)
      .lean();

    const serialized = JSON.parse(JSON.stringify(products)) as ProductRecord[];
    const withKinds = isSuggest ? serialized : await withKindInfo(serialized);
    const results = await withDealInfo(withKinds);

    if (isSuggest) {
      return NextResponse.json({
        query: q,
        count: results.length,
        results: results.map((item) => ({
          id: item.id,
          handle: item.handle,
          title: item.title,
          base: item.base,
          compareAt: item.compareAt,
          photo: item.photos?.[0] || '',
          stones: item.stones || [],
          dealInfo: item.dealInfo || null,
        })),
      });
    }

    return NextResponse.json({
      query: q,
      count: results.length,
      results,
    });
  } catch (err: unknown) {
    console.error('[Search API Error]:', err);
    return NextResponse.json({ query: '', results: [], error: 'Search temporarily unavailable' }, { status: 500 });
  }
}
