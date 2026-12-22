import type { Listing } from './model'

const key = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const remote = new Set([
  'online',
  'virtual',
  'remote',
  'hybrid',
  'webinar',
  'tba',
  'tbd',
  'unknown',
  '',
])

export function communityBadges(posts: Listing[], likes: number) {
  // The caller supplies the same visible, credited listings used in the profile.
  // Do not infer attendance, interests or relationships from a private account.
  const cities = new Set(posts.map((p) => key(p.city)).filter((name) => !remote.has(name)))
  const topics = new Set(posts.map((p) => key(p.topic)).filter(Boolean))
  const count = new Set(posts.map((p) => p.id)).size
  return [
    { id: 'first', name: 'First find', rule: 'Share your first event.', value: count, goal: 1 },
    {
      id: 'cities',
      name: 'City scout',
      rule: 'Share events in 2 different cities.',
      value: cities.size,
      goal: 2,
    },
    {
      id: 'topics',
      name: 'All-rounder',
      rule: 'Share events across 3 topics.',
      value: topics.size,
      goal: 3,
    },
    { id: 'curator', name: 'Curator', rule: 'Share 5 events.', value: count, goal: 5 },
    {
      id: 'favorite',
      name: 'Crowd favorite',
      rule: 'Receive 10 likes across your posts.',
      value: likes,
      goal: 10,
    },
  ] as const
}
