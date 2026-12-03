'use client';

import { usePathname } from 'next/navigation';
import AnnouncementBar from '@/components/store/AnnouncementBar';
import Header, { type NavCategoryItem } from '@/components/store/Header';

export function StoreHeaderShell({
  announcement,
  announcementHref,
  categories,
}: {
  announcement?: string;
  announcementHref?: string;
  categories?: NavCategoryItem[];
}) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return null;
  return (
    <>
      <AnnouncementBar text={announcement} href={announcementHref} />
      <Header categories={categories} />
    </>
  );
}

export function StoreFooterShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return null;
  return <>{children}</>;
}
