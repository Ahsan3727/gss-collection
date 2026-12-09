import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { AdminUser } from '@/lib/models/AdminUser';
import { OwnerDevice } from '@/lib/models/OwnerDevice';
import { logAdminAction } from '@/lib/models/AuditLog';
import { isAdminRole } from '@/lib/roles';
import { clientIpFromRequest, rateLimit } from '@/lib/ratelimit';
import { parseJsonBody } from '@/lib/http';
import {
  MOBILE_TOKEN_TTL_DAYS,
  generateMobileToken,
  handleMobileOptions,
  hashMobileToken,
  mobileJson,
} from '@/lib/mobile-auth';
import { isPushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const mobileLoginSchema = z.object({
  email: z.string().email('Valid admin email is required'),
  password: z.string().min(1, 'Password is required'),
  deviceName: z.string().max(120).optional(),
  fcmToken: z.string().max(500).optional(),
});

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function POST(req: Request) {
  try {
    const ip = clientIpFromRequest(req);
    const ipLimit = await rateLimit(`mobile-login:${ip}`, 10, 900);
    if (!ipLimit.success) {
      return mobileJson(
        req,
        { error: 'Too many sign-in attempts from this network. Please retry in 15 minutes.' },
        429
      );
    }

    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) {
      return mobileJson(req, { error: 'Invalid JSON request body' }, 400);
    }

    const parsed = mobileLoginSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return mobileJson(
        req,
        { error: parsed.error.errors[0]?.message || 'Please enter email and password.' },
        400
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const { password, deviceName, fcmToken } = parsed.data;

    await connectDB();
    const admin = await AdminUser.findOne({ email });

    if (!admin || !isAdminRole(admin.role)) {
      return mobileJson(req, { error: 'Invalid email or password.' }, 401);
    }

    if (admin.lockoutUntil && admin.lockoutUntil.getTime() > Date.now()) {
      return mobileJson(
        req,
        { error: 'Account temporarily locked after failed attempts. Please wait 15 minutes.' },
        423
      );
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      admin.failedLoginAttempts = (admin.failedLoginAttempts || 0) + 1;
      if (admin.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        admin.lockoutUntil = new Date(Date.now() + LOCK_DURATION_MS);
        admin.failedLoginAttempts = 0;
      }
      await admin.save();
      await logAdminAction(email, 'mobile_login_failed', 'AdminUser', email, undefined, ip);
      return mobileJson(req, { error: 'Invalid email or password.' }, 401);
    }

    admin.failedLoginAttempts = 0;
    admin.lockoutUntil = undefined;
    admin.lastLoginAt = new Date();
    await admin.save();

    const rawToken = generateMobileToken();
    const tokenHash = hashMobileToken(rawToken);
    const expiresAt = new Date(Date.now() + MOBILE_TOKEN_TTL_DAYS * 86400_000);

    await OwnerDevice.create({
      tokenHash,
      adminEmail: admin.email,
      adminName: admin.name || 'Admin',
      deviceName: (deviceName || 'Android Device').trim().slice(0, 120),
      fcmToken: (fcmToken || '').trim(),
      alertsEnabled: true,
      lastSeenAt: new Date(),
      expiresAt,
    });

    await logAdminAction(
      admin.email,
      'mobile_login_success',
      'OwnerDevice',
      (deviceName || 'Android Device').slice(0, 120),
      undefined,
      ip
    );

    return mobileJson(req, {
      success: true,
      token: rawToken,
      admin: {
        email: admin.email,
        name: admin.name || 'Admin',
        role: admin.role,
      },
      pushConfigured: isPushConfigured(),
    });
  } catch (err) {
    console.error('[Mobile Login Error]:', err);
    return mobileJson(req, { error: 'Unable to sign in right now. Please try again.' }, 500);
  }
}
