import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  PathnameContext,
  SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import Iventz from '../components/iventz'
import { Post, SearchResult, type Actions } from '../components/post'
import type { Account } from '../lib/account'
import { samples } from '../lib/samples'
import { postPreview, sharePost } from '../lib/share'

const now = Date.parse('2027-01-10T12:00:00Z')
const props = { now, ...samples(now) }
const [multi, single] = props.events
const origin = 'https://events.example'

test('a shared link drops private navigation and opens the selected session on first render', () => {
  const from = origin + '/?view=profile&section=liked&member=PRIVATE&code=SECRET#comment'
  const choice = { event: multi, slot: multi.slots[1] }
  const share = sharePost(choice, from)
  assert.equal(share.url, origin + '/events/computer-vision-lab-' + choice.slot.id)
  assert.doesNotMatch(JSON.stringify(share), /PRIVATE|SECRET|profile|liked|#comment/)
  const html = renderToStaticMarkup(
    createElement(
      SearchParamsContext.Provider,
      { value: new URL(share.url).searchParams },
      createElement(
        PathnameContext.Provider,
        { value: new URL(share.url).pathname },
        createElement(Iventz, props),
      ),
    ),
  )
  assert.match(html, /Computer Vision Lab/)
  assert.match(html, /19 Jan/)
  assert.doesNotMatch(html, /Event unavailable|My calendar/)
  assert.match(postPreview(choice).description, /19 Jan 2027 · 17:30 Vienna time/)
})

test('all sharing options send the Iventz post URL and safely encode the public event title', () => {
  const event = {
    ...single,
    title: 'AI & ML? #1\nBcc: Test + Café',
    source: 'https://ticket.example/',
  }
  const slot = { ...event.slots[0], status: 'cancelled' as const }
  const share = sharePost({ event, slot }, origin)
  assert.equal(share.url, origin + '/events/ai-ml-1-bcc-test-cafe-' + slot.id)
  assert.equal(share.native.url, share.url)
  assert.match(share.native.text, /Cancelled/)
  const telegram = new URL(share.telegram)
  assert.equal(telegram.searchParams.get('url'), share.url)
  assert.equal(telegram.searchParams.get('text'), share.native.text)
  const whatsapp = new URL(share.whatsapp)
  assert.equal(whatsapp.searchParams.get('text'), share.native.text + '\n' + share.url)
  const mail = new URL(share.email)
  assert.deepEqual([...mail.searchParams.keys()], ['subject', 'body'])
  assert.equal(mail.searchParams.get('subject'), 'AI & ML? #1 Bcc: Test + Café · Iventz')
  assert.equal(mail.searchParams.get('body'), share.native.text + '\n' + share.url)
  assert.doesNotMatch(JSON.stringify(share), /ticket.example/)
})

test('post, details and search expose sharing to guests even when account activity fails', () => {
  const choice = { event: single, slot: single.slots[0] }
  for (const failed of [false, true]) {
    const account = {
      profile: { flags: {} },
      ready: !failed,
      failed,
      logged: false,
      author: () => single.author,
      likes: () => 0,
      discussion: () => [],
    } as unknown as Account
    const noop = () => {}
    const actions: Actions = {
      account,
      now,
      open: noop,
      mark: noop,
      viewAuthor: noop,
      gate: () => false,
    }
    for (const surface of [
      createElement(Post, { choice, actions }),
      createElement(Post, { choice, actions, detail: true }),
      createElement(SearchResult, { choice, actions }),
    ]) {
      const html = renderToStaticMarkup(surface)
      assert.match(html, /aria-label="Share post AI Builders Hackathon"/)
      assert.doesNotMatch(html, /wa\.me|t\.me\/share/)
    }
  }
})
