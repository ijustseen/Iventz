import { notFound } from 'next/navigation'
import { loadCatalog } from '@/lib/catalog'
import { cardImage, eventCard } from '@/lib/og'

export { contentType, size } from '@/lib/og'
export const dynamic = 'force-dynamic'
export const alt = 'Event date, venue and organiser on Iventz'

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const card = eventCard((await loadCatalog()).events, (await params).slug)
  return card ? cardImage(card) : notFound()
}
