'use client';

import { usePathname } from 'next/navigation';
import AnnouncementBar, { type AnnouncementMessage } from '@/components/store/AnnouncementBar';
import Header, { type NavCategoryItem } from '@/components/store/Header';

export function StoreHeaderShell({
  announcement,
  announcementHref,
  announcements,
  categories,
  hasActiveDeal,
  whatsappHref,
}: {
  announcement?: string;
  announcementHref?: string;
  announcements?: AnnouncementMessage[];
  categories?: NavCategoryItem[];
  hasActiveDeal?: boolean;
  whatsappHref?: string;
}) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return null;
  return (
    <>
      <AnnouncementBar
        text={announcement}
        href={announcementHref}
        messages={announcements}
      />
      <Header
        categories={categories}
        hasActiveDeal={hasActiveDeal}
        whatsappHref={whatsappHref}
      />
    </>
  );
}

export function StoreFooterShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return null;
  return <>{children}</>;
}
