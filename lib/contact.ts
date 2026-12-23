import { z } from 'zod'
import { operator } from './site'
import en from './i18n/en'
import type { Dictionary } from './i18n'

export const topics = en.contact.topics
export type Topic = keyof typeof topics
export function topicFrom(raw: string | null): Topic {
  return raw && Object.hasOwn(topics, raw) ? (raw as Topic) : 'help'
}

// Never include the user's current query string, a sign-in code, or a private tab in a report.
export function reportPath(target: { event: string; comment?: string } | { member: string }) {
  const query = new URLSearchParams({ topic: 'report' })
  if ('member' in target) query.set('member', target.member)
  else {
    query.set('event', target.event)
    if (target.comment) query.set('comment', target.comment)
  }
  return '/contact?' + query.toString()
}
export function reportedLocation(query: URLSearchParams, origin: string) {
  const valid = (name: string) => z.uuid().safeParse(query.get(name)).data
  const member = valid('member'),
    event = valid('event'),
    comment = valid('comment')
  if (member) return origin + '/?view=profile&member=' + member
  if (!event) return ''
  return origin + '/?event=' + event + (comment ? '#comment-' + comment : '')
}
export function draftMail(topic: Topic, body: string, t: Dictionary = en) {
  return (
    'mailto:' +
    operator.email +
    '?subject=' +
    encodeURIComponent('Iventz · ' + t.contact.topics[topic]) +
    '&body=' +
    encodeURIComponent(body)
  )
}
