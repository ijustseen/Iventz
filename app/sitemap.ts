import type { MetadataRoute } from 'next'
import { loadCatalog } from '@/lib/catalog'
import { indexable, sitemapEntries } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!indexable) return []
  const { events, now } = await loadCatalog()
  return sitemapEntries(events, now)
}
