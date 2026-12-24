import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import CatalogView from '@/components/discovery'
import { loadCatalog, singleEvent } from '@/lib/catalog'
import { connected } from '@/lib/database'
import { eventBySlug, eventPath } from '@/lib/discovery'
import { eventMetadata } from '@/lib/seo'
import { requestLocale } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

const load = cache(async (slug: string) => {
  const now = Date.now()
  const event = connected ? await singleEvent({ slug }, now) : undefined
  const data = connected ? { now, events: event ? [event] : [], activity: {} } : await loadCatalog()
  const choice = eventBySlug(data.events, slug)
  if (!choice) notFound()
  const canonical = eventPath(choice)
  if (decodeURIComponent(canonical) !== '/events/' + slug) permanentRedirect(canonical)
  return { data, choice }
})

type Props = PageProps<'/events/[slug]'>
export async function generateMetadata({ params }: Props) {
  const { choice, data } = await load((await params).slug)
  return eventMetadata(choice, data.now, await requestLocale())
}
export default async function EventPage({ params }: Props) {
  const { data } = await load((await params).slug)
  return <CatalogView data={data} single />
}
