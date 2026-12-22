import test from 'node:test'
import assert from 'node:assert/strict'
import { MockLanguageModelV4 } from 'ai/test'
import { readLinz, vienna, publicAddress } from '../lib/import/linz'
import { analyze, findMatches, localModel } from '../lib/import/analyze'
import { publicLink, search, emptyFilters, type Listing } from '../lib/model'
import { samples } from '../lib/samples'

const xml = `<events><event id="13" freeofcharge="1">
  <title><![CDATA[Computer Vision & Robotics]]></title>
  <description><![CDATA[Explore computer vision and build robots in this machine learning workshop. Register at someone@example.org.]]></description>
  <location id="90">JKU H&amp;ouml;rsaal</location>
  <organizer id="42">AI Club<link><url>https://example.com/</url></link></organizer>
  <tags><tag>Wissen &amp; Kurse</tag></tags>
  <date dFrom="2027-01-05 17:00:00" dTo="2027-01-05 19:00:00"/>
  <date dFrom="2027-01-05 17:00:00" dTo="2027-01-05 19:00:00"/>
  <date dFrom="2027-01-06 17:00:00"/>
  <links><link><url>https://club.org/lab</url></link></links>
</event></events>`
const now = Date.parse('2027-01-01T12:00:00Z')
const read = (input = xml) => readLinz(Buffer.from(input))
const feed = read(),
  row = feed[0]
const original = samples(now).events[0]
const item: Listing = {
  ...original,
  title: row.title,
  venue: row.venue,
  city: 'Linz',
  organizer: row.organizer,
  slots: [{ ...original.slots[0], ...row.slots[0] }],
}

test('licensed source resolves German entities, venue, nested organizer, free admission and distinct Vienna dates', () => {
  assert.equal(row.venue, 'JKU Hörsaal')
  assert.equal(row.organizer, 'AI Club')
  assert.equal(row.price, 0)
  assert.equal(row.slots.length, 2)
  assert.equal(row.slots[0].start, '2027-01-05T16:00:00Z')
  assert.equal(row.slots[1].end, null)
  assert.doesNotMatch(row.body, /@/)
  assert.equal(vienna('2027-03-28 02:30:00'), null)
  assert.equal(vienna('2027-10-31 02:30:00'), null)
  assert.equal(vienna('2027-07-01 15:30:00'), '2027-07-01T13:30:00Z')
  assert.throws(() => read('<!DOCTYPE a>' + xml))
  assert.throws(() => read('<unknown/>'))
  assert.throws(() => read('<events>'))
  assert.throws(() => readLinz(Buffer.alloc(12 * 1024 * 1024 + 1)))
})

test('no personalized URLs, malformed hosts, IP literals, private or special destinations', () => {
  for (const url of [
    'https://foo.local/a',
    'https://example.org/%69nvite/1234',
    'https://discord.gg/link',
    'https://127.1/',
    'https://[::1]/',
    'https://example.com/a?pwd=123',
    'https://example.com/a?access%5Ftoken=123',
    'https://example.com/a?X-Amz-Signature=123',
    'https://example.org/a#access_token=123',
    'https://bad..org/x',
  ])
    assert.equal(publicLink(url), null)
  for (const ip of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '192.168.0.1',
    '::1',
    '::ffff:127.0.0.1',
    'fc00::1',
    '192.0.2.42',
  ])
    assert.equal(publicAddress(ip), false)
  assert.equal(publicAddress('1.1.1.1'), true)
  assert.equal(publicLink('https://linztermine.at/event/13/?utm_campaign=test'), row.source)
  assert.equal(publicLink(row.source + '?session=2'), row.source + '?session=2')
})

test('local text ranking produces evidence-based summary, tags, and searchable event details', async () => {
  const a = await analyze(row.source, feed, [], now, '')
  assert.equal(a.reason, null)
  const draft = a.draft!
  assert.equal(draft.method, 'local')
  assert.equal(draft.topic, 'AI')
  assert.equal(draft.type, 'Workshop')
  assert.ok(draft.tags.includes('Computer Vision'))
  assert.ok(row.body.includes(draft.summary))
  assert.equal(
    search(
      [{ ...item, tags: ['Machine Learning'] }],
      { ...emptyFilters, q: 'machine learning' },
      now,
    ).length,
    1,
  )
})
test('different times never auto-merge and exact identity or organizer links bypass generation', async () => {
  const shifted = { ...item, slots: [{ ...item.slots[0], start: '2027-01-05T19:00:00Z' }] }
  assert.equal(findMatches(row, [shifted])[0].reason, 'Similar event, different time')
  assert.equal((await analyze(row.source, feed, [shifted], now, '')).reason, 'possible_match')
  const same = { ...item, source: row.source }
  const exact = await analyze('https://club.org/lab', feed, [same], now, '')
  assert.equal(exact.candidates?.[0].id, same.id)
  assert.equal(exact.draft, undefined)
  assert.equal(
    (await analyze('https://club.org/lab', feed, [], now, '')).reason,
    'alternate_source',
  )
  assert.equal(
    (
      await analyze(
        'https://club.org/lab',
        [row, { ...row, source: 'https://www.linztermine.at/event/14' }],
        [],
        now,
        '',
      )
    ).reason,
    'multiple_events',
  )
})
test('unknown sources, past dates, contradictions and cancellations require review', async () => {
  assert.equal(
    (await analyze('https://example.org/event', feed, [], now, '')).reason,
    'unverified_source',
  )
  assert.equal((await analyze(row.source + '0', feed, [], now, '')).reason, 'outside_window')
  for (const a of [
    read(xml.replace('Computer Vision', 'ABGESAGT Computer Vision')),
    read(xml.replace('19:00:00', '15:00:00')),
    read(xml.replace('19:00:00', '20:00:00')),
  ])
    assert.equal((await analyze(row.source, a, [], now, '')).reason, 'check_facts')
  assert.equal((await analyze(row.source, feed, [], now + 10 * 86400000, '')).reason, 'check_facts')
})

test('campus subjects survive broad city categories and translated titles prompt a review', () => {
  const model = localModel(feed)
  for (const [title, topic] of [
    ['Linz AI Meetup', 'AI'],
    ['Deep Learning Hackathon', 'AI'],
    ['Career Fair for AI Students', 'Career'],
    ['Künstliche Intelligenz und maschinelles Lernen', 'AI'],
  ]) {
    assert.equal(model({ ...row, title }).topic, topic)
  }
  const matches = findMatches({ ...row, title: 'Künstliche Intelligenz Vortrag' }, [
    { ...item, title: 'AI Talk', venue: 'Different hall' },
  ])
  assert.equal(matches.length, 1)
})

test('optional model can only suggest summary and tags, and receives no links or private contact', async () => {
  function model(text: string) {
    return new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: 'text', text }],
        finishReason: { unified: 'stop', raw: undefined },
        usage: {
          inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 20, text: 20, reasoning: undefined },
        },
        warnings: [],
      }),
    })
  }
  const ok = model(
    JSON.stringify({ summary: 'Build a robot in a vision workshop.', tags: ['Robotics'] }),
  )
  const result = await analyze(row.source, feed, [], now, ok)
  assert.equal(result.draft?.method, 'gateway')
  assert.equal(result.draft?.venue, row.venue)
  assert.doesNotMatch(JSON.stringify(ok.doGenerateCalls[0].prompt), /someone@|https:\/\//)
  const bad = model(JSON.stringify({ summary: 'Pay €100 today.', tags: ['Robotics'] }))
  const review = await analyze(row.source, feed, [], now, bad)
  assert.equal(review.reason, 'model_failed')
  assert.equal(review.draft?.method, 'local')
  const skipped = model('unnecessary')
  await analyze(row.source, feed, [item], now, skipped)
  assert.equal(skipped.doGenerateCalls.length, 0)
})
