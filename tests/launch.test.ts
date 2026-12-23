import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { policies } from '../lib/policies'

function text(page: 'privacy' | 'terms', id: string) {
  const found = policies[page].sections.find((s) => s[0] === id)
  assert.ok(found, page + '#' + id)
  return renderToStaticMarkup(found[2])
}

test('the privacy policy tells Google reviewers how Google user data is accessed, used, stored, shared and deleted', () => {
  const html = text('privacy', 'google')
  for (const scope of ['openid', 'email', 'profile'])
    assert.ok(html.includes(`<code>${scope}</code>`))
  for (const topic of ['Use.', 'Storage.', 'Sharing.', 'Retention and deletion.'])
    assert.ok(html.includes(`<strong>${topic}</strong>`), topic)
  assert.match(html, /does not request or access your Google Calendar, Gmail,\s+contacts, Drive/)
  assert.match(html, /do not sell Google user data/)
  assert.match(html, /advertising, profiling or training AI models/)
  assert.match(html, /Limited Use/)
  for (const link of [
    'https://developers.google.com/terms/api-services-user-data-policy',
    'https://myaccount.google.com/connections',
    '/contact?topic=deletion',
    '/privacy#providers',
  ])
    assert.ok(html.includes(`href="${link}"`), link)
  assert.ok(text('privacy', 'processing').includes('href="/privacy#google"'))
  assert.ok(text('terms', 'account').includes('href="/privacy#google"'))
})

test('the launch checklist points to files that exist and to the pages Google reviews', () => {
  const path = resolve('docs/LAUNCH.md')
  const doc = readFileSync(path, 'utf8')
  for (const [, link] of doc.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^https:\/\//.test(link)) continue
    assert.ok(existsSync(resolve(dirname(path), link.split('#')[0])), link)
  }
  for (const url of ['https://iventz.vercel.app/privacy', 'https://iventz.vercel.app/terms'])
    assert.ok(doc.includes('`' + url + '`'), url)
})
