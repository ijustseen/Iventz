import { cookies } from 'next/headers'
import type { loadCatalog } from '@/lib/catalog'
import { latestEnabled } from '@/lib/preferences'
import { indexable, origin } from '@/lib/seo'
import Iventz, { SinglePost } from './iventz'

// The feed preference must follow navigation from a direct city or event link, too.
export default async function CatalogView({
  data,
  single,
}: {
  data: Awaited<ReturnType<typeof loadCatalog>>
  single?: boolean
}) {
  const jar = await cookies()
  const View = single ? SinglePost : Iventz
  return (
    <View
      {...data}
      siteOrigin={indexable ? origin : undefined}
      initialLatest={latestEnabled((name) => jar.get(name)?.value)}
    />
  )
}
