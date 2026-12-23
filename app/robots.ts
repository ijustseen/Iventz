import type { MetadataRoute } from 'next'
import { indexable, origin } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: indexable ? origin + '/sitemap.xml' : undefined,
  }
}
