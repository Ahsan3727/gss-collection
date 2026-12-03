import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { connectDB } from '@/lib/db';
import { ensureCategories } from '@/lib/categories';
import { withDealInfo } from '@/lib/deals';
import { loadKinds, withKindInfo } from '@/lib/kinds';
import { Category } from '@/lib/models/Category';
import { Product } from '@/lib/models/Product';
import { requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import { buildProductDocument, parseProductWrite } from '@/lib/product-write';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';
import type { ProductRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const cat = searchParams.get('cat');
    const stone = searchParams.get('stone');
    const handles = searchParams.get('handles');
    const sort = searchParams.get('sort');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '24', 10) || 24));

    await connectDB();

    const query: Record<string, unknown> = { status: 'active' };

    if (cat && cat !== 'all') {
      query.cat = cat;
    }
    if (stone) {
      query.stones = stone;
    }
    if (handles) {
      const handleList = handles
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean)
        .slice(0, 50);
      query.handle = { $in: handleList };
    }

    let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === 'price-asc') sortOption = { base: 1 };
    else if (sort === 'price-desc') sortOption = { base: -1 };
    else if (sort === 'best') sortOption = { sold: -1 };

    const [total, products] = await Promise.all([
      Product.countDocuments(query),
      Product.find(query)
        .sort(sortOption)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const serialized = JSON.parse(JSON.stringify(products)) as ProductRecord[];
    const withKinds = await withKindInfo(serialized);
    const enriched = await withDealInfo(withKinds);

    return NextResponse.json({
      products: enriched,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err: unknown) {
    console.error('[Products API Error]:', err);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const authCheck = await requireAdminApi();
  if ('errorResponse' in authCheck) return authCheck.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    await connectDB();
    await ensureCategories();
    const allKinds = await loadKinds(true);

    const parsed = parseProductWrite(
      bodyResult.data,
      allKinds.map((k) => k.slug)
    );
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const chosenKind = allKinds.find((k) => k.slug === parsed.data.kind);
    if (!chosenKind || !chosenKind.active) {
      return NextResponse.json(
        { error: `Kind "${parsed.data.kind}" is hidden. Choose an active kind or reactivate it first.` },
        { status: 400 }
      );
    }

      const categoryDoc = await Category.findOne({ slug: parsed.data.cat })
        .select('targetType')
        .lean();
      if (!categoryDoc) {
        return NextResponse.json(
          { error: `Category "${parsed.data.cat}" does not exist. Create it in Categories first.` },
          { status: 400 }
        );
      }
      if (categoryDoc.targetType === 'page') {
        return NextResponse.json(
          { error: 'Cannot add products to a CMS Page category. Select a product collection category.' },
          { status: 400 }
        );
      }

      const existing = await Product.findOne({
        $or: [{ handle: parsed.data.handle }, { id: parsed.data.handle }],
      }).lean();
      if (existing) {
        return NextResponse.json({ error: 'A product with this handle already exists.' }, { status: 409 });
      }

      const document = buildProductDocument(parsed.data);
      const newProduct = await Product.create(document);
      await logAdminAction(
        authCheck.user.email,
        'product_create',
        'Product',
        newProduct.id,
        {
          title: newProduct.title,
          handle: newProduct.handle,
        },
        clientIpFromRequest(req)
      );

      revalidateTag('products');
      revalidateTag('categories');
      revalidateTag(`product:${newProduct.handle}`);
      revalidatePath('/');
      revalidatePath(`/collections/${newProduct.cat}`);
      revalidatePath('/sitemap.xml');

      return NextResponse.json(
        { success: true, product: JSON.parse(JSON.stringify(newProduct)) },
        { status: 201 }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error creating product';
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }
