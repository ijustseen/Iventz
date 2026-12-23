import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import Iventz from '../components/iventz'
import ProfilePage from '../components/profile'
import type { Account } from '../lib/account'
import { samples } from '../lib/samples'

const now = Date.parse('2027-01-10T12:00:00Z')
const props = { now, ...samples(now) }
function firstRender(query = '') {
  return renderToStaticMarkup(
    createElement(
      SearchParamsContext.Provider,
      { value: new URLSearchParams(query) },
      createElement(Iventz, props),
    ),
  )
}

test('before session restoration there are no guest prompts or guesses about personalized ranking', () => {
  const feed = firstRender()
  const calendar = firstRender('view=calendar')
  for (const page of [
    feed,
    calendar,
    firstRender('view=profile'),
    firstRender('view=profile&section=liked'),
  ]) {
    assert.match(page, /Loading your account/)
    assert.match(page, /aria-busy="true"/)
    assert.doesNotMatch(page, /Sign in|Coming up|Discover|For you|No plans|No events found/)
  }
  assert.match(feed, /Latest/)
  assert.match(calendar, /My calendar/)
  assert.match(feed, /class="event-title"/)
  assert.match(feed, /href="\/events\/computer-vision-lab-/)
  assert.match(feed, /class="reactions" aria-hidden="true"/)
  assert.doesNotMatch(feed, /aria-label="Like |Write a comment/)
})

test('search results and public event details are readable while reactions and comments load', () => {
  for (const page of [firstRender('view=search'), firstRender('event=' + props.events[0].id)]) {
    assert.match(page, /class="event-title"/)
    assert.match(page, /class="reactions" aria-hidden="true"/)
    assert.doesNotMatch(page, /Sign in|Coming up|Write a comment|aria-label="Like /)
  }
})

test('public profile only lists posts for its key and omits the private account panels', () => {
  const member = '310236c0-93df-46c5-a001-610b352170b7'
  const other = '310236c0-93df-46c5-a001-610b352170b8'
  const events = props.events.map((e, i) => ({
    ...e,
    author: 'Same name',
    author_key: i === 0 ? member : other,
  }))
  const profile = {
    public_id: member,
    alias: 'Same name',
    bio: 'My public bio',
    city: 'Vienna',
    interests: ['Private interest'],
    submissions: [],
    flags: {},
  }
  const account = {
    profile,
    ready: true,
    logged: true,
    email: 'demo@example.org',
    author: () => profile.alias,
    likes: () => 1,
    discussion: () => [],
  } as unknown as Account
  const noop = () => {}
  const page = (key: string | null, section = 'posts') =>
    renderToStaticMarkup(
      createElement(ProfilePage, {
        events,
        member: key,
        section,
        actions: { account, now, mark: noop, open: noop, gate: () => true, viewAuthor: noop },
        edit: noop,
        logout: noop,
        add: noop,
        calendar: noop,
        switchTo: noop,
        explore: noop,
      }),
    )
  const publicView = page(member, 'saved')
  assert.match(publicView, /My public bio/)
  assert.match(publicView, /Computer Vision Lab/)
  assert.doesNotMatch(
    publicView,
    /AI Builders Hackathon|demo@example.org|Private interest|Edit profile|My activity|Sign out|Submissions/,
  )
  const personal = page(null)
  assert.match(personal, /Private interest/)
  assert.match(personal, /Edit profile/)
  assert.match(personal, /View public profile/)
  assert.match(page(null, 'saved'), /No saved events yet/)
  assert.doesNotMatch(page('invalid'), /Private interest|demo@example.org/)
})
