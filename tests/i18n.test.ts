import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dictionaries,
  locales,
  preferredLocale,
  resolveLocale,
  topicName,
  type Locale,
} from '../lib/i18n'
import { listingHeading, listingIntro, listingTitle } from '../lib/listings'
import { label, relative, when, type Slot } from '../lib/model'
import { reportError } from '../lib/moderation'
import { homeMetadata } from '../lib/seo'

// A text with placeholders is a function. Its number of arguments must match, too.
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'function') return [path + '(' + value.length + ')']
  if (typeof value === 'string') return [path]
  assert.ok(value && typeof value === 'object', path + ' must be text, a function or a group')
  return Object.entries(value).flatMap(([key, item]) => shape(item, path ? path + '.' + key : key))
}

test('every language has the same keys as English', () => {
  const english = shape(dictionaries.en).sort()
  assert.ok(english.length > 400)
  for (const locale of locales) assert.deepEqual(shape(dictionaries[locale]).sort(), english)
})

test('German texts are filled in and differ from the English placeholders', () => {
  const flat = (locale: Locale) => {
    const texts = new Map<string, string>()
    const walk = (value: unknown, path: string) => {
      if (typeof value === 'string') texts.set(path, value)
      else if (value && typeof value === 'object')
        for (const [key, item] of Object.entries(value)) walk(item, path + '.' + key)
    }
    walk(dictionaries[locale], '')
    return texts
  }
  const en = flat('en')
  const de = flat('de')
  // The notice about English-only legal texts exists in German only.
  const optional = new Set(['.policy.englishOnly'])
  for (const [key, text] of de) {
    assert.ok(text.trim(), key + ' is empty in German')
    if (!optional.has(key)) assert.ok(en.get(key)?.trim(), key + ' is empty in English')
  }
  const same = [...de].filter(([key, text]) => en.get(key) === text).map(([key]) => key)
  assert.ok(same.length < 40, 'too many untranslated texts: ' + same.join(', '))
  assert.match(de.get('.policy.englishOnly')!, /Englisch/)
})

test('the language comes from an explicit choice, then from the browser', () => {
  assert.equal(preferredLocale('de-AT,de;q=0.9,en;q=0.8'), 'de')
  assert.equal(preferredLocale('en-GB,en;q=0.9,de;q=0.8'), 'en')
  assert.equal(preferredLocale('fr-FR,de;q=0.6,en;q=0.7'), 'en')
  assert.equal(preferredLocale('fr,de;q=0.5'), 'de')
  assert.equal(preferredLocale('de;q=0,fr'), 'en')
  assert.equal(preferredLocale(''), 'en')
  assert.equal(preferredLocale(null), 'en')
  assert.equal(resolveLocale('de', 'en-GB'), 'de')
  assert.equal(resolveLocale('en', 'de-AT'), 'en')
  assert.equal(resolveLocale('ru', 'de-AT'), 'de')
  assert.equal(resolveLocale(undefined, undefined), 'en')
})

test('dates, relative times and listings follow the language', () => {
  assert.match(label('2027-01-12'), /^Tue,? 12 Jan$/)
  assert.match(label('2027-01-12', 'long', 'de'), /^Di\.?, 12\. Jän\.?$/)
  assert.equal(label('2027-05-01', 'yearMonth', 'de'), 'Mai 2027')
  const slot = {
    start: '2027-05-11T15:30:00Z',
    end: '2027-05-11T17:00:00Z',
  } as Slot
  assert.match(when(slot), /^Tue,? 11 May · 17:30–19:00$/)
  assert.match(when(slot, false, 'de'), /^Di\.?, 11\. Mai · 17:30–19:00$/)
  const now = Date.parse('2027-05-11T12:00:00Z')
  assert.equal(relative('2027-05-11T11:30:00Z', now, 'de'), 'vor 30 Min.')
  assert.equal(relative('2027-05-10T11:30:00Z', now, 'de'), 'gestern')
  assert.equal(listingHeading({ topic: 'AI', city: 'Linz' }), 'AI events in Linz')
  assert.equal(listingHeading({ topic: 'AI', city: 'Linz' }, 'de'), 'KI-Events in Linz')
  assert.equal(listingTitle({ topic: 'AI' }, 'de'), 'Kommende KI-Events in Österreich · Iventz')
  assert.match(listingIntro([], { city: 'Linz' }, now, 'de'), /^0 kommende Events in Linz\./)
})

test('canonical links stay the same in German and data values are not translated', () => {
  const en = homeMetadata()
  const de = homeMetadata(undefined, 'de')
  assert.deepEqual(de.alternates, en.alternates)
  assert.notEqual(de.title, en.title)
  assert.equal(topicName('Culture', dictionaries.de), 'Kultur')
  assert.equal(topicName('All', dictionaries.de), 'Alle')
  assert.equal(topicName('Robotik', dictionaries.de), 'Robotik')
  assert.match(reportError('rate_limit', dictionaries.de), /Meldungen/)
})
