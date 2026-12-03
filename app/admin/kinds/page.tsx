import Link from 'next/link';
import { requireAdminPage } from '@/lib/admin-auth';
import { getKindsWithCounts } from '@/lib/kinds';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import KindsClient from '@/components/admin/KindsClient';

export const dynamic = 'force-dynamic';

export default async function AdminKindsPage() {
  await requireAdminPage();
  const kinds = await getKindsWithCounts();

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10">
      <AdminPageHeader
        eyebrow="Catalogue Structure"
        title={`Product Kinds (${kinds.length})`}
        subtitle="Define article types, sizing rules (ring chart, fixed single size, or custom size list), and storefront labels."
        action={
          <Link
            href="/admin/products/new"
            className="bg-ink text-white px-5 min-h-[44px] inline-flex items-center justify-center text-xs uppercase tracking-wider font-semibold hover:bg-neutral-800 transition"
          >
            New article / product
          </Link>
        }
      />

      <KindsClient initialKinds={kinds} />
    </div>
  );
}
