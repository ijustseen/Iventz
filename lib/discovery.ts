import { active, type Choice, type Listing } from './model'

// Keep the public URL independent of the current account, filters and calendar.
export function slug(value: string) {
  return Array.from(
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replaceAll('ß', 'ss')
      .replace(/[^\p{L}\p{N}]+/gu, '-'),
  )
    .slice(0, 80)
    .join('')
    .replace(/^-+|-+$/g, '')
}

export function eventPath({ event, slot }: Choice) {
  return '/events/' + encodeURIComponent(slug(event.title) || 'event') + '-' + slot.id
}

export function eventBySlug(events: Listing[], segment: string): Choice | undefined {
  const id = segment.slice(-36)
  if (!segment.endsWith('-' + id)) return
  for (const event of events) {
    const slot = event.slots.find((s) => s.id === id)
    if (slot) return { event, slot }
  }
}

export function citySlug(city: string) {
  const name = slug(city)
  return /^(online|virtual|remote|hybrid|webinar|tba|tbd|unknown|to-be-announced)$/.test(name)
    ? ''
    : name
}

export const cityPath = (name: string) => '/events/in/' + encodeURIComponent(citySlug(name))

export function eventCities(events: Listing[], now: number) {
  const cities = new Map<string, string>()
  for (const event of events) {
    const key = citySlug(event.city)
    if (key && !cities.has(key) && event.slots.some((slot) => active(slot, now)))
      cities.set(key, event.city.trim())
  }
  return [...cities.values()].sort((a, b) => a.localeCompare(b, 'en'))
}

export const cityTitle = (city: string) => `Upcoming events in ${city} · Iventz`

const remote = /^(online|virtual|remote|webinar|livestream|live stream)$/i
const unknown = /^(tba|tbd|unknown|to be announced)$/i
const austria =
  /^(linz|wels|steyr|leonding|traun|hagenberg|vienna|wien|graz|salzburg|innsbruck|klagenfurt|villach|dornbirn|bregenz|st\.? p[oö]lten|krems|eisenstadt)$/i

export const eventImagePath = (choice: Choice) => eventPath(choice) + '/opengraph-image'

// Follows Google's Event rich result guidelines. Unknown facts are omitted, never guessed.
export function eventSchemaData({ event, slot }: Choice, origin: string, now?: number) {
  const venue = event.venue.trim()
  const city = event.city.trim()
  const online = remote.test(city) || remote.test(venue)
  if (
    event.origin !== 'community' ||
    unknown.test(venue) ||
    (online ? !event.source : !venue || !citySlug(city))
  )
    return null
  const url = origin + eventPath({ event, slot })
  const sale = now === undefined || (active(slot, now) && (!slot.due || Date.parse(slot.due) > now))
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    '@id': url + '#event',
    url,
    name: event.title,
    description: event.summary || undefined,
    image: [origin + eventImagePath({ event, slot })],
    startDate: slot.start,
    endDate: slot.end || undefined,
    eventStatus:
      'https://schema.org/' + (slot.status === 'cancelled' ? 'EventCancelled' : 'EventScheduled'),
    eventAttendanceMode:
      'https://schema.org/' + (online ? 'OnlineEventAttendanceMode' : 'OfflineEventAttendanceMode'),
    location: online
      ? { '@type': 'VirtualLocation', url: event.source }
      : {
          '@type': 'Place',
          name: venue,
          address: {
            '@type': 'PostalAddress',
            addressLocality: city,
            addressCountry: austria.test(city) ? 'AT' : undefined,
          },
        },
    organizer: event.organizer ? { '@type': 'Organization', name: event.organizer } : undefined,
    isAccessibleForFree: event.price === null ? undefined : event.price === 0,
    offers:
      event.price === null
        ? undefined
        : {
            '@type': 'Offer',
            url: event.source ?? url,
            price: event.price,
            priceCurrency: 'EUR',
            availability: sale ? 'https://schema.org/InStock' : undefined,
          },
  }
}

// The data includes arbitrary text copied from public event announcements.
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')
