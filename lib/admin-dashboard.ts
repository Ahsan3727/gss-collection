import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models/Order';
import { Product } from '@/lib/models/Product';
import { Message } from '@/lib/models/Message';
import { Review } from '@/lib/models/Review';
import type { OrderRecord } from '@/lib/types';

export interface AdminNavCounts {
  unfulfilledOrders: number;
  unreadInquiries: number;
  pendingReviews: number;
  lowStockCount: number;
}

export interface LowStockVariantItem {
  productId: string;
  productTitle: string;
  handle: string;
  sku: string;
  stone: string;
  size: string;
  stock: number;
}

export interface DailyRevenuePoint {
  dateKey: string; // YYYY-MM-DD
  label: string; // e.g. "Dec 8"
  revenue: number;
  orders: number;
}

export interface AdminDashboardData {
  counts: AdminNavCounts;
  totalRevenue: number;
  totalOrders: number;
  activeProducts: number;
  todayRevenue: number;
  todayOrders: number;
  revenue7d: number;
  orders7d: number;
  revenue30d: number;
  orders30d: number;
  prev7dRevenue: number;
  series14d: DailyRevenuePoint[];
  unfulfilledList: OrderRecord[];
  recentOrders: OrderRecord[];
  lowStockItems: LowStockVariantItem[];
}

export const EMPTY_ADMIN_COUNTS: AdminNavCounts = {
  unfulfilledOrders: 0,
  unreadInquiries: 0,
  pendingReviews: 0,
  lowStockCount: 0,
};

export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  try {
    await connectDB();
    const [unfulfilledOrders, unreadInquiries, pendingReviews, lowStockAgg] = await Promise.all([
      Order.countDocuments({ fulfil: { $in: ['unfulfilled', 'processing'] } }),
      Message.countDocuments({ read: false }),
      Review.countDocuments({ approved: false }),
      Product.aggregate<{ count: number }>([
        { $match: { status: 'active' } },
        { $unwind: '$variants' },
        { $match: { 'variants.stock': { $lte: 3 } } },
        { $count: 'count' },
      ]),
    ]);

    return {
      unfulfilledOrders,
      unreadInquiries,
      pendingReviews,
      lowStockCount: lowStockAgg[0]?.count || 0,
    };
  } catch (err) {
    console.error('[getAdminNavCounts] Error:', err);
    return { ...EMPTY_ADMIN_COUNTS };
  }
}

function formatDayKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortLabel(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  await connectDB();

  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start7d = new Date(startOfToday.getTime() - 6 * 86400_000);
  const startPrev7d = new Date(startOfToday.getTime() - 13 * 86400_000);
  const start14d = new Date(startOfToday.getTime() - 13 * 86400_000);
  const start30d = new Date(startOfToday.getTime() - 29 * 86400_000);

  const [
    counts,
    totalOrders,
    activeProducts,
    revenueSummaryAgg,
    daily14dAgg,
    unfulfilledDocs,
    recentDocs,
    lowStockDocs,
  ] = await Promise.all([
    getAdminNavCounts(),
    Order.countDocuments(),
    Product.countDocuments({ status: 'active' }),
    Order.aggregate<{
      totalRevenue: number;
      todayRevenue: number;
      todayOrders: number;
      revenue7d: number;
      orders7d: number;
      prev7dRevenue: number;
      revenue30d: number;
      orders30d: number;
    }>([
      { $match: { fulfil: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$total' },
          todayRevenue: {
            $sum: { $cond: [{ $gte: ['$createdAt', startOfToday] }, '$total', 0] },
          },
          todayOrders: {
            $sum: { $cond: [{ $gte: ['$createdAt', startOfToday] }, 1, 0] },
          },
          revenue7d: {
            $sum: { $cond: [{ $gte: ['$createdAt', start7d] }, '$total', 0] },
          },
          orders7d: {
            $sum: { $cond: [{ $gte: ['$createdAt', start7d] }, 1, 0] },
          },
          prev7dRevenue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $gte: ['$createdAt', startPrev7d] },
                    { $lt: ['$createdAt', start7d] },
                  ],
                },
                '$total',
                0,
              ],
            },
          },
          revenue30d: {
            $sum: { $cond: [{ $gte: ['$createdAt', start30d] }, '$total', 0] },
          },
          orders30d: {
            $sum: { $cond: [{ $gte: ['$createdAt', start30d] }, 1, 0] },
          },
        },
      },
    ]),
    Order.aggregate<{ _id: string; revenue: number; orders: number }>([
      {
        $match: {
          fulfil: { $ne: 'cancelled' },
          createdAt: { $gte: start14d },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 },
        },
      },
    ]),
    Order.find({ fulfil: { $in: ['unfulfilled', 'processing'] } })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    Order.find().sort({ createdAt: -1 }).limit(10).lean(),
    Product.aggregate<LowStockVariantItem>([
      { $match: { status: 'active' } },
      { $unwind: '$variants' },
      { $match: { 'variants.stock': { $lte: 3 } } },
      { $sort: { 'variants.stock': 1, title: 1 } },
      { $limit: 12 },
      {
        $project: {
          _id: 0,
          productId: '$id',
          productTitle: '$title',
          handle: '$handle',
          sku: '$variants.sku',
          stone: '$variants.stone',
          size: '$variants.size',
          stock: '$variants.stock',
        },
      },
    ]),
  ]);

  const dailyMap = new Map(daily14dAgg.map((row) => [row._id, row]));
  const series14d: DailyRevenuePoint[] = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(startOfToday.getTime() - i * 86400_000);
    const key = formatDayKey(d);
    const match = dailyMap.get(key);
    series14d.push({
      dateKey: key,
      label: formatShortLabel(d),
      revenue: match?.revenue || 0,
      orders: match?.orders || 0,
    });
  }

  const rev = revenueSummaryAgg[0];

  return {
    counts,
    totalRevenue: rev?.totalRevenue || 0,
    totalOrders,
    activeProducts,
    todayRevenue: rev?.todayRevenue || 0,
    todayOrders: rev?.todayOrders || 0,
    revenue7d: rev?.revenue7d || 0,
    orders7d: rev?.orders7d || 0,
    revenue30d: rev?.revenue30d || 0,
    orders30d: rev?.orders30d || 0,
    prev7dRevenue: rev?.prev7dRevenue || 0,
    series14d,
    unfulfilledList: JSON.parse(JSON.stringify(unfulfilledDocs)) as OrderRecord[],
    recentOrders: JSON.parse(JSON.stringify(recentDocs)) as OrderRecord[],
    lowStockItems: lowStockDocs,
  };
}
