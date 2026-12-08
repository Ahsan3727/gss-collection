import Link from 'next/link';
import { requireAdminPage } from '@/lib/admin-auth';
import { getAdminDashboardData } from '@/lib/admin-dashboard';
import { getActiveDailyDeal } from '@/lib/deals';
import { formatMoney } from '@/lib/money';

export const dynamic = 'force-dynamic';

function formatDeltaPct(current: number, previous: number): string | null {
  if (previous <= 0) return current > 0 ? '+100%' : null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

export default async function AdminDashboardPage() {
  await requireAdminPage();
  const [data, activeDeal] = await Promise.all([
    getAdminDashboardData(),
    getActiveDailyDeal(),
  ]);

  const weekDelta = formatDeltaPct(data.revenue7d, data.prev7dRevenue);
  const maxDailyRevenue = Math.max(1, ...data.series14d.map((d) => d.revenue));

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10 space-y-8">
      {/* Header + Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-ink-2">
            Store Administration
          </span>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-ink mt-1">
            Dashboard Overview
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/products/new"
            className="bg-ink text-white px-4 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 transition-colors"
          >
            + New Product
          </Link>
          <Link
            href="/admin/orders"
            className="border border-line bg-white text-ink px-4 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-semibold hover:border-ink transition-colors"
          >
            Orders ({data.counts.unfulfilledOrders})
          </Link>
          <Link
            href="/admin/inventory"
            className="border border-line bg-white text-ink px-4 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-semibold hover:border-ink transition-colors"
          >
            Stock ({data.counts.lowStockCount} low)
          </Link>
          <Link
            href="/admin/reviews"
            className="border border-line bg-white text-ink px-4 min-h-[44px] inline-flex items-center text-xs uppercase tracking-wider font-semibold hover:border-ink transition-colors"
          >
            Reviews ({data.counts.pendingReviews})
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <div className="bg-white border border-line p-5">
          <span className="text-xs uppercase tracking-wider text-ink-2 block mb-1">
            Today&apos;s Sales
          </span>
          <span className="text-xl sm:text-2xl font-bold text-ink block">
            {formatMoney(data.todayRevenue)}
          </span>
          <span className="text-xs text-ink-2 mt-1 block">
            {data.todayOrders} order{data.todayOrders === 1 ? '' : 's'} today
          </span>
        </div>

        <div className="bg-white border border-line p-5">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs uppercase tracking-wider text-ink-2">7-Day Revenue</span>
            {weekDelta && (
              <span
                className={`text-[11px] font-semibold px-1.5 py-0.5 ${
                  weekDelta.startsWith('-')
                    ? 'bg-red-50 text-error'
                    : 'bg-emerald-50 text-ok'
                }`}
              >
                {weekDelta}
              </span>
            )}
          </div>
          <span className="text-xl sm:text-2xl font-bold text-ink block">
            {formatMoney(data.revenue7d)}
          </span>
          <span className="text-xs text-ink-2 mt-1 block">
            {data.orders7d} order{data.orders7d === 1 ? '' : 's'} · 30d: {formatMoney(data.revenue30d)}
          </span>
        </div>

        <Link
          href="/admin/orders"
          className="bg-white border border-line hover:border-ink p-5 transition-colors block"
        >
          <span className="text-xs uppercase tracking-wider text-ink-2 block mb-1">
            Needs Fulfilment
          </span>
          <span className="text-xl sm:text-2xl font-bold text-ink block">
            {data.counts.unfulfilledOrders}
          </span>
          <span className="text-xs text-ink-2 mt-1 block">
            {data.totalOrders} total lifetime orders →
          </span>
        </Link>

        <div className="bg-white border border-line p-5">
          <span className="text-xs uppercase tracking-wider text-ink-2 block mb-1">
            Lifetime Revenue
          </span>
          <span className="text-xl sm:text-2xl font-bold text-ink block">
            {formatMoney(data.totalRevenue)}
          </span>
          <span className="text-xs text-ink-2 mt-1 block">
            {data.activeProducts} active pieces · {data.counts.unreadInquiries} unread inbox
          </span>
        </div>
      </div>

      {/* 14-Day Revenue Sparkline Chart (Pure SVG — Zero Dependency) */}
      <section aria-label="14-day revenue trend" className="bg-white border border-line p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">
              14-Day Revenue Trend
            </h2>
            <p className="text-xs text-ink-2 mt-0.5">
              Non-cancelled order totals over the last 14 days
            </p>
          </div>
          <span className="text-xs text-ink-2 font-mono">
            Peak: {formatMoney(Math.max(0, ...data.series14d.map((d) => d.revenue)))}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <div className="min-w-[460px]">
            <svg
              viewBox="0 0 700 160"
              role="img"
              aria-label="Bar chart of daily revenue over the past 14 days"
              className="w-full h-40"
            >
              <line x1="0" y1="130" x2="700" y2="130" stroke="#E2E2DF" strokeWidth="1" />
              <line x1="0" y1="70" x2="700" y2="70" stroke="#EEEEEC" strokeWidth="1" strokeDasharray="4 4" />
              {data.series14d.map((point, idx) => {
                const slotWidth = 700 / data.series14d.length;
                const barWidth = Math.max(18, slotWidth - 16);
                const x = idx * slotWidth + (slotWidth - barWidth) / 2;
                const height = point.revenue > 0 ? Math.max(6, Math.round((point.revenue / maxDailyRevenue) * 112)) : 2;
                const y = 130 - height;
                return (
                  <g key={point.dateKey}>
                    <title>
                      {point.label}: {formatMoney(point.revenue)} ({point.orders} orders)
                    </title>
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={height}
                      fill={point.revenue > 0 ? '#0B0B0B' : '#E2E2DF'}
                      rx="1"
                    />
                    {(idx % 2 === 0 || idx === data.series14d.length - 1) && (
                      <text
                        x={x + barWidth / 2}
                        y="150"
                        textAnchor="middle"
                        fontSize="10"
                        fill="#525252"
                      >
                        {point.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </section>

      {/* Daily Deal Quick Banner */}
      <div className="border border-line bg-white p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
        <div>
          <span className="text-xs uppercase tracking-wider font-semibold text-ink mr-2">
            Daily Deal:
          </span>
          {activeDeal ? (
            <span className="text-ink-2">
              <strong className="text-ink">{activeDeal.product.title}</strong> at{' '}
              {formatMoney(activeDeal.dealBasePrice)} ({activeDeal.discountPct}% off ·{' '}
              {activeDeal.info.claimedQty} claimed)
            </span>
          ) : (
            <span className="text-ink-2">No Daily Deal live right now.</span>
          )}
        </div>
        <Link
          href="/admin/deals"
          className="text-xs font-semibold uppercase tracking-wider text-ink underline hover:text-ink-2 min-h-[44px] inline-flex items-center shrink-0"
        >
          Manage Daily Deals →
        </Link>
      </div>

      {/* Actionable Operational Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Unfulfilled Queue */}
        <section className="bg-white border border-line flex flex-col">
          <div className="p-4 sm:p-5 border-b border-line flex items-center justify-between bg-ground">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Unfulfilled &amp; Processing ({data.counts.unfulfilledOrders})
            </h2>
            <Link
              href="/admin/orders"
              className="text-xs uppercase tracking-wider text-ink underline"
            >
              All Orders →
            </Link>
          </div>
          {data.unfulfilledList.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-2">
              All orders are fulfilled. Great work!
            </div>
          ) : (
            <div className="divide-y divide-line">
              {data.unfulfilledList.map((o) => (
                <Link
                  key={o._id || o.orderNo}
                  href={`/admin/orders/${encodeURIComponent(o.orderNo)}`}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-neutral-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{o.orderNo}</p>
                    <p className="text-xs text-ink-2 truncate">
                      {o.address?.name || o.contact?.phone || 'Customer'} · {o.address?.city}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-ink">{formatMoney(o.total)}</p>
                    <span className="inline-block text-[11px] uppercase font-semibold px-2 py-0.5 bg-amber-50 text-gold">
                      {o.fulfil}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Low Stock Alert List */}
        <section className="bg-white border border-line flex flex-col">
          <div className="p-4 sm:p-5 border-b border-line flex items-center justify-between bg-ground">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
              Low-Stock Alerts ({data.counts.lowStockCount})
            </h2>
            <Link
              href="/admin/inventory"
              className="text-xs uppercase tracking-wider text-ink underline"
            >
              Restock →
            </Link>
          </div>
          {data.lowStockItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-2">
              All active variants have healthy stock (&gt; 3 units).
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Low-stock variants"
              className="divide-y divide-line max-h-80 overflow-y-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              {data.lowStockItems.map((item) => (
                <div
                  key={`${item.productId}-${item.sku}`}
                  className="p-3.5 sm:px-4 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">{item.productTitle}</p>
                    <p className="text-xs text-ink-2 capitalize">
                      {item.stone} · Size {item.size === 'adj' ? 'Adjustable' : item.size === 'one' ? 'Single' : item.size} ·{' '}
                      <span className="font-mono">{item.sku}</span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold px-2.5 py-1 ${
                      item.stock === 0
                        ? 'bg-red-50 text-error'
                        : 'bg-amber-50 text-gold'
                    }`}
                  >
                    {item.stock === 0 ? 'Out of stock' : `${item.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders Table */}
      <div className="border border-line bg-white">
        <div className="p-4 sm:p-5 border-b border-line flex justify-between items-center bg-ground">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink">
            Recent Orders
          </h2>
          <span className="text-xs text-ink-2">
            Showing latest {data.recentOrders.length} orders
          </span>
        </div>

        {data.recentOrders.length === 0 ? (
          <div className="py-12 text-center text-sm text-ink-2">
            No customer orders placed yet.
          </div>
        ) : (
          <div>
            <div className="md:hidden divide-y divide-line">
              {data.recentOrders.map((o) => (
                <Link
                  key={o._id || o.orderNo}
                  href={`/admin/orders/${encodeURIComponent(o.orderNo)}`}
                  className="block p-4 hover:bg-neutral-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink text-sm">{o.orderNo}</span>
                    <span className="font-semibold text-ink text-sm">{formatMoney(o.total)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-ink-2 mt-1">
                    <span>{o.address?.name || o.contact?.phone || 'Customer'}</span>
                    <span className="px-2 py-0.5 bg-neutral-200 text-ink rounded text-xs uppercase font-semibold">
                      {o.fulfil}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-neutral-100 text-ink-2 text-xs uppercase tracking-wider border-b border-line">
                  <tr>
                    <th className="p-3.5 font-semibold">Order</th>
                    <th className="p-3.5 font-semibold">Customer</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold">Payment</th>
                    <th className="p-3.5 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.recentOrders.map((o) => (
                    <tr key={o._id || o.orderNo} className="hover:bg-neutral-50">
                      <td className="p-3.5 font-semibold text-ink">
                        <Link
                          href={`/admin/orders/${encodeURIComponent(o.orderNo)}`}
                          className="underline hover:text-ink-2"
                        >
                          {o.orderNo}
                        </Link>
                      </td>
                      <td className="p-3.5">
                        <div className="font-medium text-ink">{o.address?.name}</div>
                        <div className="text-xs text-ink-2">{o.contact?.phone}</div>
                      </td>
                      <td className="p-3.5">
                        <span className="inline-block px-2 py-0.5 bg-neutral-200 text-ink rounded text-xs uppercase font-semibold">
                          {o.fulfil}
                        </span>
                      </td>
                      <td className="p-3.5 capitalize text-ink-2 text-xs">{o.payMethod}</td>
                      <td className="p-3.5 text-right font-semibold text-ink">
                        {formatMoney(o.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
