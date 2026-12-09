import {
  handleMobileOptions,
  mobileJson,
  requireMobileAdminApi,
} from '@/lib/mobile-auth';
import { sendTestAlarmPushToToken } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function POST(req: Request) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  const pushRes = await sendTestAlarmPushToToken(res.auth.device.fcmToken || '');
  if (!pushRes.ok) {
    return mobileJson(req, { error: pushRes.error }, 400);
  }

  return mobileJson(req, {
    success: true,
    message: 'Test alarm push sent to this device.',
  });
}
