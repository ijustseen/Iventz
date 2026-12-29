import { cityPath, citySlug, eventCities, eventPath, slug } from './discovery'
import { active, eventLocation, locationKey, type Listing } from './model'
import { dictionaries, type Locale } from './i18n'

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
      (!city || locationKey(eventLocation(event)) === locationKey(city)) &&
      event.slots.some((slot) => active(slot, now)),
  )
}

// Topics first, then each topic's cities. Listings below the minimum are left out.
export function topicListings(events: Listing[], now: number): Scope[] {
  // Count posts once instead of rescanning every event for every topic × city.
  const topics = new Map<string, { topic: string; count: number; cities: Map<string, number> }>()
  for (const event of events) {
    const key = topicSlug(event.topic)
    if (!key || !event.slots.some((slot) => active(slot, now))) continue
    const row = topics.get(key) ?? {
      topic: event.topic.trim(),
      count: 0,
      cities: new Map<string, number>(),
    }
    row.count++
    const city = locationKey(eventLocation(event))
    row.cities.set(city, (row.cities.get(city) ?? 0) + 1)
    topics.set(key, row)
  }
  const cities = eventCities(events, now)
  return [...topics.values()]
    .filter((row) => row.count >= minListing)
    .sort((a, b) => a.topic.localeCompare(b.topic, 'en'))
    .flatMap(({ topic, cities: counts }) => [
      { topic },
      ...cities
        .filter((city) => (counts.get(locationKey(city)) ?? 0) >= minListing)
        .map((city) => ({ topic, city })),
    ])
}

export function listings(events: Listing[], now: number): Scope[] {
  return [...eventCities(events, now).map((city) => ({ city })), ...topicListings(events, now)]
}

export function listingAt(events: Listing[], now: number, path: string) {
  if (!path.startsWith('/events/in/') && !path.startsWith('/events/topic/')) return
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

// On a directly loaded post we don't have the whole catalog. Only rebuild a
// return route from fields of this post, never from an arbitrary query string.
export function postListing(event: Listing, key: string | null): Scope | undefined {
  if (!key) return
  const candidates: Scope[] = []
  const { topic } = event
  const city = eventLocation(event)
  if (citySlug(city)) candidates.push({ city })
  if (topicSlug(topic)) {
    candidates.push({ topic })
    if (citySlug(city)) candidates.push({ topic, city })
  }
  return candidates.find((scope) => listingKey(scope) === key)
}

export function listingHeading({ topic, city }: Scope, locale: Locale = 'en') {
  return dictionaries[locale].listing.heading(topic, city)
}

export const listingTitle = (scope: Scope, locale: Locale = 'en') =>
  dictionaries[locale].listing.title(listingHeading(scope, locale))

export function listingDescription(
  events: Listing[],
  scope: Scope,
  now: number,
  locale: Locale = 'en',
) {
  const names = listingEvents(events, scope, now).map((event) => event.title)
  return dictionaries[locale].listing
    .description(listingHeading(scope, locale), names.slice(0, 3))
    .slice(0, 175)
}

export function listingIntro(events: Listing[], scope: Scope, now: number, locale: Locale = 'en') {
  return dictionaries[locale].listing.intro(
    listingEvents(events, scope, now).length,
    scope.topic,
    scope.city,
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
