import type { Metadata, MetadataRoute } from 'next'
import { connected } from './database'
import { cityPath, cityTitle, eventCities, eventPath } from './discovery'
import { active, type Choice, type Listing } from './model'
import { eventTitle, postPreview } from './share'
import { policyLinks, siteTitle } from './site'

// Never build canonical links from a request's Host or a Vercel branch URL.
export const origin = new URL(process.env.IVENTZ_SITE_URL || 'https://iventz.vercel.app').origin
export const indexable =
  connected && (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production')
export const noIndex = { index: false, follow: true }
export const description =
  'Find upcoming meetups, workshops and conferences in Linz, Salzburg and across Austria. Check dates, venues and registration deadlines on Iventz.'

function metadata(path: string, title: string, description: string, publish = true): Metadata {
  const url = origin + path
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: publish && indexable ? { index: true, follow: true } : noIndex,
    openGraph: { title, description, url, siteName: 'Iventz', type: 'website' },
    twitter: { title, description, card: 'summary' },
  }
}

export function homeMetadata(view?: string): Metadata {
  if (view === 'search')
    return metadata('/?view=search', 'Search events in Austria · Iventz', description, false)
  if (view && view !== 'feed') return { robots: noIndex }
  return metadata('/', siteTitle, description)
}

export function cityMetadata(city: string, events: Listing[], now: number) {
  const names = events
    .filter(
      (event) => cityPath(event.city) === cityPath(city) && event.slots.some((s) => active(s, now)),
    )
    .map((event) => event.title)
  return metadata(
    cityPath(city),
    cityTitle(city),
    (
      'Find events in ' +
      city +
      ', including ' +
      names.slice(0, 3).join(' and ') +
      '. See dates, venues and registration deadlines.'
    ).slice(0, 175),
  )
}

export function eventMetadata(choice: Choice, now: number) {
  const { event, slot } = choice
  const preview = postPreview(choice)
  const title = eventTitle(choice)
  const summary = [preview.description, event.summary]
    .filter(Boolean)
    .join('. ')
    .replace(/\s+/g, ' ')
  return metadata(
    eventPath(choice),
    title,
    summary.length > 165 ? summary.slice(0, 162).trimEnd() + '…' : summary,
    event.origin === 'community' && active(slot, now),
  )
}

export function sitemapEntries(events: Listing[], now: number): MetadataRoute.Sitemap {
  const posts = events.filter((event) => event.origin === 'community')
  const paths = [
    '/',
    ...eventCities(posts, now).map(cityPath),
    ...posts.flatMap((event) =>
      event.slots.filter((slot) => active(slot, now)).map((slot) => eventPath({ event, slot })),
    ),
    ...policyLinks.filter(([id]) => id !== 'contact').map(([id]) => '/' + id),
  ]
  return paths.map((path) => ({ url: origin + path }))
}
