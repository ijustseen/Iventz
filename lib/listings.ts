import { cityPath, citySlug, eventCities, eventPath, slug } from './discovery'
import { active, type Listing } from './model'

// A topic page with a single post would repeat that post, so it is not published.
export const minListing = 2
export type Scope = { topic?: string; city?: string }

export function topicSlug(topic: string) {
  const name = slug(topic)
  return /^(other|all|general|misc|events?|in)$/.test(name) ? '' : name
}

export function listingPath({ topic, city }: Scope) {
  if (!topic) return cityPath(city ?? '')
  const path = '/events/topic/' + encodeURIComponent(topicSlug(topic))
  return city ? path + '/in/' + encodeURIComponent(citySlug(city)) : path
}

export function listingEvents(events: Listing[], { topic, city }: Scope, now: number) {
  return events.filter(
    (event) =>
      (!topic || topicSlug(event.topic) === topicSlug(topic)) &&
      (!city || citySlug(event.city) === citySlug(city)) &&
      event.slots.some((slot) => active(slot, now)),
  )
}

// Topics first, then each topic's cities. Listings below the minimum are left out.
export function topicListings(events: Listing[], now: number): Scope[] {
  const topics = new Map<string, string>()
  for (const event of events) {
    const key = topicSlug(event.topic)
    if (key && !topics.has(key)) topics.set(key, event.topic.trim())
  }
  const cities = eventCities(events, now)
  return [...topics.values()]
    .sort((a, b) => a.localeCompare(b, 'en'))
    .flatMap((topic) => [{ topic }, ...cities.map((city) => ({ topic, city }))])
    .filter((scope) => listingEvents(events, scope, now).length >= minListing)
}

export function listings(events: Listing[], now: number): Scope[] {
  return [...eventCities(events, now).map((city) => ({ city })), ...topicListings(events, now)]
}

export function listingAt(events: Listing[], now: number, path: string) {
  return listings(events, now).find((scope) => listingPath(scope) === path)
}

// Short name of the list a visitor came from, kept in the event link as ?from=.
// It is not percent-encoded: the link encodes it and the query parser decodes it.
export function listingKey({ topic, city }: Scope) {
  const place = citySlug(city ?? '')
  return topic ? 'topic/' + topicSlug(topic) + (place ? '/in/' + place : '') : place
}

export function listingByKey(events: Listing[], now: number, key: string | null) {
  return key ? listings(events, now).find((scope) => listingKey(scope) === key) : undefined
}

const label = (topic: string) => (/^startups$/i.test(topic) ? 'Startup' : topic) + ' events'

export function listingHeading({ topic, city }: Scope) {
  return (topic ? label(topic) : 'Events') + (city ? ' in ' + city : '')
}

export const listingTitle = (scope: Scope) =>
  'Upcoming ' +
  listingHeading(scope).replace(/^Events/, 'events') +
  (scope.city ? '' : scope.topic ? ' in Austria' : '') +
  ' · Iventz'

export function listingDescription(events: Listing[], scope: Scope, now: number) {
  const names = listingEvents(events, scope, now).map((event) => event.title)
  return (
    'Find ' +
    listingHeading(scope).replace(/^Events/, 'events') +
    (scope.city ? '' : ' in Linz and across Austria') +
    ', including ' +
    names.slice(0, 3).join(' and ') +
    '. See dates, venues and registration deadlines.'
  ).slice(0, 175)
}

export function listingIntro(events: Listing[], scope: Scope, now: number) {
  const count = listingEvents(events, scope, now).length
  const what = scope.topic ? label(scope.topic).replace(/s$/, count === 1 ? '' : 's') : ''
  return (
    count +
    ' upcoming ' +
    (what || (count === 1 ? 'event' : 'events')) +
    (scope.city ? ' in ' + scope.city : ' shared by the community') +
    '. Dates, venues and registration deadlines come from the organisers’ announcements.'
  )
}

// Neighbouring listings, so every published listing is reachable through plain links.
export function relatedListings(events: Listing[], scope: Scope, now: number) {
  const all = listings(events, now)
  return all.filter((other) => {
    if (listingPath(other) === listingPath(scope)) return false
    if (scope.topic && scope.city)
      return (
        (!other.topic && citySlug(other.city!) === citySlug(scope.city)) ||
        (!other.city && topicSlug(other.topic!) === topicSlug(scope.topic))
      )
    if (scope.topic)
      return !!other.topic && (!other.city || topicSlug(other.topic) === topicSlug(scope.topic))
    return !!other.topic && !!other.city && citySlug(other.city) === citySlug(scope.city!)
  })
}

export function listingSchemaData(events: Listing[], scope: Scope, now: number, origin: string) {
  const url = origin + listingPath(scope)
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': url,
    url,
    name: listingHeading(scope),
    isPartOf: { '@type': 'WebSite', name: 'Iventz', url: origin + '/' },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: listingEvents(events, scope, now)
        .flatMap((event) => {
          const slot = event.slots.find((s) => active(s, now))
          return slot ? [{ url: origin + eventPath({ event, slot }), name: event.title }] : []
        })
        .map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...item })),
    },
  }
}
