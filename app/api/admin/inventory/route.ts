import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models/Product';
import { requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

const singleUpdateSchema = z.object({
  productId: z.string().min(1),
  sku: z.string().optional(),
  stone: z.string().min(1),
  size: z.string().min(1),
  stock: z.number().finite().min(0).max(10000),
});

const bulkUpdateSchema = z.object({
  updates: z.array(singleUpdateSchema).min(1).max(200),
});

async function applyVariantUpdate(
  update: z.infer<typeof singleUpdateSchema>
): Promise<{ ok: true; handle: string; productId: string; updatedStock: number } | { ok: false; error: string; status: number }> {
  const { productId, sku, stone, size } = update;
  const newStock = Math.max(0, Math.floor(update.stock));

  const product = await Product.findOne({
    $or: [{ id: productId }, { handle: productId }],
  });

  if (!product) {
    return { ok: false, error: `Product not found (${productId})`, status: 404 };
  }

  let matched = false;
  if (product.variants && product.variants.length > 0) {
    const v = product.variants.find(
      (item) =>
        (stone && size && item.stone === stone && item.size === size) || (sku && item.sku === sku)
    );
    if (v) {
      v.stock = newStock;
      matched = true;
    }
  }

  if (product.inventory && stone && size) {
    const key = `${stone}:${size}`;
    product.inventory.set(key, newStock);
    matched = true;
  }

  if (!matched) {
    return { ok: false, error: `Variant not found (${stone}/${size})`, status: 404 };
  }

  await product.save();
  return { ok: true, handle: product.handle, productId: product.id, updatedStock: newStock };
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    const ip = clientIpFromRequest(req);

    // Bulk mode: { updates: [...] }
    const bulkParsed = bulkUpdateSchema.safeParse(bodyResult.data);
    if (bulkParsed.success) {
      await connectDB();
      const results: Array<{
        productId: string;
        sku?: string;
        stone: string;
        size: string;
        updatedStock: number;
      }> = [];
      const touchedHandles = new Set<string>();

      // Group updates by productId to minimize DB writes
      const byProduct = new Map<string, z.infer<typeof singleUpdateSchema>[]>();
      for (const item of bulkParsed.data.updates) {
        const list = byProduct.get(item.productId) || [];
        list.push(item);
        byProduct.set(item.productId, list);
      }

      for (const [productId, list] of byProduct.entries()) {
        const product = await Product.findOne({
          $or: [{ id: productId }, { handle: productId }],
        });
        if (!product) {
          return NextResponse.json(
            { error: `Product not found (${productId})` },
            { status: 404 }
          );
        }

        for (const item of list) {
          const newStock = Math.max(0, Math.floor(item.stock));
          let matched = false;
          if (product.variants && product.variants.length > 0) {
            const v = product.variants.find(
              (variant) =>
                (item.stone && item.size && variant.stone === item.stone && variant.size === item.size) ||
                (item.sku && variant.sku === item.sku)
            );
            if (v) {
              v.stock = newStock;
              matched = true;
            }
          }
          if (product.inventory && item.stone && item.size) {
            product.inventory.set(`${item.stone}:${item.size}`, newStock);
            matched = true;
          }
          if (!matched) {
            return NextResponse.json(
              { error: `Variant not found (${item.stone}/${item.size})` },
              { status: 404 }
            );
          }
          results.push({
            productId: product.id,
            sku: item.sku,
            stone: item.stone,
            size: item.size,
            updatedStock: newStock,
          });
        }

        await product.save();
        touchedHandles.add(product.handle);
      }

      await logAdminAction(
        auth.user.email,
        'stock_bulk_update',
        'Product',
        `${results.length} variants`,
        { count: results.length },
        ip
      );

      revalidateTag('products');
      revalidateTag('deals');
      for (const handle of touchedHandles) {
        revalidateTag(`product:${handle}`);
      }

      return NextResponse.json({
        success: true,
        updatedCount: results.length,
        results,
      });
    }

    // Single-variant mode (backward compatible)
    const parsed = singleUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid stock payload' }, { status: 400 });
    }

    await connectDB();
    const res = await applyVariantUpdate(parsed.data);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    await logAdminAction(
      auth.user.email,
      'stock_update',
      'Product',
      res.productId,
      {
        sku: parsed.data.sku,
        stone: parsed.data.stone,
        size: parsed.data.size,
        newStock: res.updatedStock,
      },
      ip
    );

    revalidateTag('products');
    revalidateTag('deals');
    revalidateTag(`product:${res.handle}`);

    return NextResponse.json({ success: true, updatedStock: res.updatedStock });
  } catch (err: unknown) {
    console.error('[Inventory PATCH Error]:', err);
    return NextResponse.json({ error: 'Failed to update stock' }, { status: 500 });
  }
}
