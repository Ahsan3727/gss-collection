import mongoose from 'mongoose';
import { revalidateTag } from 'next/cache';
import { pktDateKey } from '@/lib/deals-shared';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Order, orderLookup } from '@/lib/models/Order';
import { Product } from '@/lib/models/Product';
import { logAdminAction } from '@/lib/models/AuditLog';
import { restoreStock } from '@/lib/stock';
import { AdminOrderPatchSchema } from '@/lib/schemas';
import { parseJsonBody } from '@/lib/http';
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

export async function GET(req: Request, { params }: { params: Promise<{ orderNo: string }> }) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    const { orderNo } = await params;
    const order = await Order.findOne(orderLookup(orderNo)).lean();
    if (!order) {
      return mobileJson(req, { error: 'Order not found' }, 404);
    }
    return mobileJson(req, { order: JSON.parse(JSON.stringify(order)) });
  } catch (err) {
    console.error('[Mobile Order GET Error]:', err);
    return mobileJson(req, { error: 'Failed to load order details' }, 500);
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ orderNo: string }> }) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    const { orderNo } = await params;
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) {
      return mobileJson(req, { error: 'Invalid JSON request body' }, 400);
    }

    const parsed = AdminOrderPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return mobileJson(
        req,
        { error: parsed.error.errors[0]?.message || 'Invalid order update' },
        400
      );
    }

    const { fulfil, payStatus, trackingCarrier, trackingNumber, adminNote } = parsed.data;
    const order = await Order.findOne(orderLookup(orderNo));
    if (!order) {
      return mobileJson(req, { error: 'Order not found' }, 404);
    }

    const previousFulfil = order.fulfil;
    const restockedHandles = new Set<string>();

    if (fulfil && fulfil !== order.fulfil) {
      order.fulfil = fulfil;
      order.timeline.push({
        at: new Date(),
        text: `Fulfillment status updated to: ${fulfil.toUpperCase()}`,
      });

      if (fulfil === 'cancelled' && !order.restocked) {
        let restoredItems = 0;
        for (const item of order.items) {
          const product = await Product.findOne(
            { id: item.productId },
            { variants: 1, handle: 1 }
          ).lean();
          if (!product) continue;
          const mode = product.variants && product.variants.length > 0 ? 'variant' : 'legacy';
          const restored = await restoreStock(
            Product,
            product._id,
            mode,
            item.stone,
            item.size,
            item.qty
          );
          if (restored) {
            restoredItems += 1;
            if (product.handle) restockedHandles.add(product.handle);
          }
        }
        if (restoredItems === order.items.length) {
          order.restocked = true;
          order.timeline.push({
            at: new Date(),
            text: `All ${order.items.length} item(s) returned to available stock inventory.`,
          });
        }
      }

      if (fulfil === 'cancelled' && !order.dealRestored) {
        const restoreByDeal = new Map<string, number>();
        for (const item of order.items) {
          if (item.dealId && mongoose.Types.ObjectId.isValid(item.dealId)) {
            restoreByDeal.set(item.dealId, (restoreByDeal.get(item.dealId) || 0) + item.qty);
          }
        }
        if (restoreByDeal.size > 0) {
          const orderDayKey = pktDateKey(order.createdAt ? new Date(order.createdAt) : new Date());
          for (const [dealId, qtyToRestore] of Array.from(restoreByDeal.entries())) {
            await DailyDeal.updateOne(
              {
                _id: dealId,
                claimedQty: { $gte: qtyToRestore },
                $or: [{ mode: 'scheduled' }, { mode: 'rotation', claimedDateKey: orderDayKey }],
              },
              { $inc: { claimedQty: -qtyToRestore } }
            ).catch(() => undefined);
          }
          order.dealRestored = true;
          revalidateTag('deals');
        }
      }
    }

    if (payStatus && payStatus !== order.payStatus) {
      order.payStatus = payStatus;
      order.timeline.push({
        at: new Date(),
        text: `Payment marked as: ${payStatus.toUpperCase()}`,
      });
    }

    if (trackingNumber) {
      order.tracking = {
        carrier: trackingCarrier || 'TCS Express',
        number: trackingNumber,
      };
      order.timeline.push({
        at: new Date(),
        text: `Courier tracking assigned: ${trackingCarrier || 'TCS Express'} #${trackingNumber}`,
      });
    }

    if (adminNote && adminNote.trim()) {
      order.adminNotes.push({
        at: new Date(),
        text: `${res.auth.adminName} (App): ${adminNote.trim()}`,
      });
    }

    const newlyAcknowledged = !order.ownerAcknowledgedAt;
    if (newlyAcknowledged) {
      order.ownerAcknowledgedAt = new Date();
      order.ownerAcknowledgedBy = res.auth.adminEmail;
    }

    await order.save();

    if (newlyAcknowledged) {
      await sendStopAlarmPush(order.orderNo, String(res.auth.device._id)).catch(() => undefined);
    }

    await logAdminAction(
      res.auth.adminEmail,
      'mobile_order_update',
      'Order',
      order.orderNo,
      { fulfil: order.fulfil, payStatus: order.payStatus, previousFulfil },
      clientIpFromRequest(req)
    );

    revalidateTag('orders');
    if (restockedHandles.size > 0) {
      revalidateTag('products');
      restockedHandles.forEach((h) => revalidateTag(`product:${h}`));
    }

    return mobileJson(req, { success: true, order: JSON.parse(JSON.stringify(order)) });
  } catch (err) {
    console.error('[Mobile Order PATCH Error]:', err);
    return mobileJson(req, { error: 'Failed to update order' }, 500);
  }
}
