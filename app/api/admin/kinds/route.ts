import { NextResponse } from 'next/server';
import { requireAdminApi } from '@/lib/admin-auth';
import { ensureKinds, getKindsWithCounts, revalidateKindCaches } from '@/lib/kinds';
import { parseKindWrite } from '@/lib/kind-write';
import { Kind } from '@/lib/models/Kind';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const kinds = await getKindsWithCounts();
    return NextResponse.json({ kinds });
  } catch (err) {
    console.error('[Kinds GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load product kinds' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    const parsed = parseKindWrite(bodyResult.data);
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await ensureKinds();
    const existing = await Kind.findOne({ slug: parsed.data.slug }).lean();
    if (existing) {
      return NextResponse.json(
        { error: 'A product kind with this identifier already exists.' },
        { status: 409 }
      );
    }

    const created = await Kind.create({ ...parsed.data, system: false });
    await logAdminAction(
      auth.user.email,
      'kind_create',
      'Kind',
      created.slug,
      { name: created.name, sizeMode: created.sizeMode },
      clientIpFromRequest(req)
    );

    revalidateKindCaches();

    return NextResponse.json(
      {
        success: true,
        kind: { ...JSON.parse(JSON.stringify(created)), productCount: 0, categoryCount: 0 },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create product kind';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
