import { notFound } from 'next/navigation'
import { loadCatalog } from '@/lib/catalog'
import { cardImage, listingCard } from '@/lib/og'

export { contentType, size } from '@/lib/og'
export const dynamic = 'force-dynamic'
export const alt = 'Upcoming events on Iventz'

export default async function Image({
  params,
}: {
  params: Promise<{ topic: string; city: string }>
}) {
  const p = await params
  const { events, now } = await loadCatalog()
  const card = listingCard(
    events,
    now,
    '/events/topic/' + encodeURIComponent(p.topic) + '/in/' + encodeURIComponent(p.city),
  )
  return card ? cardImage(card) : notFound()
}
