import { cache } from 'react'
import { notFound } from 'next/navigation'
import CatalogView from '@/components/discovery'
import { loadCatalog } from '@/lib/catalog'
import { listingAt } from '@/lib/listings'
import { listingMetadata } from '@/lib/seo'
import { requestLocale } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

const load = cache(async (topic: string) => {
  const data = await loadCatalog()
  const scope = listingAt(data.events, data.now, '/events/topic/' + encodeURIComponent(topic))
  if (!scope) notFound()
  return { scope, data }
})
type Props = PageProps<'/events/topic/[topic]'>
export async function generateMetadata({ params }: Props) {
  const { scope, data } = await load((await params).topic)
  return listingMetadata(scope, data.events, data.now, await requestLocale())
}
export default async function TopicPage({ params }: Props) {
  const { data } = await load((await params).topic)
  return <CatalogView data={data} />
}
