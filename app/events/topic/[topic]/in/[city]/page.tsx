import { cache } from 'react'
import { notFound } from 'next/navigation'
import CatalogView from '@/components/discovery'
import { loadCatalog } from '@/lib/catalog'
import { listingAt } from '@/lib/listings'
import { listingMetadata } from '@/lib/seo'
import { requestLocale } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

const load = cache(async (topic: string, city: string) => {
  const data = await loadCatalog()
  const path = '/events/topic/' + encodeURIComponent(topic) + '/in/' + encodeURIComponent(city)
  const scope = listingAt(data.events, data.now, path)
  if (!scope) notFound()
  return { scope, data }
})
type Props = PageProps<'/events/topic/[topic]/in/[city]'>
export async function generateMetadata({ params }: Props) {
  const { topic, city } = await params
  const { scope, data } = await load(topic, city)
  return listingMetadata(scope, data.events, data.now, await requestLocale())
}
export default async function TopicCityPage({ params }: Props) {
  const { topic, city } = await params
  const { data } = await load(topic, city)
  return <CatalogView data={data} />
}
