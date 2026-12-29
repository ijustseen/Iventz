import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  assistedSource,
  publicLink,
  hasSource,
  needsPublicLink,
  canRecheckLuma,
  type Submission,
} from '../lib/model'
import { extractCalendar, extractPage } from '../lib/import/extract'
import { calendarEvents, calendarExcerpt, splitPlace } from '../lib/import/ical'
import { expectedType, loadPage } from '../lib/import/page'
import { importEvent } from '../lib/import/universal'

const fixture = (name: string) =>
  readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8')
const now = Date.parse('2026-12-23T09:00:00Z')
const luma = 'https://luma.com/ccnahbgb'
const jku =
  'https://www.jku.at/news-events/events/detail/news/6-surgical-grand-round-jku-med-fakultaet/'
const enrich = async () => null
const run = (url: string, read: (url: string) => Promise<string>, extra?: { post: string }) =>
  importEvent(url, extra, [], now, read, { enrich })
const never = async (): Promise<never> => {
  throw Error('Unexpected request')
}

test('Luma event pages use the organization, exact time, address and free tickets', async () => {
  assert.equal(publicLink('https://lu.ma/ccnahbgb?tk=abc&utm_source=x'), luma)
  assert.equal(publicLink('https://www.luma.com/ccnahbgb/'), luma)
  const { draft } = await run(luma, async () => fixture('luma-event.html'))
  assert.equal(draft?.title, 'AIR Salzburg 2027 × YAIL')
  assert.equal(draft?.organizer, 'Young AI Leaders Linz')
  assert.equal(draft?.venue, 'Karolingerstraße 40')
  assert.equal(draft?.city, 'Salzburg')
  assert.equal(draft?.price, 0)
  assert.deepEqual(draft?.slots, [{ start: '2027-04-15T06:00:00Z', end: '2027-04-15T18:00:00Z' }])
})

test('Luma embedded state replaces missing JSON-LD and never exposes private events', () => {
  const html = fixture('luma-event.html').replace(
    /<script type="application\/ld[\s\S]*?<\/script>/,
    '',
  )
  const { fields } = extractPage(html, luma)
  assert.equal(fields?.start, '2027-04-15T06:00:00.000Z')
  assert.equal(fields?.venue, 'Karolingerstraße 40')
  assert.equal(fields?.organizer, 'Young AI Leaders Linz')
  assert.equal(fields?.price, 0)
  const hidden = fixture('luma-event.html').replace(
    '"visibility": "public"',
    '"visibility": "private"',
  )
  assert.deepEqual(extractPage(hidden, luma), { reason: 'luma_restricted' })
})

test('Luma inbox links lose notification identifiers and match older sources', () => {
  const tracked =
    luma +
    '?lm_api_id=notif-example&lm_medium=inbox&lm_source=notification&lm_type=event--registration-approved'
  assert.equal(publicLink(tracked), luma)
  assert.equal(publicLink(tracked + '&session=2'), luma + '?session=2')
  assert.equal(publicLink(tracked + '&access_token=secret'), null)
  assert.ok(hasSource({ source: tracked }, luma))
  assert.ok(hasSource({ source: null, sources: [tracked] }, luma))
  assert.equal(
    publicLink('https://other.org/post?lm_type=test'),
    'https://other.org/post?lm_type=test',
  )
})

test('private and noindex Luma pages never go to AI, even with a supplement', async () => {
  const html = fixture('luma-event.html')
  for (const hidden of [
    html.replace('"visibility": "public"', '"visibility": "private"'),
    html.replace('"visibility": "public"', '"visibility": "members-only"'),
    '<meta name="robots" content="noindex">' + html,
  ]) {
    for (const extra of [undefined, { post: 'AI workshop, Linz', allowAI: true }]) {
      const result = await importEvent(luma, extra, [], now, async () => hidden, { enrich: never })
      assert.equal(result.reason, 'luma_restricted')
      assert.equal(result.draft, undefined)
      assert.equal(result.fields, undefined)
    }
  }
  assert.equal((await run(luma, never)).reason, 'needs_input')
})

test('only unreadable Luma submissions offer the linkless alternative, including older checks', () => {
  const item: Submission = { id: 'example', url: luma, note: '', status: 'pending' }
  for (const reason of ['luma_restricted', 'needs_input']) {
    assert.equal(needsPublicLink({ ...item, reason }), true)
    assert.equal(canRecheckLuma({ ...item, reason }), true)
    assert.equal(needsPublicLink({ ...item, reason, url: 'https://other.org/post' }), false)
    assert.equal(needsPublicLink({ ...item, reason, status: 'published' }), false)
    assert.equal(needsPublicLink({ ...item, reason, url: null }), false)
  }
  assert.equal(canRecheckLuma({ ...item, reason: 'incomplete' }), true)
  assert.equal(needsPublicLink({ ...item, reason: 'incomplete' }), false)
  assert.equal(canRecheckLuma({ ...item, reason: 'possible_match' }), false)
})

test('a public Luma event can use a city without disclosing or guessing its venue', async () => {
  const source = fixture('luma-event.html')
  const local = await run(luma, async () =>
    source.replaceAll('"Karolingerstraße 40"', '"Salzburg"'),
  )
  assert.equal(local.draft?.city, 'Salzburg')
  assert.equal(local.draft?.venue, 'Salzburg')
  const hidden = source
    .replace(
      '"location_type": "offline"',
      '"location_type": "offline", "geo_address_visibility":"guests-only"',
    )
    .replace('"addressLocality": "Salzburg"', '"addressLocality": ""')
    .replaceAll('AIR Salzburg 2027 × YAIL', 'AI workshop – Linz')
  const draft = (await run(luma, async () => hidden)).draft
  assert.equal(draft?.city, 'Linz')
  assert.equal(draft?.venue, 'Linz')
  assert.doesNotMatch(JSON.stringify(draft), /Karolinger/)
  const missing = await run(luma, async () =>
    hidden.replaceAll('AI workshop – Linz', 'AI workshop'),
  )
  assert.equal(missing.reason, 'incomplete')
  assert.equal(missing.fields?.city, '')
  assert.equal(missing.fields?.venue, '')
  assert.ok(missing.fields?.start)
})

test('online Luma events have no join link, and incomplete JSON-LD uses event state', async () => {
  const html = fixture('luma-event.html')
    .replace('"location_type": "offline"', '"location_type": "online"')
    .replace(/"startDate": "[^"]+",/, '')
    .replace('"name": "Karolingerstraße 40"', '"name": "https://zoom.us/j/123"')
  const { draft } = await run(luma, async () => html)
  assert.equal(draft?.city, 'Online')
  assert.equal(draft?.venue, 'Online')
  assert.equal(draft?.slots[0].start, '2027-04-15T06:00:00Z')
  assert.doesNotMatch(JSON.stringify(draft), /zoom\.us|Karolinger/)
})

test('Luma prices keep euros, ignore other currencies and hide approximate addresses', () => {
  const source = fixture('luma-event.html')
  const priced = (price: string, currency: string) =>
    extractPage(
      source
        .replace('"price": 0', '"price": ' + price)
        .replace('"priceCurrency": "usd"', `"priceCurrency": "${currency}"`),
      luma,
    ).fields?.price
  assert.equal(priced('8', 'eur'), 8)
  assert.equal(priced('8', 'usd'), null)
  const vague = source.replaceAll('"Karolingerstraße 40"', '"Salzburg"')
  assert.deepEqual(
    [extractPage(vague, luma).fields?.venue, extractPage(vague, luma).fields?.city],
    ['', 'Salzburg'],
  )
})

test('calendar pages offer upcoming events without opening them', async () => {
  const calls: string[] = []
  const reader = (name: string) => async (url: string) => {
    calls.push(url)
    return fixture(name)
  }
  const board = await run('https://luma.com/youngaileaderslinz', reader('luma-calendar.html'))
  assert.equal(board.reason, 'multiple_events')
  assert.deepEqual(board.choices?.at(-1), {
    url: luma,
    title: 'AIR Salzburg 2027 × YAIL',
    day: '2027-04-15',
  })
  const list = 'https://www.jku.at/news-events/events/'
  const campus = await run(list, reader('jku-events.html'))
  assert.equal(campus.reason, 'multiple_events')
  assert.equal(campus.choices?.length, 3)
  assert.deepEqual(campus.choices?.[0], {
    url: 'https://www.jku.at/news-events/events/detail/news/das-kreative-boese/',
    title: 'DAS KREATIVE BÖSE',
    day: '2027-01-11',
  })
  assert.equal(calls.length, 2)
  const later = await importEvent(
    list,
    undefined,
    [],
    Date.parse('2027-02-01'),
    reader('jku-events.html'),
    { enrich },
  )
  assert.equal(later.choices, undefined)
})

test('choices drop unsafe, restricted and repeated links', () => {
  const event = (url: string) => ({
    '@type': 'Event',
    name: 'Meetup',
    startDate: '2027-01-15',
    url,
  })
  const html = `<script type="application/ld+json">${JSON.stringify(
    [
      'https://127.0.0.1/a',
      'javascript:alert(1)',
      'https://www.eventbrite.at/e/1',
      '/events#1',
      '/events/1',
      '/events/1',
    ].map(event),
  )}</script>`
  const page = extractPage(html, 'https://club.org/events')
  assert.deepEqual('choices' in page && page.choices, [
    { url: 'https://club.org/events/1', title: 'Meetup', day: '2027-01-15' },
  ])
})

test('JKU detail pages decode entities and split the campus address', async () => {
  const { draft } = await run(jku, async () => fixture('jku-event.html'))
  assert.equal(draft?.title, '6. Surgical Grand Round, JKU MED Fakultät')
  assert.equal(draft?.organizer, 'JKU Medizinische Fakultät')
  assert.equal(draft?.city, 'Linz')
  assert.equal(draft?.venue, 'Krankenhausstraße 5, MED Campus I, Lehrgebäude, Hörsaal 2')
  assert.equal(draft?.price, 0)
  assert.equal(draft?.slots[0].start, '2027-01-13T14:30:00Z')
  assert.equal(draft?.slots[0].end, '2027-01-13T15:30:00Z')
})

test('JKU entry details in the contact field are not an organizer', async () => {
  const organizer = async (name: string) => {
    const html = fixture('jku-event.html').replace('"JKU Medizinische Fakultät"', `"${name}"`)
    const { draft } = await run(jku, async () => html)
    assert.ok(draft)
    return { name: draft.organizer, summary: draft.summary }
  }
  const note =
    'Geöffnet jeweils eine Stunde vor Veranstaltungsbeginn / Freier Eintritt / Begrenzte Platzanzahl'
  const empty = await organizer(note)
  assert.equal(empty.name, '')
  assert.doesNotMatch(empty.summary, /hosts|Eintritt/)
  assert.equal((await organizer('Kepler Salon / Freier Eintritt')).name, 'Kepler Salon')
  for (const name of ['Institut für Physik / Institut für Chemie', 'JKU Admission Office'])
    assert.equal((await organizer(name)).name, name)
})

test('JKU calendar copy fills a broken template only on the same event path', async () => {
  const broken = fixture('jku-event.html').replace(/<script[\s\S]*?<\/script>/, '')
  const calls: string[] = []
  const other = fixture('jku-event.ics')
  const copy = other.replace(/SUMMARY:.*/, 'SUMMARY:6. Surgical Grand Round\\, JKU MED Fakultät')
  const read =
    (page: string, calendar = copy) =>
    async (url: string) => {
      calls.push(url)
      return url.endsWith('.ics') ? calendar : page
    }
  const { draft } = await run(jku, read(broken))
  assert.deepEqual(calls, [jku, jku + 'calendar.ics'])
  assert.equal(draft?.source, jku)
  assert.equal(draft?.slots[0].start, '2027-01-13T15:00:00Z')
  assert.equal(draft?.venue, 'LIT Open Innovation Center, JKU Linz')
  assert.equal((await run(jku, read(broken, other))).draft, undefined)
  calls.length = 0
  const foreign = broken.replace(
    /href="[^"]*calendar.ics"/,
    'href="https://other.org/calendar.ics"',
  )
  await run(jku, read(foreign))
  assert.deepEqual(calls, [jku])
})

test('Meetup and Eventbrite are never requested, but a member can add text or a calendar file', async () => {
  for (const link of [
    'https://www.meetup.com/ai-builders/events/300000001/',
    'https://meetu.ps/e/abc',
    'https://www.eventbrite.at/e/ai-builders-tickets-1',
  ]) {
    assert.ok(assistedSource(link))
    await assert.rejects(loadPage(link, never), /Restricted/)
    assert.deepEqual(await run(link, never), { reason: 'needs_input' })
    for (const post of [
      fixture('export-event.ics'),
      calendarExcerpt(fixture('export-event.ics'))!,
    ]) {
      const { draft } = await run(link, never, { post })
      assert.equal(draft?.source, link)
      assert.equal(draft?.provenance, 'post')
      assert.equal(draft?.title, 'AI Builders, Linz: Agents in Practice')
      assert.equal(draft?.venue, 'Tabakfabrik, Peter-Behrens-Platz 10')
      assert.equal(draft?.city, 'Linz')
      assert.equal(draft?.organizer, 'AI Builders')
      assert.equal(draft?.topic, 'AI')
      assert.deepEqual(draft?.slots, [
        { start: '2027-01-21T17:00:00Z', end: '2027-01-21T19:30:00Z' },
      ])
      assert.doesNotMatch(JSON.stringify(draft), /example\.org|Reminder/)
    }
  }
  assert.equal(assistedSource('https://meetup.com.example.org/a'), null)
})

test('iCalendar times use their zone and stay empty when the file is unclear', () => {
  const event = (lines: string) =>
    `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Talk\r\n${lines}\r\nEND:VEVENT\r\nEND:VCALENDAR`
  const start = (line: string) => calendarEvents(event(line))[0].startDate
  assert.equal(start('DTSTART:20270701T160000Z'), '2027-07-01T16:00:00Z')
  assert.equal(start('DTSTART;TZID=America/New_York:20270701T120000'), '2027-07-01T16:00:00Z')
  assert.equal(
    start('DTSTART;TZID="W. Europe Standard Time":20270701T180000'),
    '2027-07-01T16:00:00Z',
  )
  assert.equal(start('DTSTART;TZID=Unknown/Zone:20270701T180000'), '2027-07-01')
  assert.equal(start('DTSTART;TZID=Europe/Vienna:20270328T023000'), '2027-03-28')
  assert.equal(start('DTSTART:20270701T180000'), '2027-07-01T18:00:00')
  const day = extractCalendar(event('DTSTART;VALUE=DATE:20270701'))
  assert.deepEqual([day.fields?.start, day.fields && day.day], ['', '2027-07-01'])
  const lasting = event('DTSTART:20270701T160000Z\r\nDURATION:PT1H30M')
  assert.equal(calendarEvents(lasting)[0].endDate, '2027-07-01T17:30:00Z')
  const end = (start: string, duration: string) =>
    calendarEvents(event(`DTSTART${start}\r\nDURATION:${duration}`))[0].endDate
  assert.equal(end(':20270328T010000', 'PT3H'), '2027-03-28T03:00:00Z')
  assert.equal(end(':20270327T120000Z', 'P1D'), '2027-03-28T12:00:00Z')
  assert.equal(end(';TZID=Europe/Vienna:20270327T120000', 'P1D'), '2027-03-28T10:00:00Z')
  assert.equal(end(';TZID=America/New_York:20270327T120000', 'P1D'), '2027-03-28T16:00:00Z')
  const reason = (lines: string) =>
    extractCalendar(event('DTSTART:20270701T160000Z\r\n' + lines)).reason
  assert.equal(reason('RRULE:FREQ=WEEKLY'), 'multiple_events')
  assert.equal(reason('STATUS:CANCELLED'), 'check_facts')
  assert.equal(extractCalendar('BEGIN:VCALENDAR\nnonsense').reason, 'needs_input')
  assert.equal(calendarExcerpt('<html>'), null)
  assert.equal(calendarExcerpt(event('') + '\n' + event('')), null)
  assert.ok(calendarExcerpt(event('DESCRIPTION:' + 'a'.repeat(20000)))!.length <= 8000)
})

test('one-line addresses give a venue and a city only when the city is written', () => {
  assert.deepEqual(splitPlace('JKU, Altenberger Str. 69, 4040 Linz, Austria'), {
    venue: 'JKU, Altenberger Str. 69',
    city: 'Linz',
  })
  assert.deepEqual(splitPlace('Hungexpo Budapest'), { venue: 'Hungexpo Budapest', city: '' })
  assert.deepEqual(splitPlace('via Zoom'), { venue: '', city: '' })
})

test('calendar links keep the same access checks as pages', async () => {
  const feed = 'https://club.org/events.ics'
  const respond = (rules: string, location?: string) =>
    loadPage(feed, async (url, robots) =>
      robots
        ? { status: 200, body: rules }
        : url.href === feed && location
          ? { status: 302, body: '', location }
          : { status: 200, body: fixture('jku-event.ics') },
    )
  await assert.rejects(respond('User-agent: *\nDisallow: /'))
  await assert.rejects(respond('', 'https://127.0.0.1/a.ics'))
  await assert.rejects(respond('', 'https://www.meetup.com/a/events/ical/'))
  const { draft } = await run(feed, () => respond('User-agent: *\nAllow: /'))
  assert.equal(draft?.title, 'Present your Idea. Make it Stick.')
  const download = await run('https://club.org/download?event=1', async () =>
    fixture('jku-event.ics'),
  )
  assert.equal(download.draft?.slots[0].start, '2027-01-13T15:00:00Z')
  assert.equal(
    publicLink(
      'https://calendar.google.com/calendar/ical/a%40b.org/private-0123456789abcdef/basic.ics',
    ),
    null,
  )
})

test('response types match the requested resource', () => {
  const robots = new URL('https://luma.com/robots.txt')
  assert.equal(expectedType(robots, true, ''), true)
  assert.equal(expectedType(robots, true, 'text/html'), false)
  assert.equal(expectedType(new URL(luma), false, ''), false)
  assert.equal(expectedType(new URL(luma), false, 'application/json'), false)
  assert.equal(expectedType(robots, true, 'text/calendar'), false)
  assert.equal(expectedType(new URL(jku + 'calendar.ics'), false, 'text/calendar'), true)
  assert.equal(
    expectedType(new URL('https://club.org/download?id=1'), false, 'text/calendar'),
    true,
  )
})
