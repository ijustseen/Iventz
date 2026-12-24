import test from 'node:test'
import assert from 'node:assert/strict'
import { singleEvent } from '../lib/catalog'
import { eventPath, sessionId } from '../lib/discovery'
import { listingKey, postListing } from '../lib/listings'
import { samples } from '../lib/samples'
import { otherPlans, upcoming } from '../lib/schedule'
import { createClient } from '@supabase/supabase-js'

const now = Date.parse('2027-01-03T08:00:00Z')
const { events } = samples(now)
const [lab, hackathon] = events
const signal = new AbortController().signal

test('a permanent link keeps sibling dates and old event IDs still resolve', async () => {
  const slug = eventPath({ event: lab, slot: lab.slots[1] }).split('/').pop()!
  assert.equal(sessionId(slug), lab.slots[1].id)
  assert.deepEqual(await singleEvent({ slug }, now), lab)
  assert.deepEqual(await singleEvent({ event: lab.id }, now), lab)
  assert.equal(await singleEvent({ slug: 'broken' }, now), undefined)
  assert.equal(await singleEvent({ event: 'invalid' }, now), undefined)
  assert.equal(await singleEvent({ slug: 'other-' + lab.id }, now), undefined)
})

test('direct links can return only to the post city or topic', () => {
  for (const scope of [
    { city: lab.city },
    { topic: lab.topic },
    { topic: lab.topic, city: lab.city },
  ])
    assert.deepEqual(postListing(lab, listingKey(scope)), scope)
  for (const key of [null, '//example.com', 'topic/ai/in/vienna', 'linz/../admin', 'topic/all'])
    assert.equal(postListing(lab, key), undefined)
})

const mock = (data: unknown, inspect: (url: URL) => void) =>
  createClient('https://example.org', 'test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input) => {
        inspect(new URL(String(input)))
        return Response.json(data)
      },
    },
  })

test('the private sidebar requests only other saved and attending dates', async () => {
  const requested: URL[] = []
  const db = mock([hackathon], (url) => requested.push(url))
  const flags = {
    [lab.slots[0].id]: { save: true },
    [lab.slots[1].id]: { going: true },
    [events[2].slots[0].id]: { like: true },
  }
  assert.deepEqual(await otherPlans(db, lab, flags, signal), [])
  assert.equal(requested.length, 0)
  const id = hackathon.slots[0].id
  const dates = await otherPlans(db, lab, { ...flags, [id]: { going: true } }, signal)
  assert.deepEqual(dates, [hackathon])
  assert.equal(requested.length, 1)
  assert.equal(requested[0].searchParams.get('slots.id'), 'in.(' + id + ')')
})

test('the guest agenda keeps this month and stops after three distinct upcoming events', async () => {
  const requests: URL[] = []
  const db = mock(
    [lab, events[2], events[3], events[4], hackathon]
      .flatMap((event) => event.slots.map((slot) => ({ ...slot, event })))
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    (url) => requests.push(url),
  )
  const dates = await upcoming(db, now, signal)
  assert.equal(dates.length, 4)
  assert.equal(dates[0].slots.length, 1)
  assert.ok(!dates.some((item) => item.id === hackathon.id))
  assert.equal(requests[0].searchParams.get('status'), 'eq.scheduled')
  assert.equal(requests[0].searchParams.get('event.origin'), 'eq.community')
})
