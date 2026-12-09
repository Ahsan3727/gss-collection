import { Order } from '@/lib/models/Order';
import {
  handleMobileOptions,
  mobileJson,
  requireMobileAdminApi,
} from '@/lib/mobile-auth';
import { isPushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return handleMobileOptions(req);
}

export async function GET(req: Request) {
  const res = await requireMobileAdminApi(req);
  if ('errorResponse' in res) return res.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const filter = (searchParams.get('filter') || 'all').toLowerCase();
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '30', 10) || 30));

    const query: Record<string, unknown> = {};
    if (filter === 'unacknowledged') {
      query.ownerAcknowledgedAt = null;
      query.fulfil = { $ne: 'cancelled' };
    } else if (filter === 'unfulfilled') {
      query.fulfil = { $in: ['unfulfilled', 'processing'] };
    }

    const [orders, unacknowledged, unfulfilled, total] = await Promise.all([
      Order.find(query)
        .select(
          'orderNo items subtotal discount discountCode shipping total payMethod payStatus fulfil tracking contact address note ownerAcknowledgedAt ownerAcknowledgedBy createdAt updatedAt'
        )
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Order.countDocuments({ ownerAcknowledgedAt: null, fulfil: { $ne: 'cancelled' } }),
      Order.countDocuments({ fulfil: { $in: ['unfulfilled', 'processing'] } }),
      Order.countDocuments(),
    ]);

    return mobileJson(req, {
      orders: JSON.parse(JSON.stringify(orders)),
      counts: {
        unacknowledged,
        unfulfilled,
        total,
      },
      pushConfigured: isPushConfigured(),
    });
  } catch (err) {
    console.error('[Mobile Orders GET Error]:', err);
    return mobileJson(req, { error: 'Failed to load orders' }, 500);
  }
}
