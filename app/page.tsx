import { loadCatalog, singleEvent } from '@/lib/catalog'
import CatalogView from '@/components/discovery'
import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { eventPath } from '@/lib/discovery'
import { homeMetadata, noIndex } from '@/lib/seo'
import { requestLocale } from '@/lib/i18n/server'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ searchParams }: PageProps<'/'>): Promise<Metadata> {
  const { view, event, member, section, day, code, city } = await searchParams
  if (
    [event, member, section, day, code, city].some((value) => value !== undefined) ||
    Array.isArray(view)
  )
    return { robots: noIndex }
  return homeMetadata(view, await requestLocale())
}

export default async function Home({ searchParams }: PageProps<'/'>) {
  const params = await searchParams
  // Old emails, reports and shared links still use event and session query parameters.
  if (params.event !== undefined) {
    if (typeof params.event !== 'string') notFound()
    const event = await singleEvent({ event: params.event })
    if (!event) notFound()
    const slot =
      params.session === undefined
        ? event.slots[0]
        : event.slots.find((s) => s.id === params.session)
    if (!slot) notFound()
    redirect(eventPath({ event, slot }))
  }
  return <CatalogView data={await loadCatalog()} />
}
