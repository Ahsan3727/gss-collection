import { z } from 'zod';
import { parseJsonBody } from '@/lib/http';
import {
  handleMobileOptions,
  mobileJson,
  requireMobileAdminApi,
} from '@/lib/mobile-auth';
import { isPushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

const registerDeviceSchema = z.object({
  fcmToken: z.string().max(500).optional(),
  deviceName: z.string().max(120).optional(),
  alertsEnabled: z.boolean().optional(),
});

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function POST(req: Request) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) {
      return mobileJson(req, { error: 'Invalid JSON request body' }, 400);
    }

    const parsed = registerDeviceSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return mobileJson(req, { error: 'Invalid device payload' }, 400);
    }

    const device = res.auth.device;
    if (typeof parsed.data.fcmToken === 'string') {
      device.fcmToken = parsed.data.fcmToken.trim();
    }
    if (typeof parsed.data.deviceName === 'string' && parsed.data.deviceName.trim()) {
      device.deviceName = parsed.data.deviceName.trim().slice(0, 120);
    }
    if (typeof parsed.data.alertsEnabled === 'boolean') {
      device.alertsEnabled = parsed.data.alertsEnabled;
    }
    device.lastSeenAt = new Date();
    await device.save();

    return mobileJson(req, {
      success: true,
      hasFcmToken: Boolean(device.fcmToken),
      alertsEnabled: device.alertsEnabled,
      pushConfigured: isPushConfigured(),
    });
  } catch (err) {
    console.error('[Mobile Device Register Error]:', err);
    return mobileJson(req, { error: 'Failed to register device' }, 500);
  }
}
