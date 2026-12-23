import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  PathnameContext,
  SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import { load } from 'cheerio'
import Iventz from '../components/iventz'
import { samples } from '../lib/samples'
import { eventImagePath, eventPath, eventSchemaData } from '../lib/discovery'
import {
  listingAt,
  listingByKey,
  listingKey,
  listingEvents,
  listingPath,
  minListing,
  relatedListings,
  topicListings,
} from '../lib/listings'
import { returnPath } from '../lib/auth'
import { eventCard, fit, homeCard, listingCard } from '../lib/og'
import { listingMetadata, noIndex, origin, sitemapEntries } from '../lib/seo'
import type { Listing } from '../lib/model'

const now = Date.parse('2027-01-10T12:00:00Z')
const events: Listing[] = samples(now).events.map((event) => ({
  ...event,
  origin: 'community',
  source: 'https://example.com/event',
}))
const [lab, hack, , , online] = events
const choice = { event: lab, slot: lab.slots[0] }

function render(path: string) {
  return load(
    renderToStaticMarkup(
      createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams() },
        createElement(
          PathnameContext.Provider,
          { value: path },
          createElement(Iventz, { events, activity: {}, now, siteOrigin: origin }),
        ),
      ),
    ),
  )
}

test('Event markup carries every property Google requires or recommends when the fact is known', () => {
  const data = eventSchemaData(choice, origin)!
  // https://developers.google.com/search/docs/appearance/structured-data/event
  for (const key of ['name', 'startDate', 'location'] as const) assert.ok(data[key], key)
  for (const key of [
    'description',
    'endDate',
    'eventStatus',
    'image',
    'offers',
    'organizer',
  ] as const)
    assert.ok(data[key], key)
  assert.match(data.startDate, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/)
  assert.equal(data.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode')
  assert.deepEqual(data.location, {
    '@type': 'Place',
    name: 'JKU',
    address: { '@type': 'PostalAddress', addressLocality: 'Linz', addressCountry: 'AT' },
  })
  assert.deepEqual(data.image, [origin + eventImagePath(choice)])
  assert.deepEqual(data.offers, {
    '@type': 'Offer',
    url: lab.source,
    price: 0,
    priceCurrency: 'EUR',
  })
  assert.equal(data.isAccessibleForFree, true)
  assert.deepEqual(data.organizer, { '@type': 'Organization', name: lab.organizer })
})

test('Event markup never guesses: unknown price, ticket availability, foreign city, online', () => {
  const unpriced = eventSchemaData({ ...choice, event: { ...lab, price: null } }, origin)!
  assert.equal(unpriced.offers, undefined)
  assert.doesNotMatch(JSON.stringify(eventSchemaData(choice, origin)), /availability/)
  const abroad = eventSchemaData({ ...choice, event: { ...lab, city: 'Munich' } }, origin)!
  assert.deepEqual(abroad.location.address, {
    '@type': 'PostalAddress',
    addressLocality: 'Munich',
    addressCountry: undefined,
  })
  const stream = eventSchemaData({ event: online, slot: online.slots[0] }, origin)!
  assert.equal(stream.eventAttendanceMode, 'https://schema.org/OnlineEventAttendanceMode')
  assert.deepEqual(stream.location, { '@type': 'VirtualLocation', url: online.source })
  for (const venue of ['TBA', ''])
    assert.equal(eventSchemaData({ ...choice, event: { ...lab, venue } }, origin), null)
})

test('topic pages exist only with enough upcoming events and are linked, canonical and in the sitemap', () => {
  const paths = topicListings(events, now).map(listingPath)
  assert.deepEqual(paths, ['/events/topic/ai', '/events/topic/ai/in/linz'])
  for (const scope of topicListings(events, now))
    assert.ok(listingEvents(events, scope, now).length >= minListing)
  for (const path of ['/events/topic/music', '/events/topic/ai/in/vienna', '/events/topic/other'])
    assert.equal(listingAt(events, now, path), undefined)
  assert.equal(
    listingAt(
      [
        { ...lab, topic: 'Other' },
        { ...hack, topic: 'Other' },
      ],
      now,
      '/events/topic/other',
    ),
    undefined,
  )

  const urls = sitemapEntries(events, now).map((entry) => entry.url)
  for (const path of paths) assert.ok(urls.includes(origin + path))
  assert.equal(new Set(urls).size, urls.length)
  const expired = events.map((event) => ({
    ...event,
    slots: event.slots.map((slot) => ({ ...slot, status: 'cancelled' as const })),
  }))
  assert.ok(!sitemapEntries(expired, now).some((entry) => entry.url.includes('/topic/')))
  assert.ok(!sitemapEntries(samples(now).events, now).some((e) => e.url.includes('/topic/')))

  const scope = listingAt(events, now, '/events/topic/ai/in/linz')!
  const meta = listingMetadata(scope, events, now)
  assert.equal(meta.title, 'Upcoming AI events in Linz · Iventz')
  assert.equal(meta.alternates?.canonical, origin + '/events/topic/ai/in/linz')
  assert.notDeepEqual(meta.robots, { index: true, follow: true }) // tests run without a database
  assert.deepEqual(meta.robots, noIndex)
  assert.match(String(meta.description), /Computer Vision Lab and Robotics Open Lab/)
  assert.deepEqual(relatedListings(events, scope, now).map(listingPath), [
    '/events/in/linz',
    '/events/topic/ai',
  ])
  assert.deepEqual(relatedListings(events, { city: 'Linz' }, now).map(listingPath), [
    '/events/topic/ai/in/linz',
  ])
})

test('a topic page renders its own heading, results, links and list markup without JavaScript', () => {
  const page = render('/events/topic/ai/in/linz')
  assert.equal(page('h1').text(), 'AI events in Linz')
  assert.match(page('.listing-intro').text(), /^2 upcoming AI events in Linz\./)
  assert.equal(page('a.result-open').length, 2)
  assert.ok(!page('main').text().includes(hack.title))
  assert.equal(page('.listing-links a[href="/events/topic/ai"]').text(), 'AI events')
  const data = JSON.parse(page('script[type="application/ld+json"]').text())
  assert.equal(data['@type'], 'CollectionPage')
  assert.equal(data.url, origin + '/events/topic/ai/in/linz')
  assert.deepEqual(
    data.mainEntity.itemListElement.map((item: { url: string }) => item.url),
    [
      origin + eventPath(choice),
      origin + eventPath({ event: events[5], slot: events[5].slots[0] }),
    ],
  )
  assert.equal(render('/events/topic/ai')('h1').text(), 'AI events')
  const streams = events.map((event) => ({ ...event, city: 'Online' }))
  const feed = load(
    renderToStaticMarkup(
      createElement(
        SearchParamsContext.Provider,
        { value: new URLSearchParams() },
        createElement(
          PathnameContext.Provider,
          { value: '/' },
          createElement(Iventz, { events: streams, activity: {}, now }),
        ),
      ),
    ),
  )
  assert.equal(feed('.city-links a[href="/events/topic/ai"]').length, 1)
  assert.equal(render('/')('a[href="/events/topic/ai"]').length, 1)
  assert.equal(render('/events/in/linz')('a[href="/events/topic/ai/in/linz"]').length, 1)
})

test('sign-in and the Back button return a visitor to the topic list', () => {
  for (const path of ['/events/topic/ai', '/events/topic/ai/in/linz'])
    assert.equal(returnPath(path + '?code=secret'), path)
  for (const path of ['/events/topic/ai/in', '/events/topic/ai/../in/linz', '/events/topic/a/b/c'])
    assert.equal(returnPath(path), '/')
  for (const scope of [{ city: 'Linz' }, { topic: 'AI' }, { topic: 'AI', city: 'Linz' }])
    assert.deepEqual(listingByKey(events, now, listingKey(scope)), scope)
  assert.equal(listingKey({ city: 'Linz' }), 'linz')
  const local = events.map((event) => ({ ...event, topic: 'Музыка' }))
  const key = listingKey({ topic: 'Музыка', city: 'Linz' })
  assert.equal(key, 'topic/музыка/in/linz')
  const query = new URLSearchParams('from=' + encodeURIComponent(key))
  assert.deepEqual(listingByKey(local, now, query.get('from')), { topic: 'Музыка', city: 'Linz' })
  for (const key of ['topic/music', 'graz', '', null])
    assert.equal(listingByKey(events, now, key), undefined)
})

test('share pictures show public facts only and keep long text inside the frame', () => {
  const card = eventCard(events, eventPath(choice).split('/').pop()!)!
  assert.equal(card.title, lab.title)
  assert.equal(card.label, 'AI · Workshop')
  assert.match(card.facts[0], /Vienna time · JKU, Linz$/)
  assert.equal(card.facts[1], 'Campus AI Club · Free')
  assert.doesNotMatch(JSON.stringify(card), new RegExp(lab.author + '|' + lab.note.slice(0, 20)))
  assert.equal(eventCard(events, 'missing'), undefined)
  const list = listingCard(events, now, '/events/topic/ai')!
  assert.deepEqual([list.label, list.title], ['3 upcoming events', 'AI events'])
  assert.equal(listingCard(events, now, '/events/topic/music'), undefined)
  assert.equal(fit('  a \n b ', 10), 'a b')
  assert.equal(fit('x'.repeat(100), 20).length, 20)
  assert.ok(homeCard.title)
})
