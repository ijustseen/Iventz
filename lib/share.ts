import { clock, type Choice } from './model'
import { eventPath } from './discovery'
import { dateLocales, dictionaries, type Locale } from './i18n'

const day = (instant: string, locale: Locale) =>
  new Date(instant).toLocaleDateString(dateLocales[locale], {
    timeZone: 'Europe/Vienna',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

export function postPreview({ event, slot }: Choice, locale: Locale = 'en') {
  const { common } = dictionaries[locale]
  const start = day(slot.start, locale) + ' · ' + clock(slot.start) + ' ' + common.viennaTime
  const place = [...new Set([event.venue, event.city].filter(Boolean))].join(', ')
  return {
    title: event.title.replace(/\s+/g, ' ').trim() + ' · Iventz',
    description: [slot.status === 'cancelled' ? common.cancelled : '', start, place]
      .filter(Boolean)
      .join(' · '),
  }
}

export function eventTitle({ event, slot }: Choice, locale: Locale = 'en') {
  const title = event.title.replace(/\s+/g, ' ').trim()
  const city = event.city.trim()
  return [
    title,
    city && !title.toLowerCase().includes(city.toLowerCase()) ? city : '',
    event.slots.length > 1 ? day(slot.start, locale) + ' ' + clock(slot.start) : '',
    'Iventz',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function sharePost(choice: Choice, origin: string, locale: Locale = 'en') {
  // Build a fresh public link even when sharing from a private calendar or profile.
  const url = new URL(eventPath(choice), origin)
  const { title, description } = postPreview(choice, locale)
  const text = title + '\n' + description
  const message = text + '\n' + url.href
  return {
    url: url.href,
    native: { title, text, url: url.href },
    telegram: 'https://t.me/share/url?' + new URLSearchParams({ url: url.href, text }),
    whatsapp: 'https://wa.me/?text=' + encodeURIComponent(message),
    email: 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(message),
  }
}
