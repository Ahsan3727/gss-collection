import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { ensureKinds, revalidateKindCaches } from '@/lib/kinds';
import { parseKindWrite } from '@/lib/kind-write';
import { Category } from '@/lib/models/Category';
import { Kind } from '@/lib/models/Kind';
import { Product } from '@/lib/models/Product';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

async function countReferences(slug: string) {
  const [productCount, categoryCount] = await Promise.all([
    Product.countDocuments({ kind: slug }),
    Category.countDocuments({ $or: [{ defaultKind: slug }, { homeKindFilter: slug }] }),
  ]);
  return { productCount, categoryCount };
}

export async function PATCH(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { slug } = await params;
    const lookupSlug = decodeURIComponent(slug).toLowerCase().trim();
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    if (!bodyResult.data || typeof bodyResult.data !== 'object' || Array.isArray(bodyResult.data)) {
      return NextResponse.json({ error: 'Kind details are required.' }, { status: 400 });
    }

    await ensureKinds();
    const kind = await Kind.findOne({ slug: lookupSlug });
    if (!kind) {
      return NextResponse.json({ error: 'Kind not found' }, { status: 404 });
    }

    const parsed = parseKindWrite({
      ...(bodyResult.data as Record<string, unknown>),
      slug: kind.slug,
    });
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (kind.active && !parsed.data.active) {
      const otherActive = await Kind.countDocuments({ active: true, slug: { $ne: kind.slug } });
      if (otherActive === 0) {
        return NextResponse.json(
          { error: 'Keep at least one active kind in the store.' },
          { status: 400 }
        );
      }
    }

    kind.set({
      ...parsed.data,
      slug: kind.slug,
      system: Boolean(kind.system),
    });
    await kind.save();

    const { productCount, categoryCount } = await countReferences(kind.slug);
    await logAdminAction(
      auth.user.email,
      'kind_update',
      'Kind',
      kind.slug,
      { name: kind.name, sizeMode: kind.sizeMode, active: kind.active },
      clientIpFromRequest(req)
    );

    revalidateKindCaches();

    return NextResponse.json({
      success: true,
      kind: { ...JSON.parse(JSON.stringify(kind)), productCount, categoryCount },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to update kind';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { slug } = await params;
    const lookupSlug = decodeURIComponent(slug).toLowerCase().trim();
    await ensureKinds();

    const kind = await Kind.findOne({ slug: lookupSlug });
    if (!kind) {
      return NextResponse.json({ error: 'Kind not found' }, { status: 404 });
    }

    if (kind.system) {
      return NextResponse.json(
        { error: 'Built-in kinds cannot be deleted. You can edit their labels or hide them instead.' },
        { status: 400 }
      );
    }

    const { productCount, categoryCount } = await countReferences(kind.slug);
    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${kind.name}" while ${productCount} product${
            productCount === 1 ? '' : 's'
          } still use it. Change their kind first, or mark this kind hidden.`,
        },
        { status: 409 }
      );
    }
    if (categoryCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete "${kind.name}" while ${categoryCount} categor${
            categoryCount === 1 ? 'y' : 'ies'
          } still reference it. Update those categories first, or mark this kind hidden.`,
        },
        { status: 409 }
      );
    }

    await kind.deleteOne();
    await logAdminAction(
      auth.user.email,
      'kind_delete',
      'Kind',
      kind.slug,
      { name: kind.name },
      clientIpFromRequest(req)
    );

    revalidateKindCaches();

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[Kind DELETE Error]:', err);
    return NextResponse.json({ error: 'Failed to delete kind' }, { status: 500 });
  }
}
