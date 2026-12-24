import test from 'node:test'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { policies } from '../lib/policies'
import type { ErrorEvent } from '@sentry/nextjs'
import {
  redact,
  reportError,
  safeUrl,
  scrubBreadcrumb,
  scrubEvent,
  sentryOptions,
  statisticsEnabled,
} from '../lib/monitoring'
import { choose, choiceName, decision, statisticsAllowed } from '../lib/preferences'

const now = 1797960600
function browser() {
  const data = new Map<string, string>()
  return {
    data,
    read: (key: string) => data.get(key),
    write: (k: string, v: string, ttl: number) => void (ttl ? data.set(k, v) : data.delete(k)),
  }
}

test('monitoring and statistics stay off without configuration', () => {
  assert.equal(sentryOptions().dsn, '')
  assert.equal(statisticsEnabled, false)
  assert.doesNotThrow(() => reportError(new Error('ignored')))
})

test('disabled services are not advertised as active in visitor policies', () => {
  const html = [policies.privacy, policies.cookies]
    .map(
      (page) =>
        page.intro + page.sections.map(([, , content]) => renderToStaticMarkup(content)).join(''),
    )
    .join('')
  assert.doesNotMatch(html, /Sentry|Web Analytics|Speed Insights|Anonymous statistics/i)
  assert.match(html, /Visitor statistics are disabled/)
})

test('error reports are sent without tracing or default personal data', () => {
  const options = sentryOptions('preview')
  assert.equal(options.environment, 'preview')
  assert.equal(options.dataCollection.userInfo, false)
  assert.equal(options.dataCollection.cookies, false)
  assert.deepEqual(options.dataCollection.httpBodies, [])
  assert.equal(options.dataCollection.stackFrameVariables, false)
  for (const key of ['tracesSampleRate', 'replaysSessionSampleRate', 'replaysOnErrorSampleRate'])
    assert.equal(key in options, false)
  const kept = options.integrations([{ name: 'BrowserSession' }, { name: 'GlobalHandlers' }])
  assert.deepEqual(kept, [{ name: 'GlobalHandlers' }])
})

test('addresses keep the section and lose search terms, profile IDs, codes and fragments', () => {
  assert.equal(safeUrl('/?view=profile&member=42&code=abc#access_token=x'), '/?view=profile')
  assert.equal(
    safeUrl('https://iventz.vercel.app/events/ai-night?q=mira'),
    'https://iventz.vercel.app/events/ai-night',
  )
  assert.equal(safeUrl('/?view=mira@example.com'), '/')
  assert.equal(safeUrl('/auth/callback?code=secret'), '/auth/callback')
})

test('emails and tokens are removed from text', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl'
  assert.equal(
    redact(`Mail to mira.novak+jku@students.jku.at failed with ${jwt}`),
    'Mail to [email] failed with [token]',
  )
  assert.equal(redact('sb_publishable_abc-123 rejected'), '[token] rejected')
  assert.equal(redact('Event 3 was not found'), 'Event 3 was not found')
})

test('an event loses the user, cookies, body, headers, query and console output', () => {
  const event = scrubEvent({
    type: undefined,
    message: 'Sign-in failed for mira@example.com',
    user: { id: 'u1', email: 'mira@example.com', ip_address: '203.0.113.7' },
    server_name: 'host-1',
    transaction: '/?member=42',
    extra: { body: 'private note' },
    request: {
      method: 'POST',
      url: 'https://iventz.vercel.app/api/submissions?token=1',
      query_string: 'token=1',
      cookies: { session: 'abc' },
      data: { text: 'private announcement' },
      headers: { cookie: 'session=abc', authorization: 'Bearer abc', 'user-agent': 'Firefox' },
    },
    exception: { values: [{ type: 'Error', value: 'No profile for mira@example.com' }] },
    breadcrumbs: [
      { category: 'console', message: 'mira@example.com' },
      { category: 'ui.click', message: 'button[aria-label="24 December, private dinner, going"]' },
      { category: 'fetch', data: { url: 'https://x.supabase.co/rest/v1/profiles?id=eq.42' } },
      { category: 'navigation', data: { from: '/?q=secret', to: '/?view=calendar&day=1' } },
    ],
  } as ErrorEvent)
  assert.deepEqual(event.request, {
    method: 'POST',
    url: 'https://iventz.vercel.app/api/submissions',
    headers: { 'user-agent': 'Firefox' },
  })
  const text = JSON.stringify(event)
  for (const leak of [
    'mira@',
    '203.0.113.7',
    'private',
    'session',
    'Bearer',
    'host-1',
    '42',
    'secret',
    'dinner',
  ])
    assert.equal(text.includes(leak), false, leak)
  assert.equal(event.breadcrumbs?.length, 2)
  assert.equal(event.breadcrumbs?.[1].data?.to, '/?view=calendar')
  assert.equal(scrubBreadcrumb({ category: 'http', message: 'GET' })?.message, 'GET')
})

test('statistics need a separate, current and revocable permission', () => {
  const { data, read, write } = browser()
  assert.equal(statisticsAllowed(read, now), false)
  assert.equal(choose('preferences', read, write, true, now), true)
  assert.equal(statisticsAllowed(read, now), false)
  assert.equal(choose('essential', read, write, undefined, now, true), true)
  assert.deepEqual(decision(read, now), {
    choice: 'essential',
    statistics: true,
    remaining: 15552000,
  })
  assert.equal(statisticsAllowed(read, now + 15552000), false)
  choose('essential', read, write, undefined, now)
  assert.equal(statisticsAllowed(read, now), false)
  // A decision made before statistics existed is asked again.
  data.set(choiceName, 'v1.preferences.' + (now + 100))
  assert.equal(decision(read, now), null)
  assert.equal(statisticsAllowed(read, now), false)
})
