import { OwnerDevice } from '@/lib/models/OwnerDevice';
import { logAdminAction } from '@/lib/models/AuditLog';
import { clientIpFromRequest } from '@/lib/ratelimit';
import {
  handleMobileOptions,
  mobileJson,
  requireMobileAdminApi,
} from '@/lib/mobile-auth';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function POST(req: Request) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    await OwnerDevice.deleteOne({ _id: res.auth.device._id });
    await logAdminAction(
      res.auth.adminEmail,
      'mobile_logout',
      'OwnerDevice',
      res.auth.device.deviceName,
      undefined,
      clientIpFromRequest(req)
    );
    return mobileJson(req, { success: true });
  } catch (err) {
    console.error('[Mobile Logout Error]:', err);
    return mobileJson(req, { error: 'Failed to sign out device' }, 500);
  }
}
