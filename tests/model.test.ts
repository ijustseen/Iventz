import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyFilters,
  eventSchema,
  plans,
  publicLink,
  search,
  dayKey,
  clock,
  shift,
  monthStart,
} from '../lib/model'
import { samples } from '../lib/samples'

const now = Date.parse('2027-03-26T11:00:00Z')
const { events } = samples(now)
const [cv, hack] = events
const a = cv.slots[0],
  b = hack.slots[0]
test('Vienna times survive DST, month and year boundaries', () => {
  eventSchema.array().parse(events)
  assert.equal(clock(a.start), '17:30')
  assert.equal(dayKey(a.start), '2027-03-28')
  assert.equal(shift('2027-12-31', 1), '2028-01-01')
  assert.equal(monthStart('2027-12-31', 1), '2028-01-01')
})
test('deadline and start dates select independently, before grouping', () => {
  const due = { ...emptyFilters, deadline: '2027-03-26', dueBy: '2027-03-29' }
  assert.equal(search(events, { ...due, q: 'hackathon' }, now)[0].slot.id, b.id)
  assert.equal(search(events, { ...due, q: 'hackathon', until: '2027-03-31' }, now).length, 0)
  assert.equal(
    search(events, { ...emptyFilters, q: 'vision', date: '2027-04-01' }, now)[0].slot.id,
    cv.slots[1].id,
  )
  assert.equal(
    search(events, { ...emptyFilters, topic: 'AI', city: 'Vienna', free: true }, now).length,
    1,
  )
  assert.equal(
    search(events, { ...emptyFilters, city: 'Online' }, now)[0].event.title,
    'Open Source Night',
  )
})
test('private calendar derives plans from current session dates', () => {
  assert.deepEqual(plans(events, { [a.id]: { like: true } }), [])
  const marks = { [b.id]: { going: true, save: true } }
  assert.deepEqual(
    plans(events, marks).map((r) => r.kind),
    ['deadline', 'going'],
  )
  assert.deepEqual(
    plans(events, { [b.id]: { save: true } }).map((r) => r.kind),
    ['deadline', 'saved'],
  )
  const moved = { ...hack, slots: [{ ...b, due: '2027-03-30T19:00:00Z' }] }
  assert.equal(plans([moved], marks)[0].date, moved.slots[0].due)
  assert.deepEqual(
    plans([{ ...hack, slots: [{ ...b, status: 'cancelled' }] }], marks).map((r) => r.kind),
    ['cancelled'],
  )
})
test('only overlapping attending intervals conflict', () => {
  const flags = { [a.id]: { going: true }, [b.id]: { going: true } }
  const check = (start: string) =>
    plans([cv, { ...hack, slots: [{ ...b, start }] }], flags).filter((x) => x.conflict).length
  assert.equal(check(a.start), 2)
  assert.equal(check(a.end!), 0)
})
test('strip trackers without collapsing sessions or accepting private links', () => {
  const link = 'https://www.linztermine.at/event/123'
  assert.equal(publicLink(link + '?utm_source=mail'), link)
  assert.equal(publicLink(link + '?session=3'), link + '?session=3')
  for (const url of [
    'not a url',
    'file:///tmp',
    'http://example.org/',
    'https://127.0.0.1/',
    'https://abc@site.org',
    link + '?access_token=bad',
  ])
    assert.equal(publicLink(url), null)
})
