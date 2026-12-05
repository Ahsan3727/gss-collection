import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { connectDB } from '@/lib/db';
import { ensureCategories } from '@/lib/categories';
import { withDealInfo } from '@/lib/deals';
import { loadKinds, withKindInfo } from '@/lib/kinds';
import { inferKindSlug } from '@/lib/kinds-shared';
import { Category } from '@/lib/models/Category';
import { Product } from '@/lib/models/Product';
import { getAdminSession, requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import {
  buildProductDocument,
  parseProductWrite,
  productLookup,
  readDeltaMap,
} from '@/lib/product-write';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';
import type { ProductRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await connectDB();
    const product = await Product.findOne(productLookup(id)).lean();

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (product.status !== 'active') {
      const admin = await getAdminSession();
      if (!admin) {
        return NextResponse.json({ error: 'Product not found' }, { status: 404 });
      }
    }

    const [withKinds] = await withKindInfo([JSON.parse(JSON.stringify(product)) as ProductRecord]);
    const [enriched] = await withDealInfo([withKinds]);
    return NextResponse.json({ product: enriched });
  } catch (err: unknown) {
    console.error('[Product GET Error]:', err);
    return NextResponse.json({ error: 'Failed to retrieve product' }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    await connectDB();
    await ensureCategories();
    const [allKinds, product] = await Promise.all([
      loadKinds(true),
      Product.findOne(productLookup(id)),
    ]);

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const parsed = parseProductWrite(
      bodyResult.data,
      allKinds.map((k) => k.slug)
    );
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const chosenKind = allKinds.find((k) => k.slug === parsed.data.kind);
    const existingKind = inferKindSlug(product);
    if (!chosenKind || (!chosenKind.active && parsed.data.kind !== existingKind)) {
      return NextResponse.json(
        { error: `Kind "${parsed.data.kind}" is hidden. Choose an active kind or keep "${existingKind}".` },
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
        { error: 'Cannot assign products to a CMS Page category. Select a product collection category.' },
        { status: 400 }
      );
    }

      const handleTaken = await Product.findOne({
        _id: { $ne: product._id },
        $or: [{ handle: parsed.data.handle }, { id: parsed.data.handle }],
      }).lean();
      if (handleTaken) {
        return NextResponse.json({ error: 'A product with this handle already exists.' }, { status: 409 });
      }

      const previousHandle = product.handle;
      const previousCat = product.cat;
      const document = buildProductDocument(parsed.data, {
        id: product.id,
        existingDeltas: readDeltaMap(product.stoneDeltas),
      });

      product.set({
        handle: document.handle,
        title: document.title,
        setting: product.setting || document.setting,
        family: product.family || document.family,
        band: product.band || document.band,
        cat: document.cat,
        kind: document.kind,
        aud: product.cat === document.cat ? product.aud : document.aud,
        stones: document.stones,
        base: document.base,
        stoneDeltas: document.stoneDeltas,
        compareAt: document.compareAt,
        sizes: document.sizes,
        variants: document.variants,
        inventory: document.inventory,
        tags: document.tags,
        photos: document.photos,
        desc: document.desc,
        status: document.status,
      });
      product.markModified('stoneDeltas');
      product.markModified('inventory');

      await product.save();
      await logAdminAction(
        auth.user.email,
        'product_update',
        'Product',
        product.id,
        {
          title: product.title,
          handle: product.handle,
          status: product.status,
        },
        clientIpFromRequest(req)
      );

      revalidateTag('products');
      revalidateTag('categories');
      revalidateTag('deals');
      revalidateTag(`product:${previousHandle}`);
      revalidateTag(`product:${product.handle}`);
      revalidatePath('/');
      revalidatePath(`/collections/${previousCat}`);
      revalidatePath(`/collections/${product.cat}`);
      revalidatePath('/sitemap.xml');

      return NextResponse.json({ success: true, product: JSON.parse(JSON.stringify(product)) });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error updating product';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await requireAdminApi();
    if ('errorResponse' in auth) return auth.errorResponse;

    try {
      const { id } = await params;
      await connectDB();
      const product = await Product.findOne(productLookup(id));

      if (!product) {
        return NextResponse.json({ error: 'Product not found' }, { status: 404 });
      }

      product.status = 'archived';
      await product.save();

      await logAdminAction(
        auth.user.email,
        'product_archive',
        'Product',
        product.id,
        {
          title: product.title,
          handle: product.handle,
        },
        clientIpFromRequest(req)
      );

      revalidateTag('products');
      revalidateTag('categories');
      revalidateTag('deals');
      revalidateTag(`product:${product.handle}`);
      revalidatePath('/');
      revalidatePath(`/collections/${product.cat}`);
      revalidatePath('/sitemap.xml');

      return NextResponse.json({ success: true, message: 'Product archived' });
    } catch (err: unknown) {
      console.error('[Product Archive Error]:', err);
      return NextResponse.json({ error: 'Failed to archive product' }, { status: 500 });
    }
  }
