import { catalog } from '@/lib/catalog'
import Iventz from '@/components/iventz'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { latestEnabled } from '@/lib/preferences'
import { cache } from 'react'
import type { Metadata } from 'next'
import { postPreview } from '@/lib/share'

export const dynamic = 'force-dynamic'
const load = cache(async () => {
  const now = Date.now()
  return { now, ...(await catalog(now)) }
})

export async function generateMetadata({ searchParams }: PageProps<'/'>): Promise<Metadata> {
  const { event: id, session } = await searchParams
  if (typeof id !== 'string') return {}
  const data = await load().catch(() => null)
  const event = data?.events.find((item) => item.id === id)
  if (!event) return {}
  const slot = event.slots.find((item) => item.id === session) ?? event.slots[0]
  const preview = postPreview({ event, slot })
  return {
    ...preview,
    openGraph: { ...preview, siteName: 'Iventz', type: 'website' },
    twitter: { ...preview, card: 'summary' },
  }
}
export default async function Home() {
  const data = await load().catch(() => null)
  if (!data)
    return (
      <main id="main-content" className="empty">
        <h1>Iventz</h1>
        <p>The event catalog is unavailable. Check the data source and try again.</p>
        <Link href="/">Try again</Link>
      </main>
    )
  const jar = await cookies()
  return <Iventz {...data} initialLatest={latestEnabled((name) => jar.get(name)?.value)} />
}
