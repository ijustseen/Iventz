import type { CheerioAPI } from 'cheerio'
import { decodeHTML } from 'entities'
import { publicLink } from '../model'
import { splitPlace } from './ical'

type RecordData = Record<string, unknown>
type Adapted = {
  events: RecordData[]
  // The page is a calendar. Its events have pages of their own.
  list?: boolean
  restricted?: boolean
  cityOnly?: boolean
}
type Adapter = {
  hosts: RegExp
  adapt: ($: CheerioAPI, events: RecordData[], url: string) => Adapted
  // An iCalendar copy of the same event.
  calendar?: ($: CheerioAPI, url: string) => string | null
}

const record = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {}
const list = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : [])
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function embedded($: CheerioAPI) {
  try {
    const props = record(record(JSON.parse($('script#__NEXT_DATA__').first().text())).props)
    return record(record(record(props.pageProps).initialData).data)
  } catch {
    return {}
  }
}

const luma: Adapter = {
  hosts: /^luma\.com$/,
  adapt($, found, url) {
    const data = embedded($)
    const state = record(data.event)
    if (state.visibility && state.visibility !== 'public') return { events: [], restricted: true }
    if (!text(state.name)) {
      const own = found.filter((e) => !e.url || publicLink(text(e.url)) === url)
      if (found.length && !own.length) return { events: found, list: true }
    }
    const address = record(state.geo_address_info)
    const host = record(data.calendar)
    if (found.length > 1) return { events: found, list: true }
    if (!found.length && !text(state.name)) return { events: [] }
    const event = found[0] ?? {}
    const offers = list(event.offers).map((offer) => ({
      ...record(offer),
      priceCurrency: text(record(offer).priceCurrency).toUpperCase(),
    }))
    const place = record(list(event.location).find((l) => record(l).address))
    const area = record(place.address)
    const online =
      state.location_type === 'online' ||
      /(?:^|\/)OnlineEventAttendanceMode$/.test(text(event.eventAttendanceMode))
    const hidden = address.mode === 'obfuscated' || state.geo_address_visibility === 'guests-only'
    // Only use a public locality for an obscured location, never the street or coordinates.
    const city = online
      ? 'Online'
      : text(area.addressLocality) || (hidden ? '' : text(address.city))
    const venue = online
      ? 'Online'
      : text(place.name) || text(area.streetAddress) || text(address.address)
    const cityOnly =
      !online &&
      (hidden ||
        (!!city && (!venue || venue.split(',')[0].trim().toLowerCase() === city.toLowerCase())))
    const hosts = list(event.organizer)
    const teams = hosts.filter((h) => record(h)['@type'] === 'Organization')
    return {
      cityOnly,
      events: [
        {
          ...event,
          name: text(event.name) || state.name,
          startDate: text(event.startDate) || state.start_at,
          endDate: text(event.endDate) || state.end_at,
          offers,
          organizer: teams.length
            ? teams
            : hosts.length
              ? hosts
              : host.is_personal
                ? ''
                : host.name,
          location: { name: cityOnly ? '' : venue, address: { addressLocality: city } },
          // Free tickets have a zero price in the currency of the calendar.
          isAccessibleForFree: offers.length
            ? offers.every((offer) => Number(record(offer).price ?? NaN) === 0)
            : (event.isAccessibleForFree ?? record(data.ticket_info).is_free),
        },
      ],
    }
  },
}

// JKU editors sometimes put entry details in the contact field, which the page
// publishes as the organizer.
const entryNote =
  /\b(?:eintritt|einlass|geöffnet|platzanzahl)\b|\bbegrenzte (?:plätze|teilnehm)|\banmeldung (?:ist )?(?:erforderlich|notwendig|nicht)\b|\b(?:free (?:admission|entry)|(?:admission|entry) (?:is )?free|doors open|limited (?:seats|places|capacity)|registration (?:is )?(?:required|not))\b/i
const host = (value: string) =>
  value
    .split(/\s+\/\s+/)
    .filter((part) => !entryNote.test(part))
    .join(' / ')

const jku: Adapter = {
  hosts: /^(?:www\.)?jku\.at$/,
  adapt($, found) {
    // The detail template escapes text before it writes JSON.
    const plain = (value: unknown) => decodeHTML(decodeHTML(text(value)))
    if (found.length)
      return {
        events: found.map((event) => {
          const place = record(list(event.location)[0])
          const address = record(place.address)
          const line = plain(address.addressLocality)
          const { venue, city } = splitPlace(line)
          const name = plain(place.name)
          const full = [name, venue].filter(Boolean).join(', ')
          return {
            ...event,
            name: plain(event.name),
            description: plain(event.description),
            organizer: host(plain(record(event.organizer).name)),
            isAccessibleForFree:
              /\b(?:teilnahme|eintritt) (?:ist )?(?:kostenlos|kostenfrei|frei)\b|\b(?:participation|admission) is free\b/i.test(
                plain(event.description),
              ),
            location: {
              name: full,
              address: {
                addressLocality:
                  city || (/\bJKU\b|LIT Open Innovation Center|\bLinz\b/i.test(full) ? 'Linz' : ''),
              },
            },
          }
        }),
      }
    const events = $('.news_list_item[itemtype$="schema.org/Event"]')
      .slice(0, 100)
      .toArray()
      .map((item) => ({
        '@type': 'Event',
        name: $(item).find('.title [itemprop=name]').first().text().trim(),
        url: $(item).find('.title [itemprop=url]').first().attr('content'),
        startDate: $(item).find('[itemprop=startDate]').first().attr('content'),
      }))
    return { events, list: !!events.length }
  },
  calendar($, url) {
    const page = new URL(url)
    page.search = page.hash = ''
    const expected = page.href.replace(/\/?$/, '/calendar.ics')
    const found = $('a[href$="/calendar.ics"]')
      .toArray()
      .some((a) => URL.parse($(a).attr('href')!, url)?.href === expected)
    return found ? publicLink(expected) : null
  },
}

export function sourceAdapter(url?: string) {
  const host = url ? new URL(url).hostname : ''
  return [luma, jku].find((adapter) => adapter.hosts.test(host))
}
