import {
  assistedSource,
  cityFeed,
  dayKey,
  hasSource,
  isLumaLink,
  publicLink,
  type ImportChoice,
  type ImportDraft,
  type ImportFields,
  type Listing,
  type Supplement,
} from '../model'
import { findMatches, localModel, type Analysis } from './analyze'
import {
  clean,
  dated,
  extractCalendar,
  extractPage,
  extractPost,
  instant,
  localTime,
  type Extracted,
} from './extract'
import type { Source } from './linz'
import { providerClient } from './providers'
import { isCalendar } from './ical'
import { loadPage } from './page'

export type Review = Analysis & { fields?: ImportFields; choices?: ImportChoice[] }
function safeField(value: string, max: number) {
  const field = clean(value)
  return field.length <= max && !/[<>]/.test(field) ? field : ''
}

export function prepare(
  url: string | null,
  content: Extracted,
  provenance: NonNullable<ImportDraft['provenance']>,
  events: Listing[],
  now: number,
): Review {
  if (!content.fields) return { reason: content.reason }
  const f = content.fields
  const start = instant(f.start),
    end = instant(f.end)
  const due = f.due ? instant(f.due) : null
  const deadline =
    due && f.kind
      ? {
          due,
          kind: f.kind,
          due_label: safeField(f.due_label || '', 60),
          ...(url ? { due_source: url } : {}),
        }
      : {}
  const fields: ImportFields = {
    ...(f.due ? { due: f.due, kind: f.kind, due_label: f.due_label } : {}),
    title: safeField(f.title, 200),
    venue: safeField(content.cityOnly ? f.city : f.venue, 180),
    city: safeField(f.city, 90),
    organizer: safeField(f.organizer, 140),
    price: f.price,
    start: start ? localTime(start) : '',
    end: end ? localTime(end) : '',
  }
  if ((!fields.title || provenance === 'web') && !start && !fields.venue)
    return { reason: 'needs_input' }
  if (!start || !fields.venue || !fields.city || fields.title.length < 3 || (f.end && !end))
    return { reason: 'incomplete', fields }
  if (f.due && (!due || !f.kind || Date.parse(due) >= Date.parse(start)))
    return { reason: 'deadline_issue', fields }
  if (Date.parse(start) <= now || (end && Date.parse(end) <= Date.parse(start)))
    return { reason: 'date_issue', fields }
  if (/cancelled|canceled|postponed|abgesagt|verschoben/i.test(fields.title))
    return { reason: 'check_facts' }
  const { title, city, organizer, price } = fields
  const parts = fields.venue.split(',').map((x) => x.trim())
  if (parts.length > 1 && parts.at(-1)?.toLowerCase() === city.toLowerCase()) parts.pop()
  const venue = parts.join(', ') || fields.venue
  const source: Source = {
    title,
    venue,
    city,
    organizer,
    price,
    source: url,
    slots: [{ start, end, ...deadline }],
    labels: [],
    body: content.body,
    aliases: [],
    conflict: false,
  }
  const candidates = findMatches(source, events)
  const { topic, type, tags } = localModel([])(source)
  // A local, factual preview also works when both providers are unavailable.
  const subject =
    tags
      .filter((t) => t !== type && t !== topic && t !== 'JKU')
      .slice(0, 2)
      .join(' and ') || (topic === 'Other' ? '' : topic)
  const place = venue === city ? (city === 'Online' ? ' online' : ' in ' + city) : ' at ' + venue
  const summary = organizer
    ? organizer + ' hosts ' + title + place + '.'
    : subject && !title.toLowerCase().includes(subject.toLowerCase())
      ? 'This ' + type.toLowerCase() + place + ' focuses on ' + subject + '.'
      : title + ' takes place' + place + '.'
  return {
    draft: {
      source: url,
      title,
      venue,
      city,
      organizer,
      price,
      slots: source.slots,
      topic,
      type,
      tags,
      summary,
      method: 'local',
      provenance,
    },
    candidates,
    reason: candidates.length ? 'possible_match' : null,
  }
}

// This path takes only the author's own words. No page, invitation, original
// note or external language model participates in the new public post.
export function prepareAnnouncement(
  fields: ImportFields,
  summary: string,
  events: Listing[],
  now: number,
): Review | null {
  const text = [
    summary,
    fields.title,
    fields.city,
    fields.venue,
    fields.organizer,
    fields.due_label,
  ].join('\n')
  if (/[<>@]|https?:|www\.|\b(?:lu\.ma|luma\.com)\b|\blm_api_id\b/i.test(text)) return null
  const body = safeField(summary, 260)
  if (!body) return null
  const result = prepare(null, { fields, body }, 'announcement', events, now)
  if (result.draft) result.draft.summary = body
  return result
}

export type SourceGroup = { urls: string[]; day: string }
type PageData = Extracted & { fields: ImportFields }
type Entry = { url: string; data: PageData }
type Options = {
  group?: SourceGroup | null
  previous?: ImportDraft | null
  enrich?: ReturnType<typeof providerClient>
}

function titleKey(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .split(/\s[×|]\s/)[0]
    .replace(/\b20\d{2}\b/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
}
function equivalent(a: PageData, b: PageData) {
  const title = titleKey(a.fields.title)
  if (title.length < 6 || title !== titleKey(b.fields.title)) return false
  if (!a.fields.city || a.fields.city.toLowerCase() !== b.fields.city.toLowerCase()) return false
  const left = a.day || a.fields.start.slice(0, 10)
  const right = b.day || b.fields.start.slice(0, 10)
  if (left && right) return left === right
  if (!left && !right) return false
  return left ? dated(b.body).includes(left) : dated(a.body).includes(right)
}
function combine(pages: Entry[], day?: string) {
  const timed = pages.filter((p) => instant(p.data.fields.start))
  const times = new Set(timed.map((p) => instant(p.data.fields.start)))
  const ends = new Set(timed.map((p) => instant(p.data.fields.end)).filter(Boolean))
  // A previously verified homepage can switch to a different edition.
  const days = new Set([day, ...pages.map((p) => p.data.day)].filter(Boolean))
  const editions = new Set(
    pages.map((p) => p.data.fields.title.match(/\b20\d{2}\b/)?.[0]).filter(Boolean),
  )
  const cities = new Set(pages.map((p) => p.data.fields.city.toLowerCase()).filter(Boolean))
  if (
    times.size > 1 ||
    ends.size > 1 ||
    days.size > 1 ||
    editions.size > 1 ||
    cities.size > 1 ||
    (day && [...editions].some((year) => !day.startsWith(year + '-')))
  )
    return null
  const base = timed[0] ?? pages[0]
  const f = { ...base.data.fields }
  const body = pages.map((p) => p.data.body.slice(0, 2600)).join('\n')
  const titles = pages.map((p) => p.data.fields.title).filter(Boolean)
  const short = titles.filter((t) => /\b20\d{2}\b/.test(t)).sort((a, b) => a.length - b.length)[0]
  if (short && titleKey(short) === titleKey(f.title)) f.title = short
  const hall = pages.map((p) => p.data.fields.venue.split(' · ')[0]).find((v) => v && !/\d/.test(v))
  f.venue = hall || f.venue
  f.city ||= pages.find((p) => p.data.fields.city)?.data.fields.city ?? ''
  f.end = timed.find((p) => p.data.fields.end)?.data.fields.end ?? f.end
  const host = body.match(
    /\b(?:is (?:organised|organized) by|veranstaltet von)\s+([^.,\n]{2,90}?)(?= in partnership| in cooperation|[.,\n])/i,
  )
  if (host) f.organizer = host[1].trim()
  const deadlines = pages.filter((p) => p.data.fields.due)
  if (new Set(deadlines.map((p) => p.data.fields.due)).size > 1) return null
  const deadline = deadlines[0]
  if (deadline) {
    const { due, kind, due_label } = deadline.data.fields
    Object.assign(f, { due, kind, due_label })
  }
  if (
    f.due_label === 'Partner pass' ||
    (pages.length > 1 &&
      (new Set(pages.map((p) => p.data.fields.price)).size > 1 ||
        /\b(discount|early.bird|zzgl)\b/i.test(body)))
  )
    f.price = null
  return { fields: f, body, deadline: deadline?.url, cityOnly: pages.some((p) => p.data.cityOnly) }
}

async function readSources(
  url: string,
  read: (url: string) => Promise<string>,
  group?: SourceGroup | null,
  supplied: string[] = [],
) {
  async function page(link: string): Promise<Extracted> {
    try {
      if (!publicLink(link) || assistedSource(link)) return { reason: 'needs_input' }
      const content = await read(link)
      if (isCalendar(content)) return extractCalendar(content, link)
      const result = extractPage(content, link)
      return result.fields && result.calendar && !result.fields.start
        ? await withCalendar(result, result.calendar)
        : result
    } catch {
      return { reason: 'needs_input' }
    }
  }
  // A page template can break while its calendar copy still has exact times.
  async function withCalendar(result: PageData, link: string): Promise<Extracted> {
    const copy = await read(link).then(
      (text) => extractCalendar(text, link),
      () => null,
    )
    if (copy?.reason === 'check_facts') return copy
    if (!copy?.fields || (result.day && copy.day !== result.day)) return result
    const { title, venue, city, start, end } = copy.fields
    const f = result.fields
    if (title && f.title && titleKey(title) !== titleKey(f.title)) return result
    return {
      ...result,
      day: copy.day,
      fields: {
        ...f,
        title: title || f.title,
        venue: f.venue || venue,
        city: f.city || city,
        start,
        end,
      },
    }
  }
  const confirmed = group && group.urls.includes(url) ? group : null
  if (confirmed && supplied.some((link) => !confirmed.urls.includes(link)))
    return { reason: 'check_facts' } as const
  const urls = confirmed?.urls.slice(0, 3) ?? [url]
  const responses = await Promise.all(urls.map(page))
  const primary = responses[urls.indexOf(url)]
  if (responses.some((p) => p.reason === 'luma_restricted'))
    return {
      reason: primary?.reason === 'luma_restricted' ? 'luma_restricted' : 'check_facts',
    } as const
  if (!primary?.fields && (!confirmed || primary?.reason !== 'needs_input'))
    return { reason: primary?.reason ?? 'needs_input', choices: primary?.choices } as const
  if (responses.some((p) => p.reason === 'check_facts')) return { reason: 'check_facts' } as const
  const pages: Entry[] = responses.flatMap((data, i) =>
    data.fields ? [{ url: urls[i], data }] : [],
  )
  if (!pages.length) return { reason: 'needs_input' } as const
  if (!confirmed) {
    const first = pages[0].data
    const related = [...new Set([...supplied, ...(first.links ?? [])])].slice(0, 2)
    const matches = await Promise.all(related.map(page))
    for (const [i, data] of matches.entries()) {
      if (data.fields && equivalent(first, data)) pages.push({ url: related[i], data })
      else if (supplied.includes(related[i])) return { reason: 'check_facts' } as const
    }
  }
  const combined = combine(pages, confirmed?.day)
  if (!combined) return { reason: 'check_facts' } as const
  return { combined, sources: confirmed?.urls ?? pages.map((p) => p.url) }
}

export async function importEvent(
  url: string,
  extra: Supplement | undefined,
  events: Listing[],
  now: number,
  read = loadPage,
  options: Options = {},
): Promise<Review> {
  if (cityFeed(url)) return { reason: 'city_paused' }
  // A direct API request with text or edited fields must not turn a private
  // invitation into a public source. Announcements have a separate, URL-free path.
  if (isLumaLink(url) && extra && !('links' in extra)) {
    const html = await read(url).catch(() => null)
    if (!html) return { reason: 'needs_input' }
    const page = extractPage(html, url)
    if (page.reason === 'luma_restricted' || page.reason === 'check_facts')
      return { reason: page.reason }
  }
  const { group, previous, enrich = providerClient() } = options
  let content: Extracted
  let sources = [url]
  let deadlineURL: string | undefined
  if (extra && 'details' in extra) {
    const review = prepare(url, { fields: extra.details, body: '' }, 'details', events, now)
    const draft = review.draft
    if (!draft) return review
    const slot = draft.slots[0]
    if (group && dayKey(slot.start) !== group.day) return { reason: 'check_facts' }
    const original = previous?.source === url ? previous : null
    if (
      original &&
      dayKey(slot.start) === dayKey(original.slots[0].start) &&
      titleKey(original.title) === titleKey(draft.title)
    ) {
      draft.sources = original.sources
      if (slot.due && original.slots[0].due === slot.due)
        slot.due_source = original.slots[0].due_source ?? url
      if (
        original.title === draft.title &&
        original.venue === draft.venue &&
        original.organizer === draft.organizer
      ) {
        Object.assign(draft, {
          tags: original.tags,
          summary: original.summary,
          topic: original.topic,
          type: original.type,
          method: original.method,
        })
      }
    }
    return review
  }
  const post = extra && 'post' in extra ? extra : undefined
  if (post) content = isCalendar(post.post) ? extractCalendar(post.post) : extractPost(post.post)
  else {
    if (assistedSource(url)) return { reason: 'needs_input' }
    const result = await readSources(url, read, group, extra && 'links' in extra ? extra.links : [])
    if (!result.combined) {
      const today = dayKey(new Date(now).toISOString())
      const choices = 'choices' in result ? result.choices : undefined
      const upcoming = choices?.filter((c) => c.day >= today).slice(0, 20)
      return { reason: result.reason, ...(upcoming?.length ? { choices: upcoming } : {}) }
    }
    content = result.combined
    sources = result.sources
    deadlineURL = result.combined.deadline
  }
  if (!content.fields) return { reason: content.reason }
  const f = content.fields
  const provenance = post ? 'post' : 'web'
  const quick = prepare(url, content, provenance, events, now)
  if (quick.reason === 'possible_match' || quick.reason === 'check_facts') return quick
  const known = events.find((e) => sources.some((s) => hasSource(e, s)))
  if (known)
    return {
      reason: 'possible_match',
      candidates: [{ id: known.id, title: known.title, reason: 'Shared event source' }],
    }
  const ai =
    (!post || post.allowAI) && content.body
      ? await enrich([f.title, f.venue, f.city, f.organizer, content.body].join('\n'))
      : null
  if (ai) {
    const { facts } = ai
    f.title ||= facts.title
    if (!content.cityOnly) {
      f.city ||= facts.city
      f.venue ||= facts.venue
    }
    f.organizer ||= facts.organizer
    if (!f.start && facts.when) {
      const timed = extractPost(facts.when, f.title)
      if (
        timed.fields?.start &&
        !/deadline|apply|register|doors|einlass|anmeld|close/i.test(facts.when)
      ) {
        f.start = timed.fields.start
        f.end = timed.fields.end
      }
    }
  }
  const result = prepare(url, content, provenance, events, now)
  const draft = result.draft
  if (!draft) return result
  if (group && dayKey(draft.slots[0].start) !== group.day) return { reason: 'check_facts' }
  if (sources.length > 1) draft.sources = [...new Set([url, ...sources])]
  if (deadlineURL && draft.slots[0].due) draft.slots[0].due_source = deadlineURL
  if (ai && !result.reason) {
    const { facts, method } = ai
    draft.method = method
    draft.summary = facts.summary
    draft.type = facts.format
    draft.topic = facts.topic
    draft.tags = [...new Set([facts.topic, facts.format, ...facts.tags, ...draft.tags])]
      .filter((t) => !['Other', 'Event'].includes(t))
      .slice(0, 5)
  }
  return result
}
