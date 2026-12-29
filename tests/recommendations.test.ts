import assert from 'node:assert/strict'
import test from 'node:test'
import { eventCities } from '../lib/discovery'
import { listingEvents, topicListings } from '../lib/listings'
import { emptyFilters, locationOptions, search, type Flags, type Listing } from '../lib/model'
import { interestNames, rankFeed } from '../lib/recommendations'
import { samples } from '../lib/samples'

const now = Date.parse('2027-01-10T12:00:00Z')
const { events } = samples(now)
const [lab, hack, pitch, concert, stream, robotics] = events
const candidates = (items: Listing[], city = 'All') => search(items, { ...emptyFilters, city }, now)
const prefs = { interests: ['Sports'], flags: {}, city: '' }
const id = (event: Listing) => event.slots[0].id

test('locations come from upcoming events, including online events, independent of the pilot city', () => {
  const abroad = { ...concert, city: 'Zürich' }
  const cancelled = {
    ...lab,
    city: 'Paris',
    slots: [{ ...lab.slots[0], status: 'cancelled' as const }],
  }
  const past = {
    ...robotics,
    city: 'Rome',
    slots: [{ ...robotics.slots[0], end: '2024-01-01T00:00:00Z' }],
  }
  const virtual = { ...stream, city: 'London', venue: 'Virtual' }
  const catalog = [abroad, cancelled, past, virtual, hack, { ...pitch, city: 'Wien' }]
  const places = locationOptions(candidates(catalog))
  assert.equal(places.length, 3)
  assert.ok(places.includes('Online') && places.includes('Zürich'))
  assert.equal(candidates(catalog, ' ZURICH ')[0].event, abroad)
  assert.equal(candidates(catalog, 'London').length, 0)
  assert.equal(candidates(catalog, 'Online')[0].event, virtual)
  assert.equal(candidates(catalog, 'wien').length, 2)
  assert.equal(listingEvents(catalog, { city: 'Vienna' }, now).length, 2)
  assert.ok(!eventCities(catalog, now).includes('London'))
  assert.deepEqual(topicListings([hack, { ...lab, city: 'Vienna' }], now), [
    { topic: 'AI' },
    { topic: 'AI', city: 'Vienna' },
  ])
})

test('off means date order even with reactions and a profile city, Latest always uses publication time', () => {
  const choices = candidates(events)
  const user = { interests: [], city: 'Wien', flags: { [id(hack)]: { going: true } } }
  const original = structuredClone(choices)
  const discover = rankFeed(choices, events, now, user, false)
  assert.deepEqual(
    discover,
    original.map((choice) => ({ choice })),
  )
  const latest = rankFeed(choices, events, now, { ...user, interests: ['Music'] }, true)
  assert.equal(latest[0].choice.event, hack)
  assert.ok(latest.every((post) => !post.reason))
  assert.deepEqual(choices, original)
})

test('explicit interests cover synonyms and tags, profile city is a boost, never a hard filter', () => {
  assert.deepEqual(interestNames(['Technology', 'Tech', 'KI', 'AI', 'UX']), [
    'Technology',
    'AI',
    'UX',
  ])
  const tagged = { ...pitch, tags: ['#Cybernetics'] }
  const choices = candidates([lab, hack, tagged])
  const local = rankFeed(choices, events, now, { ...prefs, city: 'Wien' }, false)
  assert.equal(local.length, 3)
  assert.deepEqual(local[0].reason, { kind: 'local', value: 'Vienna' })
  const ranked = rankFeed(choices, events, now, { ...prefs, interests: ['Cybernetics'] }, false)
  assert.equal(ranked[0].choice.event, tagged)
  assert.equal(ranked[0].reason?.kind, 'interest')
  const tech = rankFeed(
    candidates(events),
    events,
    now,
    { ...prefs, interests: ['Technology'] },
    false,
  )
  assert.equal(tech[0].choice.event, stream)
})

test('affinity uses all sessions once, with Going stronger than Save and Save stronger than Like', () => {
  const reference = { ...lab, topic: 'Learning', type: 'Lecture', tags: ['Vision', 'Vision'] }
  const match = { ...concert, tags: ['vision'] }
  const plain = { ...pitch, slots: concert.slots, published: concert.published, city: 'Salzburg' }
  const choices = candidates([plain, match])
  const first = (flags: Flags, city: string) =>
    rankFeed(choices, [reference], now, { ...prefs, flags, city }, false)[0]
  const like = { [id(lab)]: { like: true } }
  assert.equal(first(like, '').reason?.kind, 'tag')
  const all = {
    [id(lab)]: { like: true, save: true, going: true },
    [lab.slots[1].id]: { going: true },
  }
  assert.equal(first(all, 'Salzburg').choice.event, plain)
  assert.equal(first({ [id(lab)]: { like: false } }, '').choice.event, plain)
  const tracks = [lab, pitch, concert]
  const targets = [hack, stream, robotics].map((event, i) => ({
    ...event,
    topic: tracks[i].topic,
    type: 'Panel',
    slots: [{ ...robotics.slots[0], id: id(event) }],
    published: robotics.published,
  }))
  const signals = tracks.map((seed) => ({ ...seed, type: 'Talk' }))
  const flags = {
    [id(lab)]: { like: true },
    [id(pitch)]: { save: true },
    [id(concert)]: { going: true },
  }
  const ranked = rankFeed(candidates(targets), signals, now, { ...prefs, flags }, false)
  assert.deepEqual(
    ranked.map((item) => item.choice.event.topic),
    ['Music', 'Startups', 'AI'],
  )
})

test('upcoming deadlines, expired deadlines and existing plans affect priority without hiding events', () => {
  const ai = { ...prefs, interests: ['AI'] }
  const closed = { ...lab, slots: [{ ...lab.slots[0], due: '2027-01-09T12:00:00Z' }] }
  const choices = candidates([closed, hack, robotics])
  const ranked = rankFeed(choices, events, now, ai, false)
  assert.deepEqual(
    ranked.map((p) => p.choice.event),
    [hack, robotics, closed],
  )
  const planned = rankFeed(
    choices,
    events,
    now,
    { ...ai, flags: { [id(hack)]: { going: true } } },
    false,
  )
  assert.equal(planned[0].choice.event, robotics)
  assert.equal(planned.length, choices.length)
})

test('past participation in a series is a positive signal for its next session', () => {
  const old = { ...lab.slots[0], start: '2026-12-01T14:00:00Z', end: '2026-12-01T16:00:00Z' }
  const series = { ...lab, slots: [old, lab.slots[1]] }
  const catalog = [series, pitch]
  const profile = { ...prefs, flags: { [old.id]: { going: true } } }
  const ranked = rankFeed(candidates(catalog), catalog, now, profile, false)
  assert.equal(ranked[0].choice.slot.id, lab.slots[1].id)
  assert.equal(ranked[0].reason?.kind, 'topic')
})

test('contributors diversify near ties, with explanations based on public author IDs only', () => {
  const a = { ...concert, author_key: 'member-a' }
  const b = { ...pitch, author_key: 'member-a', published: a.published, slots: a.slots }
  const c = { ...stream, author_key: 'member-b', published: a.published, slots: a.slots }
  const ranked = rankFeed(candidates([a, b, c]), events, now, prefs, false)
  assert.deepEqual(
    ranked.map((p) => p.choice.event),
    [a, c, b],
  )
  const seed = { ...lab, author_key: 'member-a' }
  const personal = rankFeed(
    candidates([c, a]),
    [seed],
    now,
    { ...prefs, flags: { [id(lab)]: { save: true } } },
    false,
  )
  assert.equal(personal[0].reason?.kind, 'author')
  assert.equal(personal[0].choice.event, a)
})
