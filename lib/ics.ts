import { eventPath } from './discovery'
import { plans, type Choice, type Flags, type Listing, type Plan } from './model'

// iCalendar (RFC 5545). Instants are written in UTC, so no VTIMEZONE is needed:
// each calendar app converts them to the reader's zone, including Vienna DST.
export const feedToken = /^[0-9a-f]{64}$/
export const feedPath = (token: string) => '/calendar/' + token + '.ics'
export const eventFilePath = (choice: Choice) => eventPath(choice) + '/event.ics'
// Subscribed calendars keep recent history. Older entries leave the feed.
const history = 90 * 86400000

const stamp = (instant: string | number) =>
  new Date(instant).toISOString().replace(/[-:]|\.\d{3}/g, '')
const text = (value: string) =>
  value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n')

// Lines are limited to 75 octets. Never split a UTF-8 sequence.
function fold(line: string) {
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const char of line) {
    const code = char.codePointAt(0)!
    const bytes = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += char
    size += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function summary(plan: Plan) {
  const { event, slot, kind } = plan
  const title = event.title.replace(/\s+/g, ' ').trim()
  if (kind === 'deadline')
    return (
      (slot.due_label || (slot.kind === 'application' ? 'Apply by' : 'Register by')) + ': ' + title
    )
  return (kind === 'cancelled' ? 'Cancelled: ' : kind === 'saved' ? 'Saved: ' : '') + title
}

function entry(plan: Plan, origin: string, now: number) {
  const { event, slot, kind } = plan
  const link = origin + eventPath(plan)
  const deadline = kind === 'deadline'
  const place = [...new Set([event.venue.trim(), event.city.trim()].filter(Boolean))].join(', ')
  const details = [
    deadline
      ? 'Deadline for ' + event.title.trim() + '. Check the organizer’s page for the conditions.'
      : event.summary.trim(),
    event.organizer.trim() && 'Organizer: ' + event.organizer.trim(),
    kind === 'going' && 'Going is your personal plan. Register with the organizer separately.',
    kind === 'saved' && 'Saved in Iventz. This entry does not block time in your calendar.',
    (deadline ? slot.due_source : null) || event.source,
    'Iventz: ' + link,
  ].filter(Boolean)
  return [
    'BEGIN:VEVENT',
    'UID:' + slot.id + (deadline ? '-deadline' : '') + '@iventz',
    'DTSTAMP:' + stamp(now),
    event.revision !== undefined && 'SEQUENCE:' + event.revision,
    'DTSTART:' + stamp(plan.date),
    // An unknown end stays unknown. A deadline is a moment, not a booking.
    !deadline && slot.end && 'DTEND:' + stamp(slot.end),
    'SUMMARY:' + text(summary(plan)),
    !deadline && place && 'LOCATION:' + text(place),
    'DESCRIPTION:' + text(details.join('\n\n')),
    'URL:' + link,
    'STATUS:' + (kind === 'cancelled' ? 'CANCELLED' : kind === 'saved' ? 'TENTATIVE' : 'CONFIRMED'),
    'TRANSP:' + (kind === 'going' ? 'OPAQUE' : 'TRANSPARENT'),
    'END:VEVENT',
  ].filter((line): line is string => !!line)
}

export function calendarFile(items: Plan[], origin: string, now: number, name = 'Iventz') {
  return (
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Iventz//Calendar export//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + text(name),
      'X-WR-TIMEZONE:Europe/Vienna',
      'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
      'X-PUBLISHED-TTL:PT1H',
      ...items.flatMap((plan) => entry(plan, origin, now)),
      'END:VCALENDAR',
    ]
      .map(fold)
      .join('\r\n') + '\r\n'
  )
}

// One date of one event, with its deadline while that is still ahead.
export function eventFile({ event, slot }: Choice, origin: string, now: number) {
  const items = plans([{ ...event, slots: [slot] }], { [slot.id]: { going: true } })
  return calendarFile(
    items.filter((plan) => plan.kind !== 'deadline' || Date.parse(plan.date) > now),
    origin,
    now,
    event.title.replace(/\s+/g, ' ').trim(),
  )
}

// The same entries as My calendar: plans, saved dates and each deadline once.
export function plansFile(events: Listing[], flags: Flags, origin: string, now: number) {
  return calendarFile(
    plans(events, flags).filter(
      (plan) =>
        Date.parse(plan.kind === 'deadline' ? plan.date : (plan.slot.end ?? plan.slot.start)) >
        now - history,
    ),
    origin,
    now,
    'Iventz plans',
  )
}

// Inline lets phones offer their calendar directly. Desktop browsers save the file.
export function fileResponse(body: string, filename: string) {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="' + filename + '"',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}

export function subscribeLinks(url: string) {
  const webcal = url.replace(/^https?:/, 'webcal:')
  return {
    url,
    webcal,
    google: 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(webcal),
    outlook:
      'https://outlook.live.com/calendar/0/addfromweb?' +
      new URLSearchParams({ url, name: 'Iventz plans' }),
  }
}
