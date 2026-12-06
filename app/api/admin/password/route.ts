import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAdminApi } from '@/lib/admin-auth';
import { AdminUser } from '@/lib/models/AdminUser';
import { logAdminAction } from '@/lib/models/AuditLog';
import { AdminPasswordChangeSchema } from '@/lib/schemas';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest, rateLimit, rateLimitExceededResponse } from '@/lib/ratelimit';

export async function POST(req: Request) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  const ip = clientIpFromRequest(req);
  const limit = await rateLimit(`admin:pw:${auth.user.email}`, 5, 900);
  if (!limit.success) {
    return rateLimitExceededResponse(limit.reset, 'Too many password change attempts. Please retry later.');
  }

  const bodyResult = await parseJsonBody(req);
  if ('errorResponse' in bodyResult) return bodyResult.errorResponse;

  const parsed = AdminPasswordChangeSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.errors[0]?.message || 'Invalid password payload' },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    const user = await AdminUser.findOne({ email: auth.user.email.toLowerCase() });
    if (!user) {
      return NextResponse.json({ error: 'Admin account not found' }, { status: 404 });
    }

    const matches = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!matches) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
    }

    const nextEmail = (parsed.data.newEmail || '').trim().toLowerCase();
    const nextPassword = parsed.data.newPassword || '';
    const emailChanged = Boolean(nextEmail && nextEmail !== user.email);
    const passwordChanged = Boolean(nextPassword);

    if (!emailChanged && !passwordChanged) {
      return NextResponse.json(
        { error: 'Enter a new admin email address or a new password.' },
        { status: 400 }
      );
    }

    if (emailChanged) {
      const taken = await AdminUser.exists({ email: nextEmail, _id: { $ne: user._id } });
      if (taken) {
        return NextResponse.json(
          { error: 'An admin account with that email already exists.' },
          { status: 409 }
        );
      }
      user.email = nextEmail;
    }

    if (passwordChanged) {
      user.passwordHash = await bcrypt.hash(nextPassword, 12);
    }

    user.failedLoginAttempts = 0;
    user.lockoutUntil = undefined;
    await user.save();

    await logAdminAction(
      auth.user.email,
      'admin_password_changed',
      'AdminUser',
      user.id,
      {
        emailChanged,
        passwordChanged,
        ...(emailChanged ? { updatedEmail: user.email } : {}),
      },
      ip
    );

    const message = emailChanged
      ? 'Admin credentials updated. Please sign in again with your new email.'
      : 'Password updated successfully.';

    return NextResponse.json({
      success: true,
      email: user.email,
      emailChanged,
      passwordChanged,
      message,
    });
  } catch (err) {
    console.error('[Admin Password Change Error]:', err);
    return NextResponse.json({ error: 'Failed to update credentials' }, { status: 500 });
  }
}
