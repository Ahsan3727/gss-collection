import { loadSettings } from '@/lib/settings';
import { requireAdminPage } from '@/lib/admin-auth';
import { getEmailConfigStatus } from '@/lib/email';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminCredentialsCard from '@/components/admin/AdminCredentialsCard';
import EmailNotificationsCard from '@/components/admin/EmailNotificationsCard';
import SettingsClient from '@/components/admin/SettingsClient';
import type { StoreSettingsData } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const admin = await requireAdminPage();
  const settings: StoreSettingsData = await loadSettings();
  const emailStatus = getEmailConfigStatus(settings);

  return (
    <div className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10">
      <AdminPageHeader
        eyebrow="Store Configuration"
        title="Store & Payment Settings"
        subtitle="Changes go live on the storefront immediately."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        <div className="xl:col-span-8 min-w-0">
          <SettingsClient initialSettings={JSON.parse(JSON.stringify(settings)) as StoreSettingsData} />
        </div>
        <div className="xl:col-span-4 xl:sticky xl:top-20 min-w-0 space-y-6">
          <EmailNotificationsCard status={emailStatus} fallbackEmail={admin.email} />
          <AdminCredentialsCard currentEmail={admin.email} />
        </div>
      </div>
    </div>
  );
}
