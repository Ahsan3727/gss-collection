import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { connectDB } from '@/lib/db';
import { pktDateKey } from '@/lib/deals-shared';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Order, orderLookup } from '@/lib/models/Order';
import { Product } from '@/lib/models/Product';
import { requireAdminApi } from '@/lib/admin-auth';
import { logAdminAction } from '@/lib/models/AuditLog';
import { restoreStock } from '@/lib/stock';
import { AdminOrderPatchSchema } from '@/lib/schemas';
import { parseJsonBody } from '@/lib/http';
import { clientIpFromRequest } from '@/lib/ratelimit';
import { sendStopAlarmPush } from '@/lib/push';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    await connectDB();
    const order = await Order.findOne(orderLookup(id)).lean();

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    return NextResponse.json({ order: JSON.parse(JSON.stringify(order)) });
  } catch (err: unknown) {
    console.error('[Admin Order GET Error]:', err);
    return NextResponse.json({ error: 'Error loading order' }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminApi();
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    const bodyResult = await parseJsonBody(req);
    if ('errorResponse' in bodyResult) return bodyResult.errorResponse;
    const parsed = AdminOrderPatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || 'Invalid order update' },
        { status: 400 }
      );
    }

    const { fulfil, payStatus, trackingCarrier, trackingNumber, adminNote } = parsed.data;

    await connectDB();
    const order = await Order.findOne(orderLookup(id));

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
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
          const restored = await restoreStock(Product, product._id, mode, item.stone, item.size, item.qty);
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
        } else {
          order.timeline.push({
            at: new Date(),
            text: `Restocked ${restoredItems} of ${order.items.length} item(s); verify remaining deleted or edited variants manually.`,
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
        text: `${auth.user.name}: ${adminNote.trim()}`,
      });
    }

    const newlyAcknowledged = !order.ownerAcknowledgedAt;
    if (newlyAcknowledged) {
      order.ownerAcknowledgedAt = new Date();
      order.ownerAcknowledgedBy = auth.user.email;
    }

    await order.save();

    if (newlyAcknowledged) {
      await sendStopAlarmPush(order.orderNo).catch(() => undefined);
    }

    await logAdminAction(
      auth.user.email,
      'order_update',
      'Order',
      order.orderNo,
      {
        fulfil: order.fulfil,
        payStatus: order.payStatus,
        previousFulfil,
      },
      clientIpFromRequest(req)
    );

    revalidateTag('orders');
    if (restockedHandles.size > 0) {
      revalidateTag('products');
      restockedHandles.forEach((h) => revalidateTag(`product:${h}`));
    }

    return NextResponse.json({ success: true, order: JSON.parse(JSON.stringify(order)) });
  } catch (err: unknown) {
    console.error('[Admin Order Update Error]:', err);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
