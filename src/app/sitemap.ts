import type { MetadataRoute } from 'next';
import { sitemapEntries } from '@/lib/server/seo';

// Built per request from the database, so new items appear without a redeploy
export const dynamic = 'force-dynamic';

export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemapEntries();
}
