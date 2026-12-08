import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Discount } from '@/lib/models/Discount';
import { requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';

const discountPatchSchema = z.object({
  active: z.boolean().optional(),
  limit: z.number().finite().min(0).max(1000000).optional(),
  minOrder: z.number().finite().min(0).max(10000000).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid discount ID' }, { status: 400 });
  }

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    const parsed = discountPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid discount update payload' }, { status: 400 });
    }

    const update: Record<string, unknown> = {};
    if (typeof parsed.data.active === 'boolean') update.active = parsed.data.active;
    if (typeof parsed.data.limit === 'number') update.limit = Math.floor(parsed.data.limit);
    if (typeof parsed.data.minOrder === 'number') update.minOrder = Math.floor(parsed.data.minOrder);

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    await connectDB();
    const updated = await Discount.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ error: 'Discount code not found' }, { status: 404 });
    }

    await logAdminAction(
      auth.user.email,
      'discount_update',
      'Discount',
      updated.code,
      update,
      clientIpFromRequest(req)
    );

    return NextResponse.json({
      success: true,
      discount: JSON.parse(JSON.stringify(updated)),
    });
  } catch (err) {
    console.error('[Admin Discount PATCH Error]:', err);
    return NextResponse.json({ error: 'Failed to update discount code' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid discount ID' }, { status: 400 });
  }

  try {
    await connectDB();
    const deleted = await Discount.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Discount code not found' }, { status: 404 });
    }

    await logAdminAction(
      auth.user.email,
      'discount_delete',
      'Discount',
      deleted.code,
      { id },
      clientIpFromRequest(req)
    );

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Admin Discount DELETE Error]:', err);
    return NextResponse.json({ error: 'Failed to delete discount code' }, { status: 500 });
  }
}
