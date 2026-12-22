import test from 'node:test'
import assert from 'node:assert/strict'
import { importEvent } from '../lib/import/universal'
import { providerClient } from '../lib/import/providers'
import { deadlineFrom } from '../lib/import/extract'
import { loadPage } from '../lib/import/page'
import { plans, search, emptyFilters } from '../lib/model'
import { samples } from '../lib/samples'
const [partner, pass, official] = [
  'https://youngaileaders.at/events/air-salzburg-2027',
  'https://luma.com/ccnahbgb',
  'https://airsalzburg.com/',
]
const group = { urls: [partner, pass, official], day: '2027-04-15' }
const now = Date.parse('2027-02-04T09:00Z')
function page(name: string, location: string, startDate: string, body: string) {
  return (
    '<script type="application/ld+json">' +
    JSON.stringify({
      '@type': 'Event',
      name,
      startDate,
      location: { name: location, address: { addressLocality: 'Salzburg' } },
    }) +
    '</script><main>' +
    body +
    '</main>'
  )
}
const examples: Record<string, string> = {
  [partner]: page(
    'AIR Salzburg 2027',
    'Salzburger Nachrichten Saal · Karolingerstraße 40',
    '15 Apr 2027',
    `<p>AI and robotics. AIR Salzburg is organised by Digital Hub GmbH in partnership with others.</p>
    <a href="${pass}">Apply for a pass</a><a href="${official}">Event Details</a>`,
  ),
  [pass]: page(
    'AIR Salzburg 2027 × YAIL',
    'Karolingerstraße 40',
    '2027-04-15T08:00:00.000+02:00',
    `<p>Two free passes. Discount valid until 12 April 2027.</p><p>Applications close: Sunday, 7 February 2027, 23:59</p><a href="${official}?utm_source=luma">airsalzburg.com</a>`,
  ),
  [official]:
    '<h1>AIR SALZBURG</h1><p>15.04.2027</p><p>Salzburger Nachrichten Saal, Salzburg</p><p>Early bird until 31.01.2027</p>',
}
const read = async (url: string) => examples[url]
const local = async () => null

test('partner, application and organizer pages yield one edition in any order, including a scoped deadline', async () => {
  for (const link of group.urls) {
    const { draft } = await importEvent(link, undefined, [], now, read, { group, enrich: local })
    assert.ok(draft)
    assert.deepEqual(new Set(draft.sources), new Set(group.urls))
    assert.equal(draft.source, link)
    assert.equal(draft.title, 'AIR Salzburg 2027')
    assert.equal(draft.organizer, 'Digital Hub GmbH')
    assert.equal(draft.price, null)
    const slot = draft.slots[0]
    assert.equal(slot.start, '2027-04-15T06:00:00Z')
    assert.equal(slot.due, '2027-02-07T22:59:00Z')
    assert.equal(slot.due_source, pass)
    assert.equal(slot.due_label, 'Partner pass')
    const sample = samples(now).events[0]
    const listing = { ...sample, slots: [{ ...sample.slots[0], ...slot }] }
    assert.equal(
      search([listing], { ...emptyFilters, deadline: '2027-02-04', dueBy: '2027-02-10' }, now)
        .length,
      1,
    )
    assert.equal(plans([listing], { [listing.slots[0].id]: { save: true } })[0].kind, 'deadline')
  }
  const auto = await importEvent(partner, undefined, [], now, read, { enrich: local })
  assert.deepEqual(new Set(auto.draft?.sources), new Set(group.urls))
})

test('members can supply independent sources, but unrelated links cannot become aliases', async () => {
  const standalone = async (url: string) => examples[url].replace(/<a[\s\S]*?<\/a>/g, '')
  const extra = { links: [partner, pass] }
  const review = await importEvent(official, extra, [], now, standalone, { enrich: local })
  assert.deepEqual(new Set(review.draft?.sources), new Set(group.urls))
  for (const other of ['AI Lab', 'AIR Salzburg 2028']) {
    const unrelated = async (url: string) =>
      url === pass
        ? (await standalone(url))
            .replace('AIR Salzburg 2027', other)
            .replace('2027-04-15', other.includes('2028') ? '2028-04-15' : '2027-04-15')
        : standalone(url)
    const result = await importEvent(official, extra, [], now, unrelated, { enrich: local })
    assert.equal(result.reason, 'check_facts')
    assert.equal(result.draft, undefined)
  }
})

test('conflicting editions and times never silently combine, city feed stays paused', async () => {
  const wrong = async (url: string) =>
    url === pass ? examples[url].replace('2027-04-15', '2028-04-15') : examples[url]
  const outcome = await importEvent(partner, undefined, [], now, wrong, { group, enrich: local })
  assert.equal(outcome.reason, 'check_facts')
  const loose = await importEvent(partner, undefined, [], now, wrong, { enrich: local })
  assert.equal(loose.draft, undefined)
  for (const [url, before, after] of [
    [official, 'AIR SALZBURG', 'AIR SALZBURG 2028'],
    [partner, '15 Apr 2027', '2027-04-15T09:00:00+02:00'],
    [pass, '"addressLocality":"Salzburg"', '"addressLocality":"Graz"'],
  ]) {
    const changed = async (link: string) =>
      link === url ? examples[link].replace(before, after) : examples[link]
    const conflict = await importEvent(partner, undefined, [], now, changed, {
      group,
      enrich: local,
    })
    assert.equal(conflict.reason, 'check_facts')
  }
  let reads = 0
  assert.equal(
    (
      await importEvent('https://www.linztermine.at/event/5', undefined, [], now, async () => {
        reads++
        return ''
      })
    ).reason,
    'city_paused',
  )
  assert.equal(reads, 0)
  assert.deepEqual(
    deadlineFrom('Early bird until 15.01.2027 18:00. Discount valid through 12 April 2027.'),
    {},
  )
  assert.deepEqual(deadlineFrom('Bewerbungsfrist: 15.01.2027 um 18:00 Uhr'), {
    due: '2027-01-15T18:00',
    kind: 'application',
  })
  assert.deepEqual(deadlineFrom('Applications close: 7 February 2027'), {})
})

test('pass offer, notification and discount dates are separate from the meeting and its price', async () => {
  const withoutMainSite = async (url: string) =>
    url === pass
      ? examples[pass].replace('"@type":"Event"', '"@type":"Event","isAccessibleForFree":true')
      : ''
  const preview = await importEvent(pass, undefined, [], now, withoutMainSite, { enrich: local })
  assert.equal(preview.draft?.price, null)
  const post = await importEvent(
    'https://www.instagram.com/p/qa/',
    {
      post: 'AI Meetup\nVenue: JKU, Linz\n15 May 2027 at 6 PM\nApplications close: 7 March 2027, 23:59\nDecisions on 12 March 2027 at 10 AM\nEarly bird until 1 April 2027 at 6 PM',
    },
    [],
    now,
    read,
    { enrich: local },
  )
  assert.equal(post.draft?.slots[0].start, '2027-05-15T16:00:00Z')
  assert.equal(post.draft?.slots[0].due, '2027-03-07T22:59:00Z')
})

test('same-origin robots redirects respect rules without forwarding to other hosts', async () => {
  const request = (location: string) =>
    loadPage(official, async (url, robots) => {
      if (!robots) return { status: 200, body: 'ok' }
      if (url.pathname === '/robots.txt') return { status: 302, body: '', location }
      return { status: 200, body: 'User-agent: *\nDisallow: /' }
    })
  await assert.rejects(request('/policy'))
  await assert.rejects(request('https://other.org/robots.txt'))
})

test('GLM fallback uses the configured endpoint and separate credentials, never sending notes or changing facts', async () => {
  const config = { OPENAI_API_KEY: 'open-test', ZAI_API_KEY: 'z-test' }
  const seen: string[] = []
  const answer = {
    title: 'Imagined title',
    when: '2099-01-01T20:00',
    city: 'London',
    venue: 'Wrong',
    organizer: 'Fake',
    topic: 'AI',
    format: 'Conference',
    tags: ['Robotics'],
    summary: 'A conference on artificial intelligence and robotics.',
  }
  const enrich = providerClient(async (url, init) => {
    const host = new URL(String(url)).host
    seen.push(host)
    const headers = new Headers(init?.headers)
    assert.equal(
      headers.get('Authorization'),
      host === 'api.z.ai' ? 'Bearer z-test' : 'Bearer open-test',
    )
    assert.doesNotMatch(String(init?.body), /sensitive@example.org|https:\/\//)
    return host === 'api.z.ai'
      ? new Response('', { status: 429 })
      : Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] })
  }, config)
  const review = await importEvent(partner, undefined, [], now, read, { group, enrich })
  assert.deepEqual(seen, ['api.z.ai', 'api.openai.com'])
  assert.equal(review.draft?.title, 'AIR Salzburg 2027')
  assert.equal(review.draft?.method, 'openai')
  assert.equal(review.draft?.summary, answer.summary)
  answer.summary =
    'AIR Salzburg 2027 brings researchers together. ' + 'Additional details '.repeat(18)
  const shortened = await importEvent(partner, undefined, [], now, read, { group, enrich })
  assert.equal(shortened.draft?.method, 'openai')
  assert.equal(shortened.draft?.summary, 'AIR Salzburg brings researchers together.')
  await importEvent(
    'https://www.instagram.com/p/qa/',
    { post: 'AI Meetup\nLocation: Campus, Linz\n15 May 2027 at 6 PM\nsensitive@example.org' },
    [],
    now,
    read,
    { enrich },
  )
  assert.equal(seen.length, 4)
  const bad = providerClient(
    async () => Response.json({ choices: [{ message: { content: 'not valid JSON' } }] }),
    config,
  )
  assert.equal(
    (await importEvent(partner, undefined, [], now, read, { group, enrich: bad })).draft?.method,
    'local',
  )
})
