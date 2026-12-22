import { z } from 'zod'
import { operator } from './site'

export const topics = {
  help: 'General question',
  correction: 'Correct an event',
  report: 'Report content',
  illegal: 'Notice of illegal content',
  copyright: 'Copyright or other rights',
  appeal: 'Appeal a decision',
  privacy: 'Privacy or data rights',
  deletion: 'Delete my account',
  accessibility: 'Accessibility feedback',
  security: 'Security concern',
}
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
export function draftMail(topic: Topic, body: string) {
  return (
    'mailto:' +
    operator.email +
    '?subject=' +
    encodeURIComponent('Iventz · ' + topics[topic]) +
    '&body=' +
    encodeURIComponent(body)
  )
}
