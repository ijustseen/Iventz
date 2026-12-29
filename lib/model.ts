import { z } from 'zod'
import { dateLocales, dictionaries, type Locale } from './i18n'

export const slotSchema = z.object({
  id: z.uuid(),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }).nullable(),
  due: z.iso.datetime({ offset: true }).nullable(),
  kind: z.enum(['registration', 'application']).nullable(),
  due_label: z.string().nullish(),
  due_source: z.url({ protocol: /^https$/ }).nullish(),
  status: z.enum(['scheduled', 'cancelled']),
})
export const eventSchema = z.object({
  revision: z.number().int().nonnegative().optional(),
  id: z.uuid(),
  title: z.string(),
  topic: z.string(),
  tags: z.array(z.string()).max(5).optional(),
  type: z.string(),
  venue: z.string(),
  city: z.string(),
  price: z.number().nullable(),
  summary: z.string(),
  organizer: z.string(),
  author: z.string(),
  author_key: z.uuid().nullish(),
  note: z.string(),
  published: z.iso.datetime({ offset: true }),
  source: z.url({ protocol: /^https$/ }).nullable(),
  sources: z.array(z.url({ protocol: /^https$/ })).optional(),
  origin: z.enum(['demo', 'community', 'linz']),
  cover: z.number().int(),
  slots: z.array(slotSchema).min(1),
})
export type Listing = z.infer<typeof eventSchema>
export type Slot = z.infer<typeof slotSchema>
export type Choice = { event: Listing; slot: Slot }
export type Mark = 'like' | 'save' | 'going'
export type Flags = Record<string, Partial<Record<Mark, boolean>>>
export type Reply = {
  id: string
  author: string
  body: string
  created: string
  mine: boolean
  avatar_path?: string | null
  avatarSrc?: string
}
export type Activity = { likes: number; comments: Reply[] }
export const topics = [
  'AI',
  'Technology',
  'Startups',
  'Career',
  'Learning',
  'Music',
  'Culture',
  'Sports',
] as const
export type DeadlineKind = 'registration' | 'application'
export type ImportSlot = {
  start: string
  end: string | null
  due?: string
  kind?: DeadlineKind
  due_label?: string
  due_source?: string
}
export type ImportDraft = {
  source: string | null
  sources?: string[]
  city?: string
  provenance?: 'web' | 'post' | 'details' | 'announcement'
  title: string
  summary: string
  tags: string[]
  topic: string
  type: string
  venue: string
  organizer: string
  price: number | null
  slots: ImportSlot[]
  method: 'local' | 'gateway' | 'openai' | 'zai'
}
export type ImportFields = {
  title: string
  start: string
  end: string
  due?: string
  kind?: DeadlineKind
  due_label?: string
  venue: string
  city: string
  organizer: string
  price: number | null
}
export type Supplement =
  { post: string; allowAI?: boolean } | { details: ImportFields } | { links: string[] }
export type Announcement = { announcement: string; details: ImportFields; summary: string }
export type ImportChoice = { url: string; title: string; day: string }
export type Submission = {
  id: string
  url: string | null
  note: string
  status: 'pending' | 'published' | 'declined' | 'processing' | 'ready' | 'linked'
  event_id?: string | null
  draft?: ImportDraft | null
  fields?: ImportFields
  announcementText?: string
  choices?: ImportChoice[]
  reason?: string | null
  candidates?: { id: string; title: string; reason: string }[]
}
export type AuthorCard = {
  public_id?: string
  avatar_id?: string | null
  cover_id?: string | null
  cover_hidden?: boolean
  alias: string
  bio: string
  city: string
}
export type Profile = AuthorCard & {
  interests: string[]
  flags: Flags
  submissions: Submission[]
}

const zone = 'Europe/Vienna'
const dayFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: zone,
  hour: '2-digit',
  minute: '2-digit',
})
export const dayKey = (instant: string | Date) => dayFormatter.format(new Date(instant))
export const clock = (instant: string) => clockFormatter.format(new Date(instant))
export const localDate = (day: string) => new Date(day + 'T12:00:00Z')
export function shift(day: string, days: number) {
  const d = localDate(day)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
export function monthStart(day: string, shiftBy = 0) {
  const d = localDate(day.slice(0, 7) + '-01')
  d.setUTCMonth(d.getUTCMonth() + shiftBy)
  return d.toISOString().slice(0, 10)
}
export function label(
  day: string,
  kind: 'long' | 'short' | 'weekday' | 'month' | 'yearMonth' = 'long',
  locale: Locale = 'en',
) {
  const options: Intl.DateTimeFormatOptions = {
    long: { weekday: 'short', day: 'numeric', month: 'short' },
    short: { day: 'numeric', month: 'short' },
    weekday: { weekday: 'short' },
    month: { month: 'short' },
    yearMonth: { month: 'long', year: 'numeric' },
  }[kind] as Intl.DateTimeFormatOptions
  return localDate(day).toLocaleDateString(dateLocales[locale], { timeZone: 'UTC', ...options })
}
export function when(s: Slot, includeYear = false, locale: Locale = 'en') {
  return (
    label(dayKey(s.start), 'long', locale) +
    (includeYear ? ' ' + dayKey(s.start).slice(0, 4) : '') +
    ' · ' +
    clock(s.start) +
    (s.end
      ? '–' +
        (dayKey(s.end) !== dayKey(s.start) ? label(dayKey(s.end), 'short', locale) + ' ' : '') +
        clock(s.end)
      : '')
  )
}
export function relative(instant: string, now: number, locale: Locale = 'en') {
  const n = Math.max(0, (now - Date.parse(instant)) / 60000)
  const t = dictionaries[locale].time
  return n < 1
    ? t.justNow
    : n < 60
      ? t.minutes(Math.floor(n))
      : n < 1440
        ? t.hours(Math.floor(n / 60))
        : n < 2880
          ? t.yesterday
          : label(dayKey(instant), 'short', locale)
}
export const emptyFilters = {
  q: '',
  topic: 'All',
  city: 'All',
  date: '',
  until: '',
  deadline: '',
  dueBy: '',
  free: false,
  source: 'All',
  type: 'All',
}
export type Filters = typeof emptyFilters
export const active = (slot: Slot, now: number) =>
  slot.status === 'scheduled' && Date.parse(slot.end ?? slot.start) > now
export const openDeadline = (slot: Slot, now: number) =>
  slot.due && Date.parse(slot.due) > now ? slot.due : null
const fold = (v: string) =>
  v.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss')

const remote = /^(online|virtual|remote|webinar|livestream|live stream)$/i
export function eventLocation(event: Pick<Listing, 'city' | 'venue'>) {
  const city = event.city.trim()
  return remote.test(city) || remote.test(event.venue.trim()) ? 'Online' : city
}

export function locationKey(city: string) {
  const name = fold(city.trim())
  return name === 'wien' ? 'vienna' : remote.test(name) ? 'online' : name
}

export function locationOptions(choices: Choice[]) {
  const places = new Map<string, string>()
  for (const { event } of choices) {
    const name = eventLocation(event)
    const key = locationKey(name)
    if (key && !/^(all|tba|tbd|unknown|to be announced)$/.test(key) && !places.has(key))
      places.set(key, name)
  }
  return [...places.values()].sort((a, b) => a.localeCompare(b, 'en'))
}

// Apply the same vocabulary to public announcements and search terms.
const aliases = new Map([
  ['ki', 'ai'],
  ['wien', 'vienna'],
  ['technik', 'tech'],
  ['technology', 'tech'],
  ['technologie', 'tech'],
  ['konferenz', 'conference'],
  ['konferenzen', 'conference'],
  ['conferences', 'conference'],
  ['workshops', 'workshop'],
  ['meetups', 'meetup'],
  ['hackathons', 'hackathon'],
  ['konzert', 'concert'],
  ['konzerte', 'concert'],
  ['concerts', 'concert'],
  ['musik', 'music'],
  ['kultur', 'culture'],
  ['gratis', 'free'],
  ['kostenlos', 'free'],
  ['kostenlose', 'free'],
  ['kostenlosen', 'free'],
])
function terms(text: string) {
  return fold(text)
    .replace(/\b(artificial intelligence|kue?nstliche intelligenz)\b/g, 'ai')
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean)
    .map((word) => aliases.get(word) ?? word)
}

function searchTerms(value: string) {
  const words = terms(value)
  if (!/[äöü]/i.test(value)) return words
  return words.concat(terms(value.replace(/[äöü]/gi, (v) => v + 'e')))
}

function relevance(event: Listing, query: string[]) {
  const groups = [
    searchTerms(event.title),
    searchTerms(
      [
        event.topic,
        ...(event.tags ?? []),
        event.type,
        event.venue,
        event.city,
        event.organizer,
      ].join(' '),
    ),
    searchTerms(event.summary),
  ]
  let score = 0
  for (const word of query) {
    const match = groups.findIndex((tokens) =>
      tokens.some((token) => (word.length <= 2 ? token === word : token.includes(word))),
    )
    if (match === -1) return -1
    score += 3 - match
  }
  return score
}

export function search(events: Listing[], f: Filters, now: number) {
  const city = locationKey(f.city)
  const words = terms(f.q).filter((w) => !/^(in|events?|veranstaltungen?)$/.test(w))
  const free = f.free || words.includes('free')
  const query = words.filter((word) => word !== 'free')
  const result: Choice[] = []
  const scores = new Map<string, number>()
  for (const event of events) {
    if (
      (f.topic !== 'All' && event.topic !== f.topic) ||
      (f.city !== 'All' && locationKey(eventLocation(event)) !== city) ||
      (f.type !== 'All' && event.type !== f.type) ||
      (free && event.price !== 0) ||
      (f.source !== 'All' && event.origin !== f.source)
    )
      continue
    if (query.length) {
      const score = relevance(event, query)
      if (score < 0) continue
      scores.set(event.id, score)
    }
    const slot = event.slots.find((s) => {
      if (!active(s, now)) return false
      const lastDay = dayKey(s.end ? new Date(Date.parse(s.end) - 1) : s.start)
      if ((f.date && lastDay < f.date) || (f.until && dayKey(s.start) > f.until)) return false
      if (!f.deadline && !f.dueBy) return true
      const due = openDeadline(s, now)
      return due && dayKey(due) >= f.deadline && (!f.dueBy || dayKey(due) <= f.dueBy)
    })
    if (slot) result.push({ event, slot })
  }
  return result.sort(
    (a, b) =>
      (scores.get(b.event.id) ?? 0) - (scores.get(a.event.id) ?? 0) ||
      Date.parse((f.dueBy || f.deadline ? a.slot.due : null) ?? a.slot.start) -
        Date.parse((f.dueBy || f.deadline ? b.slot.due : null) ?? b.slot.start),
  )
}

export type Plan = Choice & {
  date: string
  kind: 'going' | 'saved' | 'deadline' | 'cancelled'
  conflict: boolean
  saved?: boolean
}
export function plans(events: Listing[], flags: Flags): Plan[] {
  const result: Plan[] = []
  const deadlines = new Set<string>()
  for (const event of events)
    for (const slot of event.slots) {
      const mark = flags[slot.id]
      if (!mark?.save && !mark?.going) continue
      const row = { event, slot, conflict: false, saved: mark.save }
      if (slot.status === 'cancelled') {
        result.push({ ...row, date: slot.start, kind: 'cancelled' })
        continue
      }
      const key = [event.id, slot.kind, slot.due].join('/')
      if (slot.due && !deadlines.has(key)) {
        deadlines.add(key)
        result.push({ ...row, date: slot.due, kind: 'deadline' })
      }
      result.push({ ...row, date: slot.start, kind: mark.going ? 'going' : 'saved' })
    }
  result.sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  const attending = result.filter((r) => r.kind === 'going' && r.slot.end)
  for (const [i, a] of attending.entries()) {
    for (const b of attending.slice(i + 1)) {
      if (Date.parse(b.date) >= Date.parse(a.slot.end!)) break
      a.conflict = b.conflict = true
    }
  }
  return result
}

// These links remain identifiers. Never request the post or the signed-in page.
export function cityFeed(link: string) {
  return /(^|\.)linztermine\.at$/.test(new URL(link).hostname)
}
export function assistedSource(link: string) {
  const host = new URL(link).hostname
  if (cityFeed(link)) return 'Linz-Termine'
  if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(host)) return 'LinkedIn'
  if (/(^|\.)(instagram\.com|instagr\.am)$/.test(host)) return 'Instagram'
  if (/(^|\.)eventbrite\.(?:[a-z]{2,}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return 'Eventbrite'
  if (/(^|\.)(meetup\.com|meetu\.ps)$/.test(host)) return 'Meetup'
  if (
    /(^|\.)(facebook\.com|fb\.me|threads\.(net|com)|tiktok\.com|x\.com|twitter\.com|t\.co|t\.me)$/.test(
      host,
    )
  )
    return 'Social media'
  return null
}

export function isLumaLink(link: string) {
  return /^https:\/\/(?:www\.)?(?:luma\.com|lu\.ma)\//i.test(link)
}

export function needsPublicLink(item: Submission) {
  return (
    item.status === 'pending' &&
    !!item.url &&
    isLumaLink(item.url) &&
    (item.reason === 'luma_restricted' || item.reason === 'needs_input')
  )
}

export function canRecheckLuma(item: Submission) {
  return (
    needsPublicLink(item) ||
    (item.status === 'pending' &&
      !!item.url &&
      isLumaLink(item.url) &&
      item.reason === 'incomplete')
  )
}

// Older posts can still carry Luma notification identifiers in their source URL.
export function hasSource(event: Pick<Listing, 'source' | 'sources'>, url: string) {
  if (event.source === url || event.sources?.includes(url)) return true
  return (
    isLumaLink(url) &&
    [event.source, ...(event.sources ?? [])].some(
      (source) => source && isLumaLink(source) && publicLink(source) === url,
    )
  )
}

// Identifier validation. Server-side retrieval also requires DNS and redirect checks.
export function publicLink(value: string) {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  const host = url.hostname
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(host) ||
    /\.(internal|localhost|local|test|example|invalid|onion|lan|home|arpa)$/i.test(host) ||
    /(^|\.)(discord\.gg|discord\.com|meet\.google\.com|zoom\.us|teams\.microsoft\.com|chat\.whatsapp\.com)$/i.test(
      host,
    ) ||
    /[\u0000-\u001f\\]/.test(value) ||
    !/^https:\/\//i.test(value.trim())
  )
    return null
  let path
  try {
    path = decodeURIComponent(url.pathname + url.hash)
  } catch {
    return null
  }
  if (
    /(?:^|[\/#?&])(?:direct|inbox|messages|messaging|invite|joinchat|join|login|oauth|auth|reset-password|private|token|access_token|ticket|password|secret|signature)(?:[\/=?&#]|$)|\/\+[\w-]{6,}|\/private-[0-9a-f]{8,}/i.test(
      path,
    )
  )
    return null
  for (const key of Array.from(url.searchParams.keys())) {
    if (
      /token|password|secret|signature|credential|api[_-]?key|(?:^|[_-])(auth|key|code|sig|pwd|jwt|invite|pass|sessionid|ticket|email|hash|access)(?:$|[_-])/i.test(
        key,
      )
    )
      return null
    if (
      url.searchParams
        .getAll(key)
        .some((v) =>
          /(?:^|[?&])(?:token|key|access_token|secret|password|auth|signature)=/i.test(v),
        )
    )
      return null
    if (
      /^(utm_.+|fbclid|gclid)$/i.test(key) ||
      (assistedSource(url.href) &&
        /^(igsh|igshid|trk|trackingid|rcm|utm|lipi|originalsubdomain)$/i.test(key))
    )
      url.searchParams.delete(key)
  }
  if (
    /^(?:www\.)?instagram\.com$/.test(host) &&
    /^\/(?:p|reel|tv)\/[\w-]+\/?$/.test(url.pathname)
  ) {
    url.hostname = 'www.instagram.com'
    url.pathname = url.pathname.replace(/\/?$/, '/')
    url.search = url.hash = ''
  }
  if (
    /^(?:www\.|[a-z]{2}\.)?linkedin\.com$/.test(host) &&
    /^\/(?:posts|feed\/update|events)\//.test(url.pathname)
  ) {
    url.hostname = 'www.linkedin.com'
    url.pathname = url.pathname.replace(/\/?$/, '/')
    url.hash = ''
  }
  if (isLumaLink(url.href)) {
    url.hostname = 'luma.com'
    url.pathname = url.pathname.replace(/\/+$/, '')
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(?:tk$|lm_)/i.test(key)) url.searchParams.delete(key)
    }
  }
  if (/^(www\.)?linztermine\.at$/.test(host) && /^\/event\/[0-9]{1,12}\/?$/.test(url.pathname)) {
    url.hostname = 'www.linztermine.at'
    url.pathname = url.pathname.replace(/\/$/, '')
    if (/^#[a-z-]*$/i.test(url.hash)) url.hash = ''
  }
  return url.href.length <= 2048 ? url.href : null
}
