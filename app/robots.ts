import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/env';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/admin/*', '/api', '/api/*', '/order/', '/cart', '/checkout', '/wishlist'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
