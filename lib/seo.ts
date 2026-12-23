import type { Metadata, MetadataRoute } from 'next'
import { connected } from './database'
import { cityPath, eventCities, eventPath } from './discovery'
import {
  listingDescription,
  listingPath,
  listingTitle,
  topicListings,
  type Scope,
} from './listings'
import { active, type Choice, type Listing } from './model'
import { eventTitle, postPreview } from './share'
import { policyLinks } from './site'
import { dictionaries, type Locale } from './i18n'

// Never build canonical links from a request's Host or a Vercel branch URL.
export const origin = new URL(process.env.IVENTZ_SITE_URL || 'https://iventz.vercel.app').origin
export const indexable =
  connected && (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production')
export const noIndex = { index: false, follow: true }
export const description = dictionaries.en.meta.description

function metadata(path: string, title: string, description: string, publish = true): Metadata {
  const url = origin + path
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: publish && indexable ? { index: true, follow: true } : noIndex,
    openGraph: { title, description, url, siteName: 'Iventz', type: 'website' },
    twitter: { title, description, card: 'summary_large_image' },
  }
}

// Canonical links are the same in every language. Only the texts follow the visitor.
export function homeMetadata(view?: string, locale: Locale = 'en'): Metadata {
  const { meta } = dictionaries[locale]
  if (view === 'search') return metadata('/?view=search', meta.searchTitle, meta.description, false)
  if (view && view !== 'feed') return { robots: noIndex }
  return metadata('/', meta.siteTitle, meta.description)
}

export function listingMetadata(
  scope: Scope,
  events: Listing[],
  now: number,
  locale: Locale = 'en',
) {
  return metadata(
    listingPath(scope),
    listingTitle(scope, locale),
    listingDescription(events, scope, now, locale),
  )
}

export const cityMetadata = (city: string, events: Listing[], now: number, locale: Locale = 'en') =>
  listingMetadata({ city }, events, now, locale)

export function eventMetadata(choice: Choice, now: number, locale: Locale = 'en') {
  const { event, slot } = choice
  const preview = postPreview(choice, locale)
  const title = eventTitle(choice, locale)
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
    ...topicListings(posts, now).map(listingPath),
    ...posts.flatMap((event) =>
      event.slots.filter((slot) => active(slot, now)).map((slot) => eventPath({ event, slot })),
    ),
    ...policyLinks.filter(([id]) => id !== 'contact').map(([id]) => '/' + id),
  ]
  return paths.map((path) => ({ url: origin + path }))
}
