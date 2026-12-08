import type { Metadata } from 'next';
import AdminShell from '@/components/admin/AdminNav';
import { getAdminSession } from '@/lib/admin-auth';
import { EMPTY_ADMIN_COUNTS, getAdminNavCounts } from '@/lib/admin-dashboard';

export const metadata: Metadata = {
  title: 'Admin Portal',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminSession();
  const counts = admin ? await getAdminNavCounts() : EMPTY_ADMIN_COUNTS;

  return (
    <AdminShell counts={counts} adminEmail={admin?.email}>
      {children}
    </AdminShell>
  );
}
