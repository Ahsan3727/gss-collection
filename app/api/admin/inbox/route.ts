import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Message } from '@/lib/models/Message';
import { requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';

const inboxPatchSchema = z.object({
  id: z.string().min(1),
  read: z.boolean(),
});

const inboxDeleteSchema = z.object({
  id: z.string().min(1),
});

export async function GET(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const unreadOnly = searchParams.get('unread') === '1';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));

    const query: Record<string, unknown> = unreadOnly ? { read: false } : {};

    await connectDB();
    const [total, unreadCount, messages] = await Promise.all([
      Message.countDocuments(query),
      Message.countDocuments({ read: false }),
      Message.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return NextResponse.json({
      messages: JSON.parse(JSON.stringify(messages)),
      total,
      unreadCount,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load inquiries' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

    const parsed = inboxPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success || !mongoose.isValidObjectId(parsed.data.id)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    await connectDB();
    const updated = await Message.findByIdAndUpdate(
      parsed.data.id,
      { read: parsed.data.read },
      { new: true }
    );
    if (!updated) {
      return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to update message' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    let id = (searchParams.get('id') || '').trim();

    if (!id) {
      const bodyResult = await parseJsonBody(req);
      if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
      const parsed = inboxDeleteSchema.safeParse(bodyResult.data);
      if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid inquiry ID' }, { status: 400 });
      }
      id = parsed.data.id;
    }

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid inquiry ID' }, { status: 400 });
    }

    await connectDB();
    const deleted = await Message.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 });
    }

    await logAdminAction(
      auth.user.email,
      'inquiry_delete',
      'Message',
      id,
      { email: deleted.email },
      clientIpFromRequest(req)
    );

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete inquiry' }, { status: 500 });
  }
}
