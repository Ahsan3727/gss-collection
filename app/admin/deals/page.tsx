import Link from 'next/link';
import { connectDB } from '@/lib/db';
import { requireAdminPage } from '@/lib/admin-auth';
import {
  minSnapshotVariantPrice,
  snapshotTotalStock,
  type DealProductSnapshot,
  type DealRecord,
} from '@/lib/deals-shared';
import { DailyDeal } from '@/lib/models/DailyDeal';
import { Product } from '@/lib/models/Product';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import DealsClient from '@/components/admin/DealsClient';

export const dynamic = 'force-dynamic';

export default async function AdminDealsPage() {
  await requireAdminPage();
  await connectDB();

  const [rawDeals, rawProducts] = await Promise.all([
    DailyDeal.find().sort({ sortOrder: 1, startsAt: -1, createdAt: -1 }).lean(),
    Product.find({ status: 'active' })
      .sort({ createdAt: -1 })
      .select('id handle title setting cat kind base compareAt stones sizes photos status variants inventory')
      .lean(),
  ]);

  const deals = JSON.parse(JSON.stringify(rawDeals || [])) as DealRecord[];
  const products = (JSON.parse(JSON.stringify(rawProducts || [])) as DealProductSnapshot[]).map(
    (p) => ({
      ...p,
      totalStock: snapshotTotalStock(p),
      minPrice: minSnapshotVariantPrice(p),
    })
  );

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10">
      <AdminPageHeader
        eyebrow="Promotions & Flash Pricing"
        title={`Daily Deals (${deals.length})`}
        subtitle="Schedule single-piece flash offers in Pakistan Standard Time (PKT) or build an auto-rotating daily queue."
        action={
          <Link
            href="/deals"
            target="_blank"
            className="border border-ink text-ink px-5 min-h-[44px] inline-flex items-center justify-center text-xs uppercase tracking-wider font-semibold hover:bg-ink hover:text-white transition"
          >
            View /deals ↗
          </Link>
        }
      />

      <DealsClient initialDeals={deals} products={products} />
    </div>
  );
}
