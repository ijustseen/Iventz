import { clock, type Choice } from './model'
import { eventPath } from './discovery'

const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Vienna',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function postPreview({ event, slot }: Choice) {
  const start = date.format(new Date(slot.start)) + ' · ' + clock(slot.start) + ' Vienna time'
  const place = [...new Set([event.venue, event.city].filter(Boolean))].join(', ')
  return {
    title: event.title.replace(/\s+/g, ' ').trim() + ' · Iventz',
    description: [slot.status === 'cancelled' ? 'Cancelled' : '', start, place]
      .filter(Boolean)
      .join(' · '),
  }
}

export function eventTitle({ event, slot }: Choice) {
  const title = event.title.replace(/\s+/g, ' ').trim()
  const city = event.city.trim()
  return [
    title,
    city && !title.toLowerCase().includes(city.toLowerCase()) ? city : '',
    event.slots.length > 1 ? date.format(new Date(slot.start)) + ' ' + clock(slot.start) : '',
    'Iventz',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function sharePost(choice: Choice, origin: string) {
  // Build a fresh public link even when sharing from a private calendar or profile.
  const url = new URL(eventPath(choice), origin)
  const { title, description } = postPreview(choice)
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
