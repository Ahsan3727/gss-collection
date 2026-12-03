import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { requireAdminApi } from '@/lib/admin-auth';
import { ensureCategories, getCategoriesWithCounts } from '@/lib/categories';
import { parseCategoryWrite } from '@/lib/category-write';
import { loadKinds } from '@/lib/kinds';
import { Category } from '@/lib/models/Category';
import { Page } from '@/lib/models/Page';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const categories = await getCategoriesWithCounts();
    return NextResponse.json({ categories });
  } catch (err) {
    console.error('[Categories GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load categories' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    await ensureCategories();
    const allKinds = await loadKinds(true);
    const parsed = parseCategoryWrite(
      bodyResult.data,
      allKinds.map((k) => k.slug)
    );
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const activeKindSlugs = new Set(allKinds.filter((k) => k.active).map((k) => k.slug));
    if (parsed.data.targetType !== 'page') {
      if (!activeKindSlugs.has(parsed.data.defaultKind)) {
        return NextResponse.json(
          { error: `Default item type "${parsed.data.defaultKind}" is hidden. Choose an active kind.` },
          { status: 400 }
        );
      }
      if (parsed.data.homeKindFilter !== 'all' && !activeKindSlugs.has(parsed.data.homeKindFilter)) {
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

    const existing = await Category.findOne({ slug: parsed.data.slug }).lean();
    if (existing) {
      return NextResponse.json(
        { error: 'A category with this web address already exists.' },
        { status: 409 }
      );
    }

    const created = await Category.create(parsed.data);
    await logAdminAction(
      auth.user.email,
      'category_create',
      'Category',
      created.slug,
      { name: created.name },
      clientIpFromRequest(req)
    );

    revalidateTag('categories');
    revalidateTag('products');
    revalidatePath('/', 'layout');
    revalidatePath('/');
    revalidatePath(`/collections/${created.slug}`);
    revalidatePath('/sitemap.xml');

    return NextResponse.json(
      {
        success: true,
        category: { ...JSON.parse(JSON.stringify(created)), productCount: 0 },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create category';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
