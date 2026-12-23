import { Temporal } from '@js-temporal/polyfill'

type Property = { name: string; params: string; value: string }
type CalendarEvent = Property[]

const kept =
  /^(?:DTSTART|DTEND|DURATION|SUMMARY|LOCATION|DESCRIPTION|ORGANIZER|URL|STATUS|RRULE|RDATE)$/
const maxEvents = 300

export function isCalendar(text: string) {
  return /^\uFEFF?\s*BEGIN:VCALENDAR\b/i.test(text)
}

function readEvents(text: string) {
  const events: CalendarEvent[] = []
  const stack: string[] = []
  const lines = text
    .slice(0, 2 * 1024 * 1024)
    .replace(/\r?\n[ \t]/g, '')
    .split(/\r?\n/)
  for (const line of lines) {
    const match = line.trimEnd().match(/^([A-Z0-9-]+)((?:;[A-Z0-9-]+=(?:"[^"]*"|[^":;]*))*):(.*)$/i)
    if (!match) continue
    const [name, params, value] = [match[1].toUpperCase(), match[2], match[3]]
    if (name === 'BEGIN') {
      stack.push(value.toUpperCase())
      if (value.toUpperCase() === 'VEVENT') {
        if (events.length === maxEvents) break
        events.push([])
      }
    } else if (name === 'END') stack.pop()
    // Alarms are nested in events and have their own descriptions.
    else if (stack.at(-1) === 'VEVENT' && kept.test(name))
      events.at(-1)!.push({ name, params, value })
  }
  return events
}

const unescape = (value: string) =>
  value.replace(/\\([\\;,nN])/g, (_, c: string) => (/n/i.test(c) ? '\n' : c))

// Outlook exports Windows zone names. Only the zones used in Austria are known.
const zones: Record<string, string> = {
  'W. Europe Standard Time': 'Europe/Vienna',
  'Central European Standard Time': 'Europe/Vienna',
  'Central Europe Standard Time': 'Europe/Vienna',
}

function zone(property?: Property) {
  if (/Z$/i.test(property?.value.trim() ?? '')) return 'UTC'
  const id = property?.params.match(/;TZID=(?:"([^"]*)"|([^;]*))/i)
  // A floating time follows the import rule for local times: Vienna.
  if (!id) return 'Europe/Vienna'
  const name = id[1] ?? id[2]
  return zones[name] ?? name
}

function time(property?: Property) {
  const parts = property?.value.trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/i)
  if (!parts) return ''
  const [, year, month, day, hour, minute, second = '00', utc] = parts
  const date = [year, month, day].join('-')
  if (!hour) return date
  const local = `${date}T${hour}:${minute}:${second}`
  if (utc) return local + 'Z'
  if (!/;TZID=/i.test(property!.params)) return local
  try {
    return Temporal.PlainDateTime.from(local)
      .toZonedDateTime(zone(property), { disambiguation: 'reject' })
      .toInstant()
      .toString()
  } catch {
    // Keep the day. An unknown zone or a skipped hour needs a human.
    return date
  }
}

// Days follow the calendar of the event's own zone. Hours are exact.
function endAfter(start: string, id: string, duration: string) {
  try {
    const from = start.endsWith('Z')
      ? Temporal.Instant.from(start).toZonedDateTimeISO(id)
      : Temporal.PlainDateTime.from(start).toZonedDateTime(id, { disambiguation: 'reject' })
    return from.add(Temporal.Duration.from(duration)).toInstant().toString()
  } catch {
    return ''
  }
}

const online =
  /^(?:(?:via|per|auf|on)\s+)?(?:zoom|online|virtual|virtuell|webinar|(?:ms|microsoft) teams|google meet)\b/i
const country = /^(?:austria|österreich|at)$/i

// Calendars often write the whole address on one line.
export function splitPlace(text: string) {
  const parts = text
    .split(/[,\n]/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (!parts.length || online.test(parts[0])) return { venue: '', city: '' }
  const postal = parts.findIndex((part) => /^(?:A-)?\d{4,5}\s+\p{L}/u.test(part))
  const city = postal < 0 ? '' : parts[postal].replace(/^(?:A-)?\d+\s+/, '').split('/')[0]
  const venue = parts.filter((part, i) => i !== postal && !country.test(part)).join(', ')
  return { venue, city: city.trim() }
}

// Returns records in the schema.org shape that the page extractor understands.
export function calendarEvents(text: string) {
  return readEvents(text).map((event) => {
    const find = (name: string) => event.find((p) => p.name === name)
    const value = (name: string) => unescape(find(name)?.value ?? '')
    const startDate = time(find('DTSTART'))
    const duration = find('DURATION')?.value.trim()
    const { venue, city } = splitPlace(value('LOCATION'))
    const organizer = find('ORGANIZER')?.params.match(/;CN=(?:"([^"]*)"|([^;]*))/i)
    return {
      '@type': 'Event',
      name: value('SUMMARY'),
      url: find('URL')?.value.trim() ?? '',
      startDate,
      endDate:
        time(find('DTEND')) ||
        (duration && startDate.includes('T')
          ? endAfter(startDate, zone(find('DTSTART')), duration)
          : ''),
      description: value('DESCRIPTION'),
      eventStatus: value('STATUS'),
      location: { name: venue, address: { addressLocality: city } },
      organizer: organizer?.[1] ?? organizer?.[2] ?? '',
      recurring: event.some((p) => p.name === 'RRULE' || p.name === 'RDATE'),
    }
  })
}

// Reduce a downloaded file to the facts that a member can check before sending.
export function calendarExcerpt(text: string, limit = 8000) {
  const events = isCalendar(text) ? readEvents(text) : []
  if (events.length !== 1) return null
  const lines = events[0].map(({ name, params, value }) => {
    const line = name + params + ':'
    return line + (name === 'DESCRIPTION' ? value.slice(0, 5000).replace(/\\$/, '') : value)
  })
  const excerpt = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR']
  const result = excerpt.join('\n')
  return result.length <= limit ? result : null
}
