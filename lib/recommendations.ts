import {
  active,
  eventLocation,
  locationKey,
  openDeadline,
  topics,
  type Choice,
  type Flags,
  type Listing,
  type Profile,
} from './model'

type Preferences = Pick<Profile, 'interests' | 'city' | 'flags'>
type Reason = 'interest' | 'local' | 'topic' | 'tag' | 'author' | 'format' | 'deadline'
export type Suggestion = { choice: Choice; reason?: { kind: Reason; value: string } }

const day = 86_400_000
const key = (text: string) => text.trim().toLowerCase().replace(/^#/, '')
const topicKey = (topic: string) => {
  const name = key(topic)
  if (name === 'tech') return 'technology'
  if (['artificial intelligence', 'ki', 'künstliche intelligenz'].includes(name)) return 'ai'
  return name
}

// Use the same labels for existing profile choices and new suggestions from the catalog.
export function interestNames(labels: readonly string[]) {
  const known = new Map(topics.map((name) => [topicKey(name), name]))
  const names = new Map<string, string>()
  for (const label of labels) {
    const id = topicKey(label)
    if (id && !names.has(id)) names.set(id, known.get(id) ?? label)
  }
  return [...names.values()]
}

function affinities(events: Listing[], flags: Flags, now: number) {
  const weights = new Map<string, number>()
  const planned = new Map<string, number>()
  for (const event of events) {
    // Take one signal per post. A past visit should not bury the next edition.
    let weight = 0
    let seen = 0
    for (const slot of event.slots) {
      const mark = flags[slot.id]
      if (!mark || slot.status === 'cancelled') continue
      const reaction = mark.going ? 3 : mark.save ? 2 : mark.like ? 1 : 0
      const elapsed = Math.max(0, now - Date.parse(slot.end ?? slot.start))
      weight = Math.max(weight, reaction / (1 + elapsed / (90 * day)))
      if (active(slot, now)) seen = Math.max(seen, reaction)
    }
    if (!weight) continue
    if (seen) planned.set(event.id, seen)
    const add = (field: string) => weights.set(field, (weights.get(field) ?? 0) + weight)
    add('topic:' + topicKey(event.topic))
    add('format:' + key(event.type))
    if (event.author_key) add('author:' + event.author_key)
    for (const tag of new Set(event.tags?.map(key))) {
      if (tag && topicKey(tag) !== topicKey(event.topic)) add('tag:' + tag)
    }
  }
  return { weights, planned }
}

// Break up runs only among close matches. Bound the work even in a single-topic catalog.
function diversify(posts: (Suggestion & { score: number })[]) {
  for (let i = 1; i < posts.length; i++) {
    const previous = posts[i - 1].choice.event
    const repeated = i > 1 && posts[i - 2].choice.event.topic === previous.topic
    let best = i
    let bestScore = -Infinity
    for (let j = i; j < Math.min(i + 8, posts.length); j++) {
      if (posts[j].score < bestScore) break
      const event = posts[j].choice.event
      const score =
        posts[j].score -
        (previous.author_key && event.author_key === previous.author_key ? 3 : 0) -
        (repeated && event.topic === previous.topic ? 2 : 0)
      if (score > bestScore) {
        best = j
        bestScore = score
      }
    }
    if (best !== i) {
      const next = posts[best]
      posts.copyWithin(i + 1, i, best)
      posts[i] = next
    }
  }
  return posts
}

// Choices already contain one upcoming session per post, ordered by date and filtered
// by the visitor's explicit location. Reactions may refer to older, still visible posts.
export function rankFeed(
  choices: Choice[],
  events: Listing[],
  now: number,
  preferences: Preferences,
  latest: boolean,
): Suggestion[] {
  if (latest)
    return [...choices]
      .sort((a, b) => Date.parse(b.event.published) - Date.parse(a.event.published))
      .map((choice) => ({ choice }))
  if (!preferences.interests.length) return choices.map((choice) => ({ choice }))

  const interests = new Set(preferences.interests.map(topicKey))
  const city = locationKey(preferences.city)
  const { weights, planned } = affinities(events, preferences.flags, now)
  const posts = choices.map((choice) => {
    const { event, slot } = choice
    const topic = topicKey(event.topic)
    const tags = event.tags ?? []
    const seen = planned.get(event.id) ?? 0
    const affinity = (field: string) => (seen ? 0 : Math.min(4, weights.get(field) ?? 0))
    const interest = [event.topic, ...tags].find((name) => interests.has(topicKey(name)))
    const local = city && city === locationKey(eventLocation(event))
    const due = openDeadline(slot, now)
    const closing = due && Date.parse(due) - now < 3 * day
    const signals: [number, Reason, string][] = [
      [interest ? (interest === event.topic ? 8 : 6) : 0, 'interest', interest ?? ''],
      [local ? 3 : 0, 'local', event.city],
      [affinity('topic:' + topic), 'topic', event.topic],
      [affinity('author:' + event.author_key) * 0.75, 'author', ''],
      [affinity('format:' + key(event.type)) * 0.4, 'format', event.type],
      [closing ? 2 : 0, 'deadline', ''],
    ]
    // One best matching tag regardless of how many labels the author added.
    const bestTag = tags
      .map((tag) => [affinity('tag:' + key(tag)), tag] as const)
      .sort((a, b) => b[0] - a[0])[0]
    if (bestTag) signals.push([bestTag[0], 'tag', bestTag[1]])
    const [weight, kind, value] = signals.reduce((a, b) => (b[0] > a[0] ? b : a))
    const daysAway = Math.max(0, (Date.parse(slot.start) - now) / day)
    const age = Math.max(0, (now - Date.parse(event.published)) / day)
    const score =
      signals.reduce((sum, signal) => sum + signal[0], 0) +
      2 / (1 + daysAway / 7) +
      1 / (1 + age / 3) -
      [0, 1, 3, 10][seen] -
      (slot.due && !due ? 6 : 0)
    return { choice, score, reason: weight ? { kind, value } : undefined }
  })
  return diversify(posts.sort((a, b) => b.score - a.score))
}
