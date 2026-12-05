import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireAdminApi } from '@/lib/admin-auth';
import { ensureCategories } from '@/lib/categories';
import { parseCategoryWrite } from '@/lib/category-write';
import { loadKinds } from '@/lib/kinds';
import { Category } from '@/lib/models/Category';
import { Page } from '@/lib/models/Page';
import { Product } from '@/lib/models/Product';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { slug } = await params;
    const lookupSlug = decodeURIComponent(slug).toLowerCase().trim();
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    await ensureCategories();
    const [allKinds, category] = await Promise.all([
      loadKinds(true),
      Category.findOne({ slug: lookupSlug }),
    ]);
    if (!category) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const parsed = parseCategoryWrite(
      bodyResult.data,
      allKinds.map((k) => k.slug)
    );
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const activeKindSlugs = new Set(allKinds.filter((k) => k.active).map((k) => k.slug));
    if (parsed.data.targetType !== 'page') {
      if (
        parsed.data.defaultKind !== category.defaultKind &&
        !activeKindSlugs.has(parsed.data.defaultKind)
      ) {
        return NextResponse.json(
          { error: `Default item type "${parsed.data.defaultKind}" is hidden. Choose an active kind.` },
          { status: 400 }
        );
      }
      if (
        parsed.data.homeKindFilter !== 'all' &&
        parsed.data.homeKindFilter !== category.homeKindFilter &&
        !activeKindSlugs.has(parsed.data.homeKindFilter)
      ) {
        return NextResponse.json(
          { error: `Homepage filter "${parsed.data.homeKindFilter}" is hidden. Choose an active kind or All items.` },
          { status: 400 }
        );
      }
    }

    if (parsed.data.pageSlug) {
      const pageExists = await Page.exists({ slug: parsed.data.pageSlug });
      if (!pageExists) {
        return NextResponse.json(
          { error: `Linked page "/pages/${parsed.data.pageSlug}" does not exist. Create it in Pages first.` },
          { status: 400 }
        );
      }
    }

    const previousSlug = category.slug;
    if (parsed.data.slug !== previousSlug) {
      const taken = await Category.findOne({ slug: parsed.data.slug }).lean();
      if (taken) {
        return NextResponse.json(
          { error: 'A category with this web address already exists.' },
          { status: 409 }
        );
      }
    }

    category.set(parsed.data);
    await category.save();

    if (parsed.data.slug !== previousSlug) {
      await Product.updateMany({ cat: previousSlug }, { $set: { cat: parsed.data.slug } });
    }

    const productCount = await Product.countDocuments({ cat: category.slug });

    await logAdminAction(
      auth.user.email,
      'category_update',
      'Category',
      category.slug,
      {
        previousSlug,
        name: category.name,
      },
      clientIpFromRequest(req)
    );

    revalidateTag('categories');
    revalidateTag('products');
    revalidatePath('/', 'layout');
    revalidatePath('/');
    revalidatePath(`/collections/${previousSlug}`);
    revalidatePath(`/collections/${category.slug}`);
    revalidatePath('/sitemap.xml');

    return NextResponse.json({
      success: true,
      category: { ...JSON.parse(JSON.stringify(category)), productCount },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update category';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { slug } = await params;
    const lookupSlug = decodeURIComponent(slug).toLowerCase().trim();
    await ensureCategories();

    const category = await Category.findOne({ slug: lookupSlug });
    if (!category) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const productCount = await Product.countDocuments({ cat: category.slug });
    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${category.name}" while ${productCount} product${
            productCount === 1 ? '' : 's'
          } still belong to it. Move those products to another category first, or mark the category hidden.`,
        },
        { status: 409 }
      );
    }

    await category.deleteOne();
    await logAdminAction(
      auth.user.email,
      'category_delete',
      'Category',
      category.slug,
      { name: category.name },
      clientIpFromRequest(req)
    );

    revalidateTag('categories');
    revalidateTag('products');
    revalidatePath('/', 'layout');
    revalidatePath('/');
    revalidatePath(`/collections/${category.slug}`);
    revalidatePath('/sitemap.xml');

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[Category DELETE Error]:', err);
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 });
  }
}
