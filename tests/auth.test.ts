import assert from 'node:assert/strict'
import test from 'node:test'
import { returnPath, signInError } from '../lib/auth'
import { dictionaries } from '../lib/i18n'

const event = 'e957f71a-7bee-44cc-9cc8-6ee2cd903dc6'
const session = '74d1451c-19fa-450b-a465-f337ab13837e'

test('sign-in from moderation returns only to the exact local admin route', () => {
  assert.equal(returnPath('/admin'), '/admin')
  assert.equal(returnPath('/admin?code=hidden&next=https://example.org'), '/admin')
  for (const invalid of ['/admin/other', '/administrator', '//admin', 'https://example.org/admin'])
    assert.equal(returnPath(invalid), '/')
})

test('settings sign-in restores only known sections without private parameters', () => {
  assert.equal(returnPath('/settings'), '/settings')
  assert.equal(returnPath('/settings?section=account&code=x'), '/settings?section=account')
  assert.equal(returnPath('/settings?section=https://example.org'), '/settings')
  assert.equal(returnPath('/settings/../../admin'), '/')
})

test('sign-in preserves a selected session and the calendar day', () => {
  const search = '?view=search&event=' + event + '&session=' + session
  assert.equal(returnPath(search), '/' + search)
  assert.equal(returnPath('?view=calendar&day=2027-01-10'), '/?view=calendar&day=2027-01-10')
  assert.equal(returnPath('?view=calendar&day=2027-02-29'), '/?view=calendar')
})

test('return locations cannot redirect, replay auth secrets or open an unrelated session', () => {
  for (const value of [
    '//example.org',
    'https://example.org',
    '?view=//example.org',
    '?event=javascript:1',
    '?next=https://example.org&code=hidden',
    '?session=' + session,
  ]) {
    assert.equal(returnPath(value), '/')
  }
  assert.equal(returnPath('?view=search&code=hidden&access_token=private'), '/?view=search')
})

test('sign-in keeps the selected profile without carrying private tabs into shared URLs', () => {
  assert.equal(
    returnPath('?view=profile&section=saved&access_token=secret'),
    '/?view=profile&section=saved',
  )
  assert.equal(
    returnPath('?view=profile&section=liked&member=' + event),
    '/?view=profile&member=' + event,
  )
  assert.equal(returnPath('?view=profile&member=invalid&section=bogus'), '/?view=profile')
})

test('email errors distinguish delivery limits without exposing provider messages', () => {
  const text = (code: string) => dictionaries.en.login[signInError(code)]
  assert.match(text('email_address_not_authorized'), /team/)
  assert.match(text('over_email_send_rate_limit'), /wait/)
  assert.doesNotMatch(text('private'), /private/)
  assert.match(dictionaries.de.login[signInError('over_email_send_rate_limit')], /warte/)
})
