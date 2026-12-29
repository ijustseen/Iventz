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
import { cityPath, eventBySlug, eventPath, eventSchemaData, jsonLd } from '../lib/discovery'
import {
  cityMetadata,
  eventMetadata,
  homeMetadata,
  noIndex,
  origin,
  sitemapEntries,
} from '../lib/seo'
import { sharePost } from '../lib/share'
import { returnPath } from '../lib/auth'
import { emptyFilters, search, type Listing } from '../lib/model'

const now = Date.parse('2027-01-10T12:00:00Z')
const { events: demo } = samples(now)
const events: Listing[] = demo.map((event) => ({
  ...event,
  origin: 'community',
  source: 'https://example.com/event',
}))
const [lab, hack] = events
const first = { event: lab, slot: lab.slots[0] }
const second = { event: lab, slot: lab.slots[1] }

function render(path: string, catalog = events) {
  const html = renderToStaticMarkup(
    createElement(
      SearchParamsContext.Provider,
      { value: new URLSearchParams() },
      createElement(
        PathnameContext.Provider,
        { value: path },
        createElement(Iventz, { events: catalog, activity: {}, now, siteOrigin: origin }),
      ),
    ),
  )
  return load(html)
}

test('HTML links let a visitor browse the feed, the city, and a specific date without JavaScript', () => {
  const home = render('/')
  assert.equal(home('h1').length, 1)
  assert.equal(home('a[href="/events/in/linz"]').length, 1)
  assert.equal(home('a.feature').length, events.length)
  const city = render(cityPath(lab.city))
  assert.equal(city('h1').text(), 'Events in Linz')
  assert.equal(city('a.result-open').length, 4)
  assert.ok(!city('main').text().includes(hack.title))
  assert.equal(
    cityMetadata(lab.city, events, now).alternates?.canonical,
    origin + cityPath(lab.city),
  )
  const page = render(eventPath(second))
  assert.equal(page('h1').text(), lab.title)
  assert.equal(page('time.when').attr('datetime'), second.slot.start)
  assert.equal(page('a[aria-current=page]').attr('href'), eventPath(second))
  assert.equal(page('.session-links a').length, 2)
  assert.equal(page('script[type="application/ld+json"]').length, 1)
  const data = JSON.parse(page('script[type="application/ld+json"]').text())
  assert.equal(data['@type'], 'Event')
  assert.equal(data.startDate, second.slot.start)
  assert.equal(data.location.address.addressLocality, 'Linz')
  assert.equal(data.url, sharePost(second, origin).url)
  assert.equal(eventMetadata(second, now).alternates?.canonical, data.url)
  assert.notEqual(eventMetadata(second, now).title, eventMetadata(first, now).title)
  assert.doesNotMatch(page.html(), /Sign in to comment|Write a comment/)
})

test('only the detail card links the whole event preview to the primary source', () => {
  const event = { ...lab, sources: ['https://other.example/event'] }
  const feed = render('/', [event])
  assert.equal(feed('a.feature').attr('href'), eventPath(first))
  const detail = render(eventPath(second), [event])
  const card = detail('a.feature')
  assert.equal(card.attr('href'), event.source)
  assert.equal(card.attr('target'), '_blank')
  assert.match(card.attr('rel') ?? '', /noopener noreferrer/)
  assert.equal(card.find('.cover, time.when, h1, .meta, .summary').length, 5)
  assert.equal(card.find('a, button').length, 0)
  assert.equal(detail('.event-sources a').length, 2)

  const announcement = render(eventPath(first), [{ ...lab, source: null }])
  assert.equal(announcement('div.feature h1').text(), lab.title)
  assert.equal(announcement('a.feature').length, 0)
})

test('discovery excludes private views, samples, cancelled and expired sessions', () => {
  const cancelled = { ...second.slot, status: 'cancelled' as const }
  const expired = { ...first.slot, end: '2027-01-01T01:00:00Z', start: '2027-01-01T00:00:00Z' }
  const offline = { ...lab, slots: [expired, cancelled] }
  const urls = sitemapEntries([offline, hack, demo[2]], now).map((x) => x.url)
  assert.ok(urls.includes(origin + '/'))
  assert.ok(urls.includes(origin + cityPath('Vienna')))
  assert.ok(!urls.includes(origin + cityPath('Linz')))
  assert.equal(urls.filter((u) => u.includes('/events/')).length, 2)
  assert.ok(!urls.some((u) => /contact|profile|callback|\?|calendar/.test(u)))
  for (const view of ['calendar', 'profile', 'search'])
    assert.deepEqual(homeMetadata(view).robots, noIndex)
  assert.deepEqual(eventMetadata({ event: lab, slot: expired }, now).robots, noIndex)
  assert.deepEqual(eventMetadata({ event: lab, slot: cancelled }, now).robots, noIndex)
  assert.equal(
    eventSchemaData({ event: lab, slot: cancelled }, origin)?.eventStatus,
    'https://schema.org/EventCancelled',
  )
  assert.equal(eventSchemaData({ event: demo[0], slot: first.slot }, origin), null)
  assert.equal(
    eventSchemaData({ event: { ...events[4], source: null }, slot: events[4].slots[0] }, origin),
    null,
  )
  const all = sitemapEntries(events, now).map((x) => x.url)
  assert.ok(all.includes(origin + eventPath(first)))
  assert.ok(all.includes(origin + eventPath(second)))
  assert.equal(new Set(all).size, all.length)
})

test('hostile source text, renames and OAuth return values stay within the public event URL', () => {
  const event = {
    ...lab,
    title: 'Über AI / Привет? #1',
    summary: '</script><script>alert(1)</script>',
    price: null,
    author: 'Private author',
    note: 'private note',
  }
  const choice = { event, slot: second.slot }
  const path = eventPath(choice)
  assert.equal(eventBySlug(events, path.split('/').pop()!)?.slot.id, second.slot.id)
  assert.equal(eventBySlug(events, 'invalid'), undefined)
  assert.equal(returnPath(path + '?code=secret'), path)
  assert.equal(returnPath('/events/in/linz'), '/events/in/linz')
  for (const invalid of [
    '/events/..',
    '/events/in/%2f%2fevil',
    '/events/%FF',
    '/events/in/linz/../../auth',
  ])
    assert.equal(returnPath(invalid), '/')
  const encoded = jsonLd(eventSchemaData(choice, origin))
  assert.doesNotMatch(encoded, /<|Private author|private note|isAccessibleForFree/)
  assert.equal(JSON.parse(encoded).description, event.summary)
  const html = render(path, [event])
  assert.equal(html('script').length, 1)
  assert.equal(html('h1').text(), event.title)
})

test('English and German queries match real topics, event types, venues, location and price', () => {
  const titles = (q: string) =>
    search(events, { ...emptyFilters, q }, now).map((c) => c.event.title)
  assert.deepEqual(titles('KI Veranstaltungen in Linz'), titles('AI events in Linz'))
  assert.deepEqual(titles('Künstliche Intelligenz JKU'), [lab.title, 'Robotics Open Lab'])
  assert.deepEqual(titles('AI'), [hack.title, lab.title, 'Robotics Open Lab'])
  assert.deepEqual(titles('Kuenstliche Intelligenz'), titles('AI'))
  assert.deepEqual(titles('kostenlose Hackathons Wien'), [hack.title])
  assert.deepEqual(titles('Konzerte Donaulande'), ['Sound Garden'])
  assert.deepEqual(titles('Konzerte Donaulaende'), ['Sound Garden'])
  assert.deepEqual(titles('free concerts in Linz'), [])
  assert.deepEqual(titles('KI Konferenz Salzburg'), [])
})

test('title and venue matches outrank mentions in the description, then dates decide', () => {
  const matches = search(
    [
      { ...lab, summary: 'Built for makers' },
      { ...hack, title: 'Makers summit' },
      { ...events[2], venue: 'Makers hub' },
    ],
    { ...emptyFilters, q: 'makers' },
    now,
  )
  assert.deepEqual(
    matches.map((c) => c.event.id),
    [hack.id, events[2].id, lab.id],
  )
})
