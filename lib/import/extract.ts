import { load } from 'cheerio'
import { adapter } from 'parse5-htmlparser2-tree-adapter'
import { de, en, type ParsedComponents } from 'chrono-node'
import { Temporal } from '@js-temporal/polyfill'
import {
  dayKey,
  publicLink,
  assistedSource,
  isLumaLink,
  type ImportChoice,
  type ImportFields,
} from '../model'
import { calendarEvents } from './ical'
import { vienna } from './linz'
import { sourceAdapter } from './sources'

export type Extracted =
  | {
      fields: ImportFields
      body: string
      reason?: never
      day?: string
      links?: string[]
      calendar?: string
      cityOnly?: boolean
    }
  | {
      reason: 'multiple_events' | 'check_facts' | 'needs_input' | 'luma_restricted'
      fields?: never
      body?: never
      choices?: ImportChoice[]
    }

const cancelled = /\b(?:cancelled|canceled|postponed|abgesagt|verschoben|ausverkauft|sold out)\b/i

export function clean(value: unknown) {
  return typeof value === 'string'
    ? value
        .slice(0, 12000)
        .replace(/<[^>]{0,300}>/g, ' ')
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/(?:https?:\/\/|www\.)\S+|\S{0,100}@\S+|\+?\d[\d ()/-]{7,32}\d/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : ''
}

export function localTime(value: string) {
  try {
    const dt = Temporal.Instant.from(value).toZonedDateTimeISO('Europe/Vienna')
    return dt.toPlainDateTime().toString({ smallestUnit: 'minute' })
  } catch {
    return ''
  }
}

export function instant(value: string) {
  if (!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?$/i.test(value))
    return null
  try {
    if (/(?:Z|[+-]\d\d:?\d\d)$/i.test(value)) return Temporal.Instant.from(value).toString()
    return vienna(Temporal.PlainDateTime.from(value).toString({ smallestUnit: 'second' }))
  } catch {
    return null
  }
}

function components(c: ParsedComponents) {
  if (!c.isCertain('hour') || !c.isCertain('year') || !c.isCertain('month') || !c.isCertain('day'))
    return ''
  if (c.isCertain('timezoneOffset')) return localTime(c.date().toISOString())
  const pad = (n: number | null) => String(n ?? 0).padStart(2, '0')
  return `${c.get('year')}-${pad(c.get('month'))}-${pad(c.get('day'))}T${pad(c.get('hour'))}:${pad(c.get('minute'))}`
}
export function dated(text: string) {
  const matches = new Set<string>()
  for (const parser of [de.strict, en.strict]) {
    for (const { start: c } of parser.parse(text.slice(0, 5500))) {
      if (!c.isCertain('year') || !c.isCertain('month') || !c.isCertain('day')) continue
      matches.add(
        [c.get('year'), c.get('month'), c.get('day')]
          .map((n) => String(n).padStart(2, '0'))
          .join('-'),
      )
    }
  }
  return [...matches]
}

// A ticket discount or notification date does not close applications.
export function deadlineFrom(input: string): Partial<ImportFields> {
  const text = input
    .replace(/[\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 9000)
  const markers =
    /\b(applications? (?:close[sd]?|deadline|due)|apply by|bewerbungsfrist|bewerbungsschluss|bewerben bis|anmeldung bis|register by|registration (?:closes|deadline)|anmeldeschluss|anmeldefrist)\b/gi
  const deadlines = new Map<string, Partial<ImportFields>>()
  for (const m of [...text.matchAll(markers)].slice(0, 8)) {
    const rest = text.slice(m.index! + m[0].length, m.index! + m[0].length + 90)
    for (const parser of [en.strict, de.strict]) {
      const first = parser.parse(rest)[0]
      if (
        !first ||
        first.index > 16 ||
        /\b(discount|sale|early.bird)\b/i.test(rest.slice(0, first.index))
      )
        continue
      const due = components(first.start)
      if (!due) continue
      const kind = /^app|^bewer/i.test(m[0]) ? 'application' : 'registration'
      const pass =
        kind === 'application' &&
        /\b(?:complimentary|free|full.access|giving away|win)\b.{0,70}\bpass(?:es)?\b/i.test(text)
      deadlines.set(due, { due, kind, ...(pass ? { due_label: 'Partner pass' } : {}) })
    }
  }
  return deadlines.size === 1 ? [...deadlines.values()][0] : {}
}

function dates(lines: string[]) {
  const text = lines
    .filter(
      (l) =>
        !/\b(deadline|apply by|register by|anmeldeschluss|anmeldefrist|bewerbungsfrist|bewerbungsschluss|bewerben bis|applications? (?:close[sd]?|due)|registration closes|anmeldung bis|doors open|einlass|early.bird|discount (?:valid )?(?:until|through)|rabatt bis|decisions? (?:by|on)|results? announced)\b/i.test(
          l,
        ),
    )
    .join(' ')
    .replace(/[📅🕒⏰🗓️|·()]+|\b(?:time|uhrzeit):/giu, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 6000)
  const matches = new Map<string, string>()
  // Ambiguous numeric dates need a human. Never assume noon or the current year.
  if (!/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text)) {
    for (const parser of [de.strict, en.strict]) {
      for (const match of parser.parse(text)) {
        const start = components(match.start)
        if (start && (!matches.has(start) || match.end))
          matches.set(start, match.end ? components(match.end) : '')
      }
    }
  }
  return matches
}

const places =
  /\b(Linz|Leonding|Traun|Wels|Hagenberg|Steyr|Wien|Vienna|Graz|Salzburg|Innsbruck|Pasching|Ansfelden|Dornbirn|Klagenfurt)\b/i
function cityFrom(text: string) {
  const city = text.match(places)?.[1]
  return city ? city[0].toUpperCase() + city.slice(1).toLowerCase() : ''
}

export function extractPost(input: string, heading = ''): Extracted {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (!lines.length) return { reason: 'needs_input' }
  if (cancelled.test([heading, ...lines].join(' '))) return { reason: 'check_facts' }
  const matches = dates(lines)
  if (matches.size > 1) return { reason: 'multiple_events' }
  const [start, end] = matches.entries().next().value ?? ['', '']
  const labelled = (regex: RegExp) => lines.map((l) => l.match(regex)?.[1]).find(Boolean) ?? ''
  const firstLine = lines[0].split(
    /\s+(?:📅|📍|🗓|⏰|(?:where|when|venue|location|ort|wann|wo):)/iu,
  )[0]
  const title = clean(heading || labelled(/^(?:title|event|titel)\s*[:\-]\s*(.+)/i) || firstLine)
  const venue = clean(
    labelled(
      /^(?:📍\s*|(?:venue|where|location|ort|treffpunkt|veranstaltungsort|wo)\s*[:\-]\s*)(.+)/iu,
    ) ||
      lines.find(
        (l) =>
          /^(?:JKU\b|Johannes Kepler Uni|LIT Open Innovation Center|Ars Electronica Center)/i.test(
            l,
          ) && l !== title,
      ) ||
      labelled(
        /\b(?:at|am|an der|im)\s+((?:JKU\b|Johannes Kepler Uni|LIT Open Innovation Center|Ars Electronica Center)[^.!?]*)/i,
      ),
  )
  const city =
    clean(labelled(/^(?:city|stadt)\s*[:\-]\s*(.+)/i)) ||
    cityFrom(venue) ||
    cityFrom(input) ||
    (/\bJKU\b/i.test(venue) ? 'Linz' : '')
  const organizer = clean(
    labelled(/^(?:organizer|organised by|organized by|hosted by|veranstalter)\s*[:\-]?\s*(.+)/i),
  )
  const free =
    /\b(?:free (?:entry|admission|event)|kostenlos|eintritt frei|gratis)\b|^free$/im.test(input)
  const price =
    labelled(/^(?:price|eintritt|preis|cost)\s*:\s*€\s*(\d{1,4}(?:[.,]\d\d)?)\s*$/i) ||
    labelled(/^(?:price|eintritt|preis|cost)\s*:\s*(\d{1,4}(?:[.,]\d\d)?)\s*(?:€|eur)\s*$/i)
  return {
    fields: {
      ...deadlineFrom(input),
      title:
        title.length <= 150 &&
        !/^\d{1,2}[./]\d|^(?:when|where|date|venue|location|ort|wann|wo):/i.test(title)
          ? title
          : '',
      venue,
      city,
      organizer,
      start,
      end,
      price: price ? Number(price.replace(',', '.')) : free ? 0 : null,
    },
    body: clean(input).slice(0, 4000),
  }
}

type RecordData = Record<string, unknown>
const record = (obj: unknown): RecordData =>
  obj && typeof obj === 'object' && !Array.isArray(obj) ? (obj as RecordData) : {}
const list = (v: unknown) => (Array.isArray(v) ? v : [v])
const named = (v: unknown) => clean(typeof v === 'string' ? v : record(v).name)
function structured(event: RecordData): Extracted {
  if (
    /cancel|postpone|rescheduled/i.test(String(event.eventStatus)) ||
    cancelled.test(clean(event.name) + ' ' + clean(event.description))
  )
    return { reason: 'check_facts' }
  const location = list(event.location).find((l) => record(l).address) ?? list(event.location)[0]
  const addr = record(location).address
  const venue = named(location) || clean(record(addr).streetAddress)
  const city = named(record(addr).addressLocality) || cityFrom(named(addr) + ' ' + venue)
  const offer = record(list(event.offers)[0])
  const price =
    list(event.offers).length === 1 &&
    offer.priceCurrency === 'EUR' &&
    /^\d{1,5}(?:\.\d{1,2})?$/.test(String(offer.price))
      ? Number(offer.price)
      : null
  const start = typeof event.startDate === 'string' ? event.startDate : ''
  const end = typeof event.endDate === 'string' ? event.endDate : ''
  return {
    fields: {
      title: clean(event.name),
      venue,
      city,
      organizer: list(event.organizer).map(named).filter(Boolean).join(', '),
      price: price ?? (event.isAccessibleForFree === true ? 0 : null),
      start: instant(start) ? start : '',
      end: instant(end) ? end : '',
    },
    body: clean(event.description).slice(0, 4000),
  }
}

function several(events: RecordData[], pageUrl?: string): Extracted {
  const choices = new Map<string, ImportChoice>()
  // The loader ignores fragments, so such a link would open the same list again.
  const page = pageUrl?.split('#')[0]
  for (const event of events) {
    const href = typeof event.url === 'string' ? URL.parse(event.url, pageUrl)?.href : null
    const url = href && publicLink(href)
    const title = clean(event.name).slice(0, 200)
    const start = typeof event.startDate === 'string' ? event.startDate : ''
    const time = instant(start)
    const day = time ? dayKey(time) : (start.match(/^\d{4}-\d\d-\d\d/)?.[0] ?? '')
    if (
      url &&
      url.split('#')[0] !== page &&
      !assistedSource(url) &&
      title &&
      day &&
      !choices.has(url)
    )
      choices.set(url, { url, title, day })
  }
  return { reason: 'multiple_events', ...(choices.size ? { choices: [...choices.values()] } : {}) }
}

export function extractCalendar(text: string, url?: string): Extracted {
  const events = calendarEvents(text)
  if (!events.length) return { reason: 'needs_input' }
  // One date cannot stand for a whole series.
  if (events.length > 1 || events[0].recurring) return several(events, url)
  const result = structured(events[0])
  if (result.fields) result.day = events[0].startDate.slice(0, 10)
  if (result.fields?.start) result.day = dayKey(instant(result.fields.start)!)
  return result
}

// Parsing and selector matching degrade quadratically on deeply nested or very
// large documents. Stop inside the real parser before such a tree is built.
type Parent = Parameters<typeof adapter.appendChild>[0]
type Child = Parameters<typeof adapter.appendChild>[1]
export function boundedTree(maxDepth = 200, maxNodes = 50000) {
  let nodes = 0
  let active = true
  const check = (parent: Parent) => {
    if (!active) return
    if (++nodes > maxNodes) throw Error('Complex page')
    let depth = 1
    for (let node: Child['parent'] = parent; node; node = node.parent)
      if (++depth > maxDepth) throw Error('Complex page')
  }
  const treeAdapter: typeof adapter = {
    ...adapter,
    appendChild(parent, node) {
      check(parent)
      adapter.appendChild(parent, node)
    },
    insertBefore(parent, node, reference) {
      check(parent)
      adapter.insertBefore(parent, node, reference)
    },
  }
  // Later edits of the parsed tree by our own code are not limited.
  return { treeAdapter, release: () => void (active = false) }
}

export function extractPage(html: string, pageUrl?: string): Extracted {
  let $: ReturnType<typeof load>
  try {
    const tree = boundedTree()
    $ = load(html, { treeAdapter: tree.treeAdapter })
    tree.release()
  } catch {
    return { reason: 'needs_input' }
  }
  const meta = (k: string) =>
    $('meta[property="' + k + '"],meta[name="' + k + '"]')
      .first()
      .attr('content') ?? ''
  if (
    /noindex|nosnippet|noarchive|none/i.test(meta('robots') + ' ' + meta('iventzbot')) ||
    $('input[type=password]').length
  )
    return { reason: pageUrl && isLumaLink(pageUrl) ? 'luma_restricted' : 'needs_input' }
  let events: RecordData[] = []
  const nodes: unknown[] = []
  $('script[type="application/ld+json"]')
    .slice(0, 40)
    .each((_, script) => {
      const json = $(script).text()
      if (json.length > 400000) return
      try {
        nodes.push(JSON.parse(json))
      } catch {
        /* Ignore malformed optional metadata. */
      }
    })
  for (let i = 0; i < nodes.length && i < 1500; i++) {
    const n = nodes[i]
    if (Array.isArray(n)) {
      nodes.push(...n.slice(0, 1500))
      continue
    }
    const row = record(n)
    if (
      list(row['@type']).some(
        (t) => typeof t === 'string' && /^(?:https?:\/\/schema\.org\/)?\w*Event$/i.test(t),
      )
    )
      events.push(row)
    for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item', 'subEvent'])
      if (row[key]) nodes.push(row[key])
  }
  const adapter = sourceAdapter(pageUrl)
  const calendar = adapter?.calendar?.($, pageUrl!)
  const adapted = adapter?.adapt($, events, pageUrl!)
  if (adapted) {
    if (adapted.restricted) return { reason: 'luma_restricted' }
    events = adapted.events
    if (adapted.list) return several(events, pageUrl)
  }
  if (events.length > 1) return several(events, pageUrl)
  $('script,style,template,nav,footer,aside,noscript,form,[hidden],[aria-hidden=true]').remove()
  $('br').replaceWith('\n')
  $('h1,h2,p,li,div,dt,dd,tr,section').append('\n')
  const main = $('main,article').first()
  const heading = $('h1').first().text().trim() || meta('og:title') || $('title').first().text()
  const text = (main.length ? main : $('body')).text().slice(0, 8500)
  const links = new Set<string>()
  if (pageUrl)
    $('a[href]')
      .slice(0, 150)
      .each((_, a) => {
        const raw = $(a).attr('href') ?? ''
        const label = $(a).text().trim()
        if (!/^https:\/\//i.test(raw)) return
        const link = publicLink(raw)
        if (!link || link === pageUrl || assistedSource(link)) return
        const target = new URL(link)
        if (
          (/^(?:www\.)?(?:luma\.com|lu\.ma)$/.test(target.hostname) &&
            /^\/[\w-]+\/?$/.test(target.pathname)) ||
          /^(?:event (?:details|website)|official (?:website|event)|veranstaltungsseite|apply for a pass|zur veranstaltung|register(?: now)?$)/i.test(
            label,
          ) ||
          label.toLowerCase().replace(/^www\./, '') === target.hostname.replace(/^www\./, '')
        )
          links.add(link)
      })
  function enrich(result: Extracted) {
    if (result.fields) {
      result.links = [...links].slice(0, 2)
      if (calendar) result.calendar = calendar
      result.body = clean([result.body, text].join(' ')).slice(0, 5600)
      Object.assign(result.fields, deadlineFrom(text))
      const date = events[0]?.startDate
      const days = dated(typeof date === 'string' ? date : text)
      if (days.length === 1) result.day = days[0]
    }
    return result
  }
  if (events.length === 1) {
    const result = structured(events[0])
    if (!result.fields) return result
    const f = result.fields
    if (adapted?.cityOnly) {
      result.cityOnly = true
      // Some Luma pages publish the city only as a title suffix ("Workshop – Linz").
      // A host name or an incidental mention in the description isn't a location.
      const suffix = f.title.match(/\s(?:[-–—|]|in)\s+([\p{L}]+)$/iu)?.[1]
      if (!f.city && suffix) f.city = cityFrom(suffix)
    }
    // Some calendars emit identical midnight timestamps for an all-day
    // placeholder. Require an explicit time on the same date in the page text.
    const dateOnly =
      typeof events[0].startDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(events[0].startDate)
    if (dateOnly || (f.start && f.start === f.end && /T00:00/.test(f.start))) {
      const date = String(events[0].startDate).slice(0, 10)
      const matches = dates(text.split('\n'))
      const pair = [...matches].filter(([value]) => value.startsWith(date))
      f.start = pair.length === 1 ? pair[0][0] : ''
      f.end = pair.length === 1 ? pair[0][1] : ''
    }
    // Adapters know the source. A gap in their data must not become a guess.
    if (!adapter && (!f.venue || !f.city || !f.start)) {
      const fallback = extractPost(text, heading)
      if (fallback.fields) {
        f.venue ||= fallback.fields.venue
        f.city ||= fallback.fields.city
        if (!f.start && !events[0].startDate) f.start = fallback.fields.start
      }
    }
    return enrich(result)
  }
  const start =
    meta('event:start_time') || $('time[itemprop=startDate]').first().attr('datetime') || ''
  const result = extractPost(
    [text, meta('og:description') || meta('description')].join('\n'),
    heading,
  )
  if (result.fields) {
    if (
      !result.fields.start &&
      instant(start) &&
      (meta('event:start_time') || $('time[itemprop=startDate]').length === 1)
    )
      result.fields.start = start
    result.fields.venue ||= clean(meta('event:location'))
    result.fields.city ||= cityFrom(result.fields.venue)
  }
  return enrich(result)
}
