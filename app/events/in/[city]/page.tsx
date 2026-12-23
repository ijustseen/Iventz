import { cache } from 'react'
import { notFound } from 'next/navigation'
import CatalogView from '@/components/discovery'
import { loadCatalog } from '@/lib/catalog'
import { citySlug, eventCities } from '@/lib/discovery'
import { cityMetadata } from '@/lib/seo'
import { requestLocale } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

const load = cache(async (slug: string) => {
  const data = await loadCatalog()
  const city = eventCities(data.events, data.now).find((name) => citySlug(name) === slug)
  if (!city) notFound()
  return { city, data }
})
type Props = PageProps<'/events/in/[city]'>
export async function generateMetadata({ params }: Props) {
  const { city, data } = await load((await params).city)
  return cityMetadata(city, data.events, data.now, await requestLocale())
}
export default async function CityPage({ params }: Props) {
  const { data } = await load((await params).city)
  return <CatalogView data={data} />
}
