import { revalidateTag } from 'next/cache';
import { Order, orderLookup } from '@/lib/models/Order';
import { logAdminAction } from '@/lib/models/AuditLog';
import { clientIpFromRequest } from '@/lib/ratelimit';
import {
  handleMobileOptions,
  mobileJson,
  requireMobileAdminApi,
} from '@/lib/mobile-auth';
import { sendStopAlarmPush } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function POST(req: Request, { params }: { params: Promise<{ orderNo: string }> }) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    const { orderNo } = await params;
    const order = await Order.findOne(orderLookup(orderNo));
    if (!order) {
      return mobileJson(req, { error: 'Order not found' }, 404);
    }

    const alreadyAcknowledged = Boolean(order.ownerAcknowledgedAt);
    if (!alreadyAcknowledged) {
      order.ownerAcknowledgedAt = new Date();
      order.ownerAcknowledgedBy = res.auth.adminEmail;
      await order.save();
      revalidateTag('orders');
    }

    await sendStopAlarmPush(order.orderNo, String(res.auth.device._id)).catch(() => undefined);

    await logAdminAction(
      res.auth.adminEmail,
      'mobile_order_acknowledge',
      'Order',
      order.orderNo,
      { device: res.auth.device.deviceName },
      clientIpFromRequest(req)
    );

    return mobileJson(req, {
      success: true,
      orderNo: order.orderNo,
      ownerAcknowledgedAt: order.ownerAcknowledgedAt,
      alreadyAcknowledged,
    });
  } catch (err) {
    console.error('[Mobile Order Acknowledge Error]:', err);
    return mobileJson(req, { error: 'Failed to acknowledge order' }, 500);
  }
}
