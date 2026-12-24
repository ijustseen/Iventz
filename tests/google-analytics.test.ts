import assert from 'node:assert/strict'
import test from 'node:test'
import { analyticsPage, measurementId } from '../lib/google-analytics'

test('only a GA4 stream ID can be used in the script URL', () => {
  assert.equal(measurementId('G-TEST000001'), 'G-TEST000001')
  for (const value of [undefined, 'GTM-123456', 'G-TEST000001&extra=1', 'G-TEST'])
    assert.equal(measurementId(value), '')
})

const page = (path: string) => analyticsPage(new URL(path, 'https://example.org'))
test('GA4 receives fixed public page groups, never free text, slugs or fragments', () => {
  assert.deepEqual(page('/?view=search&q=private#email'), {
    path: '/?view=search',
    title: 'Search',
  })
  assert.deepEqual(page('/?utm_source=private'), { path: '/', title: 'Feed' })
  assert.deepEqual(page('/events/private-123?x=y'), { path: '/events/detail', title: 'Event' })
  assert.equal(page('/events/topic/private/in/linz')?.path, '/events/topic')
  assert.equal(page('/events/in/linz')?.path, '/events/in')
})

test('private, authentication and unrecognised routes are excluded', () => {
  for (const path of [
    '/admin',
    '/auth/callback',
    '/?code=private',
    '/?view=calendar',
    '/?view=profile&member=someone',
    '/?member=private',
    '/contact',
    '/private',
    '/?view=unknown',
  ])
    assert.equal(page(path), null)
})
