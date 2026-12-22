import test from 'node:test'
import assert from 'node:assert/strict'
import {
  choose,
  decision,
  latestEnabled,
  maxAge,
  persistFeed,
  choiceName,
  feedName,
} from '../lib/preferences'
import { draftMail, reportedLocation, reportPath, topicFrom } from '../lib/contact'
import { accountExport } from '../lib/account-export'
import type { Database } from '../lib/database'
import { operator, policyLinks } from '../lib/site'
import { policies } from '../lib/policies'
import { renderToStaticMarkup } from 'react-dom/server'

const now = 1797960600
function browser() {
  const data = new Map<string, string>()
  const writes: Array<[string, string, number]> = []
  const read = (key: string) => data.get(key)
  const write = (k: string, v: string, ttl: number) => {
    writes.push([k, v, ttl])
    if (!ttl) data.delete(k)
    else data.set(k, v)
  }
  return { data, writes, read, write }
}

test('feed storage is opt-in, persists only for the remaining consent period and can be withdrawn', () => {
  const { data, writes, read, write } = browser()
  persistFeed(true, read, write, now)
  assert.equal(writes.length, 0)
  assert.equal(choose('essential', read, write, true, now), true)
  assert.equal(data.size, 1)
  persistFeed(true, read, write, now)
  assert.equal(data.has(feedName), false)
  choose('preferences', read, write, true, now)
  assert.equal(latestEnabled(read, now), true)
  persistFeed(false, read, write, now + 172)
  assert.deepEqual(writes.at(-1), [feedName, 'discover', maxAge - 172])
  assert.equal(latestEnabled(read, now + 172), false)
  persistFeed(true, read, write, now + 180)
  choose('essential', read, write, true, now + 183)
  assert.equal(data.has(feedName), false)
  assert.equal(latestEnabled(read, now + 185), false)
  assert.equal(decision(read, now + 185)?.choice, 'essential')
})

test('expired, malformed, blocked and absent choices cannot opt a visitor in', () => {
  const { data, read, write } = browser()
  for (const value of [
    '',
    'v1.preferences.' + now,
    'v1.preferences.' + (now + maxAge + 10),
    'v2.preferences.' + (now + 100),
    'v1.allow.' + (now + 10),
  ]) {
    data.set(choiceName, value)
    assert.equal(
      latestEnabled((key) => {
        assert.equal(key, choiceName)
        return read(key)
      }, now),
      false,
    )
    persistFeed(true, read, write, now)
    assert.equal(data.has(feedName), false)
  }
  assert.equal(
    choose(
      'preferences',
      () => undefined,
      () => {},
      true,
      now,
    ),
    false,
  )
})

test('reports contain only the public location and draft email goes to the designated contact', () => {
  const event = '208fecc9-d371-4414-afc4-5217b5b5e4de',
    comment = '96071a62-d640-44ec-a90e-243277389059'
  const site = 'https://events.example'
  const url = new URL(reportPath({ event, comment }) + '&code=SECRET&section=liked', site)
  assert.equal(
    reportedLocation(url.searchParams, site),
    site + '/?event=' + event + '#comment-' + comment,
  )
  assert.equal(
    reportedLocation(new URL(reportPath({ member: event }), site).searchParams, site),
    site + '/?view=profile&member=' + event,
  )
  assert.equal(reportedLocation(new URLSearchParams('event=not-a-uuid&email=private'), site), '')
  assert.equal(topicFrom('toString'), 'help')
  const text = 'Bcc: x@example.org&subject=spam\nÜbersicht'
  const draft = new URL(draftMail('privacy', text))
  assert.equal(draft.pathname, operator.email)
  assert.equal(draft.searchParams.get('body'), text)
  assert.deepEqual([...draft.searchParams.keys()], ['subject', 'body'])
})

test('policies have unique anchors and public, internally consistent links', () => {
  for (const [id] of policyLinks) {
    const { sections } = policies[id]
    assert.ok(sections.length >= 2)
    assert.equal(new Set(sections.map((s) => s[0])).size, sections.length)
    const html = sections.map((s) => renderToStaticMarkup(s[2])).join('')
    for (const [, link] of html.matchAll(/href="(\/[^"]+)"/g)) {
      const url = new URL(link, 'https://events.example')
      if (url.pathname === '/') continue
      const path = policyLinks.find(([k]) => '/' + k === url.pathname)?.[0]
      assert.ok(path, link)
      if (url.hash) assert.ok(policies[path].sections.some((s) => s[0] === url.hash.slice(1)))
    }
  }
})

test('a portable export is scoped, paginated, stripped of session metadata and aborted on a user switch', async () => {
  let uid = 'member'
  const db = {
    auth: {
      getUser: async () => ({
        data: {
          user: {
            id: 'member',
            email: 'foo@example.org',
            user_metadata: { access_token: 'secret' },
          },
        },
      }),
      getSession: async () => ({
        data: { session: { user: { id: uid }, access_token: 'secret' } },
      }),
    },
    from: (table: string) => ({
      select(fields: string) {
        assert.doesNotMatch(fields, /\*|token|user_metadata/)
        return this
      },
      eq(field: string, value: string) {
        assert.equal(field, 'user_id')
        assert.equal(value, 'member')
        return this
      },
      order() {
        return this
      },
      range: async (offset: number) => ({
        data: table === 'comments' && !offset ? Array(200).fill({ body: 'message' }) : [{ table }],
      }),
    }),
  } as unknown as Database
  const data = await accountExport(db)
  assert.equal(data.comments.length, 201)
  assert.doesNotMatch(JSON.stringify(data), /secret|access_token|user_metadata/)
  uid = 'another member'
  await assert.rejects(accountExport(db), /Account changed/)
})
