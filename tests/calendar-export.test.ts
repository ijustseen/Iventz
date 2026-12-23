import { storageSchema } from './storage-schema'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { GET as eventRoute } from '../app/events/[slug]/event.ics/route'
import { GET as feedRoute } from '../app/calendar/[file]/route'
import { eventPath } from '../lib/discovery'
import {
  calendarFile,
  eventFile,
  eventFilePath,
  feedToken,
  plansFile,
  subscribeLinks,
} from '../lib/ics'
import { eventSchema, plans, type Flags, type Listing } from '../lib/model'
import { samples } from '../lib/samples'

const now = Date.parse('2027-01-10T12:00:00Z')
const origin = 'https://events.example'
const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const unfold = (file: string) => file.replace(/\r\n /g, '')
const blocks = (file: string) =>
  unfold(file)
    .split('BEGIN:VEVENT')
    .slice(1)
    .map((block) => block.split('END:VEVENT')[0])

function listing(patch: Partial<Listing> = {}): Listing {
  return {
    id: id(1),
    title: 'Robots, AI; and “Füße” \\ night',
    topic: 'AI',
    type: 'Workshop',
    venue: 'JKU, Science Park 3',
    city: 'Linz',
    price: 0,
    summary: 'First line\r\nSecond line',
    organizer: 'Campus AI Club',
    author: 'Mira',
    note: '',
    published: '2027-01-01T10:00:00+00:00',
    source: 'https://example.org/robots',
    origin: 'community',
    cover: 0,
    slots: [
      {
        id: id(11),
        // 18:00–20:00 in Vienna during summer time, deadline in winter time.
        start: '2027-07-01T16:00:00+00:00',
        end: '2027-07-01T18:00:00+00:00',
        due: '2027-03-10T17:00:00+00:00',
        kind: 'application',
        status: 'scheduled',
      },
    ],
    ...patch,
  }
}

test('a single date becomes a valid iCalendar file in UTC with escaped text', () => {
  const event = listing()
  const file = eventFile({ event, slot: event.slots[0] }, origin, now)
  assert.ok(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:'))
  assert.ok(file.endsWith('END:VCALENDAR\r\n'))
  assert.doesNotMatch(file, /[^\r]\n/)
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line)
  assert.doesNotMatch(file, /\uFFFD/)
  const [deadline, visit] = blocks(file)
  assert.match(visit, /\r\nUID:00000000-0000-4000-8000-000000000011@iventz\r\n/)
  assert.match(visit, /\r\nDTSTART:20270701T160000Z\r\nDTEND:20270701T180000Z\r\n/)
  assert.match(visit, /\r\nSUMMARY:Robots\\, AI\\; and “Füße” \\\\ night\r\n/)
  assert.match(visit, /\r\nLOCATION:JKU\\, Science Park 3\\, Linz\r\n/)
  assert.match(visit, /\r\nDESCRIPTION:First line\\nSecond line\\n\\nOrganizer: Campus AI Club/)
  assert.match(visit, /\r\nSTATUS:CONFIRMED\r\nTRANSP:OPAQUE\r\n/)
  assert.ok(visit.includes('\r\nURL:' + origin + eventPath({ event, slot: event.slots[0] })))
  assert.match(deadline, /\r\nUID:00000000-0000-4000-8000-000000000011-deadline@iventz\r\n/)
  assert.match(deadline, /\r\nDTSTART:20270310T170000Z\r\nSUMMARY:Apply by: Robots/)
  assert.doesNotMatch(deadline, /DTEND|LOCATION/)
  assert.match(deadline, /TRANSP:TRANSPARENT/)
  assert.equal(
    eventFilePath({ event, slot: event.slots[0] }),
    eventPath({ event, slot: event.slots[0] }) + '/event.ics',
  )
})

test('past deadlines, unknown ends and cancellations are exported honestly', () => {
  const open = listing()
  const slot = { ...open.slots[0], end: null, due_label: 'Early bird ends' }
  const later = Date.parse('2027-03-11T00:00:00Z')
  const file = eventFile({ event: open, slot }, origin, later)
  assert.equal(blocks(file).length, 1)
  assert.doesNotMatch(file, /DTEND/)
  assert.match(eventFile({ event: open, slot }, origin, now), /SUMMARY:Early bird ends: Robots/)
  const cancelled = eventFile({ event: open, slot: { ...slot, status: 'cancelled' } }, origin, now)
  assert.equal(blocks(cancelled).length, 1)
  assert.match(
    unfold(cancelled),
    /SUMMARY:Cancelled: Robots[^\r]*\r\n[^]*STATUS:CANCELLED\r\nTRANSP:TRANSPARENT/,
  )
})

test('the personal file matches My calendar and drops old history', () => {
  const second = {
    ...listing().slots[0],
    id: id(12),
    start: '2027-07-08T16:00:00+00:00',
    end: null,
  }
  const old = listing({
    id: id(2),
    title: 'Long ago',
    source: 'https://example.org/old',
    slots: [
      {
        id: id(21),
        start: '2026-06-01T16:00:00+00:00',
        end: null,
        due: null,
        kind: null,
        status: 'scheduled',
      },
    ],
  })
  const events = [listing({ slots: [listing().slots[0], second] }), old]
  const flags: Flags = {
    [id(11)]: { going: true, save: true },
    [id(12)]: { save: true },
    [id(21)]: { going: true },
  }
  const file = unfold(plansFile(events, flags, origin, now))
  const entries = blocks(file)
  // One shared deadline, one plan and one saved date. The 2026 visit is gone.
  assert.equal(entries.length, 3)
  // A deadline ages from its own date, not from the session it belongs to.
  const later = blocks(plansFile(events, flags, origin, Date.parse('2027-06-20T12:00:00Z')))
  assert.deepEqual(
    later.map((b) => /UID:(.+)\r/.exec(b)![1]),
    [id(11) + '@iventz', id(12) + '@iventz'],
  )
  assert.equal(new Set(entries.map((e) => /UID:(.+)\r/.exec(e)![1])).size, 3)
  assert.match(file, /X-WR-CALNAME:Iventz plans\r\n/)
  assert.match(file, /SUMMARY:Saved: Robots[^\r]*\r\n[^]*?STATUS:TENTATIVE\r\nTRANSP:TRANSPARENT/)
  assert.doesNotMatch(file, /Long ago/)
  assert.equal(blocks(calendarFile(plans(events, flags), origin, now)).length, 4)
})

test('subscription links use the secret address without leaking it elsewhere', () => {
  const token = 'ab'.repeat(32)
  assert.ok(feedToken.test(token))
  assert.ok(!feedToken.test(token + '0') && !feedToken.test(token.toUpperCase()))
  const links = subscribeLinks(origin + '/calendar/' + token + '.ics')
  assert.equal(links.webcal, 'webcal://events.example/calendar/' + token + '.ics')
  assert.equal(new URL(links.google).searchParams.get('cid'), links.webcal)
  assert.equal(new URL(links.outlook).searchParams.get('url'), links.url)
})

test('demo mode serves a sample date and has no subscription feed', async () => {
  const { events } = samples(Date.now())
  const choice = { event: events[1], slot: events[1].slots[0] }
  const path = eventFilePath(choice)
  const slug = decodeURIComponent(path.split('/')[2])
  const response = await eventRoute(new Request('http://127.0.0.1:3107' + path), {
    params: Promise.resolve({ slug }),
  })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'text/calendar; charset=utf-8')
  assert.match(response.headers.get('cache-control')!, /no-store/)
  const file = unfold(await response.text())
  assert.equal(blocks(file).length, 2)
  assert.match(file, /SUMMARY:AI Builders Hackathon\r\n/)
  assert.match(file, /SUMMARY:Apply by: AI Builders Hackathon\r\n/)
  assert.ok(file.includes('URL:http://127.0.0.1:3107/events/ai-builders-hackathon-'))
  const missing = await eventRoute(new Request('http://127.0.0.1:3107/events/none/event.ics'), {
    params: Promise.resolve({ slug: 'none-' + id(999) }),
  })
  assert.equal(missing.status, 404)
  for (const file of ['ab'.repeat(32) + '.ics', 'short.ics']) {
    const feed = await feedRoute(new Request('http://127.0.0.1:3107/calendar/' + file), {
      params: Promise.resolve({ file }),
    })
    assert.equal(feed.status, 404)
  }
})

test('the feed address is private to its owner, revocable and reveals only their plans', async (t) => {
  const db = new PGlite()
  t.after(() => db.close())
  const [alice, bob, event, hidden, going, saved, liked, secret] = [1, 2, 3, 4, 5, 6, 7, 8].map(id)
  const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
  await db.exec(`create role anon; create role authenticated;
    ${storageSchema}
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.uid', true)::uuid $$;
    grant usage on schema auth to anon,authenticated;
    insert into auth.users values ('${alice}'),('${bob}');`)
  for (const file of readdirSync('supabase/migrations')
    .filter((n) => n.endsWith('.sql'))
    .sort())
    await db.exec(readFileSync('supabase/migrations/' + file, 'utf8'))
  await db.exec(`insert into events(id,title,topic,type,venue,city,author,source,origin,visible) values
    ('${event}','Lab','AI','Workshop','JKU','Linz','Mira','https://example.org/1','community',true),
    ('${hidden}','Hidden','AI','Workshop','JKU','Linz','Mira','https://example.org/2','community',false);
    insert into occurrences(id,event_id,"start","end",due,kind) values
    ('${going}','${event}','2027-07-01T16:00Z','2027-07-01T18:00Z','2027-03-10T17:00Z','application'),
    ('${saved}','${event}','2027-07-08T16:00Z',null,null,null),
    ('${liked}','${event}','2027-07-15T16:00Z',null,null,null),
    ('${secret}','${hidden}','2027-07-02T16:00Z',null,null,null);
    insert into reactions(user_id,occurrence_id,kind) values
    ('${alice}','${going}','going'),('${alice}','${going}','like'),('${alice}','${saved}','save'),
    ('${alice}','${liked}','like'),('${alice}','${secret}','going'),('${bob}','${liked}','going');
    set role authenticated; set test.uid='${alice}';`)
  await assert.rejects(
    db.exec(`insert into calendar_feeds(user_id,token) values ('${alice}','${'a'.repeat(64)}')`),
  )
  await assert.rejects(db.exec(`insert into calendar_feeds(user_id) values ('${bob}')`))
  await db.exec(`insert into calendar_feeds(user_id) values ('${alice}')`)
  await assert.rejects(db.exec(`insert into calendar_feeds(user_id) values ('${alice}')`))
  await assert.rejects(db.exec(`update calendar_feeds set token='${'a'.repeat(64)}'`))
  const [{ token }] = (await rows('select token from calendar_feeds')) as { token: string }[]
  assert.match(token, feedToken)
  await db.exec(`set test.uid='${bob}'`)
  assert.deepEqual(await rows('select * from calendar_feeds'), [])
  await db.exec(`delete from calendar_feeds; set role anon`)
  await assert.rejects(rows('select * from calendar_feeds'))
  const read = async (value: string) =>
    (await rows(`select public.calendar_feed('${value}') as feed`))[0].feed as {
      events: unknown
      flags: Flags
    } | null
  assert.equal(await read('a'.repeat(64)), null)
  assert.equal(await read('not-a-token'), null)
  const feed = (await read(token))!
  assert.doesNotMatch(
    JSON.stringify(feed),
    new RegExp([alice, bob, hidden, secret, liked].join('|')),
  )
  assert.deepEqual(feed.flags, { [going]: { going: true }, [saved]: { save: true } })
  const events = eventSchema.array().parse(feed.events)
  assert.deepEqual(
    events.map((e) => e.slots.map((s) => s.id)),
    [[going, saved]],
  )
  const file = unfold(plansFile(events, feed.flags, origin, now))
  assert.deepEqual(
    blocks(file).map((b) => /SUMMARY:(.+)\r/.exec(b)![1]),
    ['Apply by: Lab', 'Lab', 'Saved: Lab'],
  )
  // Replacing the row changes the address. Removing it turns the feed off.
  await db.exec(`reset role; set role authenticated; set test.uid='${alice}';
    delete from calendar_feeds where user_id='${alice}'`)
  const [{ first }] = (await rows('select replace_calendar_feed() as first')) as { first: string }[]
  const [next] = (await rows('select replace_calendar_feed() as token')) as { token: string }[]
  assert.match(next.token, feedToken)
  assert.equal(new Set([token, first, next.token]).size, 3)
  assert.deepEqual(await rows('select token from calendar_feeds'), [next])
  await db.exec('set role anon')
  await assert.rejects(rows('select replace_calendar_feed()'))
  assert.equal(await read(first), null)
  assert.equal(await read(token), null)
  assert.ok(await read(next.token))
  await db.exec(`reset role; delete from auth.users where id='${alice}'; set role anon`)
  assert.equal(await read(next.token), null)
})
