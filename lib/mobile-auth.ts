import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { OwnerDevice, type IOwnerDevice } from '@/lib/models/OwnerDevice';
import { AdminUser } from '@/lib/models/AdminUser';
import { isAdminRole } from '@/lib/roles';

export const MOBILE_TOKEN_TTL_DAYS = 90;

const ALLOWED_CAPACITOR_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);

export function mobileCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('origin') || '').trim();
  const isLocalDev =
    ALLOWED_CAPACITOR_ORIGINS.has(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  const allowOrigin = isLocalDev ? origin : 'https://localhost';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function mobileJson(req: Request, body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: mobileCorsHeaders(req),
  });
}

export function handleMobileOptions(req: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: mobileCorsHeaders(req),
  });
}

export function generateMobileToken(): string {
  return `gss_mob_${crypto.randomBytes(32).toString('base64url')}`;
}

export function hashMobileToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function extractBearerToken(req: Request): string {
  const auth = (req.headers.get('authorization') || '').trim();
  if (!auth.toLowerCase().startsWith('bearer ')) return '';
  return auth.slice(7).trim();
}

export interface MobileAuthContext {
  device: IOwnerDevice;
  adminEmail: string;
  adminName: string;
  role: string;
}

export async function requireMobileAdminApi(
  req: Request
): Promise<{ auth: MobileAuthContext } | { errorResponse: NextResponse }> {
  const rawToken = extractBearerToken(req);
  if (!rawToken || rawToken.length < 20) {
    return {
      errorResponse: mobileJson(req, { error: 'Unauthorized. Sign in on the mobile app.' }, 401),
    };
  }

  try {
    await connectDB();
    const tokenHash = hashMobileToken(rawToken);
    const device = await OwnerDevice.findOne({ tokenHash });
    if (!device || device.expiresAt.getTime() <= Date.now()) {
      return {
        errorResponse: mobileJson(req, { error: 'Session expired. Please sign in again.' }, 401),
      };
    }

    const admin = await AdminUser.findOne({ email: device.adminEmail.toLowerCase() }).lean();
    if (!admin || !isAdminRole(admin.role)) {
      return {
        errorResponse: mobileJson(req, { error: 'Administrator account no longer authorized.' }, 403),
      };
    }

    // Slide expiry lightly on active requests (at most once per hour to avoid excess writes)
    if (Date.now() - device.lastSeenAt.getTime() > 60 * 60 * 1000) {
      device.lastSeenAt = new Date();
      device.expiresAt = new Date(Date.now() + MOBILE_TOKEN_TTL_DAYS * 86400_000);
      await device.save().catch(() => undefined);
    }

    return {
      auth: {
        device,
        adminEmail: admin.email,
        adminName: admin.name || device.adminName || 'Admin',
        role: admin.role,
      },
    };
  } catch (err) {
    console.error('[Mobile Auth Error]:', err);
    return {
      errorResponse: mobileJson(req, { error: 'Authentication service unavailable' }, 500),
    };
  }
}
