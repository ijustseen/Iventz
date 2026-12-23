import { active, type Choice, type Listing } from './model'

// Keep the public URL independent of the current account, filters and calendar.
function slug(value: string) {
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

export function eventSchemaData({ event, slot }: Choice, origin: string) {
  if (
    event.origin !== 'community' ||
    !event.venue.trim() ||
    !citySlug(event.city) ||
    /^(online|virtual|webinar|tba|tbd|unknown|to be announced)$/i.test(event.venue.trim())
  )
    return null
  const url = origin + eventPath({ event, slot })
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    '@id': url + '#event',
    url,
    name: event.title,
    description: event.summary || undefined,
    startDate: slot.start,
    endDate: slot.end || undefined,
    eventStatus:
      'https://schema.org/' + (slot.status === 'cancelled' ? 'EventCancelled' : 'EventScheduled'),
    location: {
      '@type': 'Place',
      name: event.venue,
      address: {
        '@type': 'PostalAddress',
        addressLocality: event.city,
        addressCountry: /^(linz|salzburg)$/i.test(event.city.trim()) ? 'AT' : undefined,
      },
    },
    organizer: event.organizer ? { '@type': 'Organization', name: event.organizer } : undefined,
    isAccessibleForFree: event.price === null ? undefined : event.price === 0,
  }
}

// The data includes arbitrary text copied from public event announcements.
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c')
