import type { Database } from './database'
import { dayKey, eventSchema, monthStart, type Flags, type Listing } from './model'

// The detail page already has the complete event being viewed. Fetch only
// other saved/going dates so a new Going can still be checked for overlap.
export async function otherPlans(db: Database, post: Listing, flags: Flags, signal: AbortSignal) {
  const current = new Set(post.slots.map((slot) => slot.id))
  const ids = Object.keys(flags).filter(
    (id) => !current.has(id) && (flags[id].going || flags[id].save),
  )
  const events: Listing[] = []
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db
      .from('events')
      .select('*,slots:occurrences!inner(*)')
      .eq('origin', 'community')
      .in('slots.id', ids.slice(i, i + 50))
      .order('start', { referencedTable: 'slots' })
      .abortSignal(signal)
    if (error) throw error
    events.push(...eventSchema.array().parse(data))
  }
  return events
}

// A guest sees dates in this Vienna month and the next three public events.
// Stop at the first later date once the three agenda rows are filled.
export async function upcoming(db: Database, now: number, signal: AbortSignal) {
  const nextMonth = monthStart(dayKey(new Date(now)), 1)
  const events = new Map<string, Listing>()
  const batch = 12
  for (let i = 0; ; i += batch) {
    const { data, error } = await db
      .from('occurrences')
      .select('*,event:events!inner(*)')
      .eq('event.origin', 'community')
      .eq('status', 'scheduled')
      .gte('start', new Date(now).toISOString())
      .order('start')
      .order('id')
      .range(i, i + batch - 1)
      .abortSignal(signal)
    if (error) throw error
    for (const { event, ...slot } of data) {
      if (events.size >= 3 && dayKey(slot.start) >= nextMonth) return [...events.values()]
      if (!events.has(event.id))
        events.set(event.id, eventSchema.parse({ ...event, slots: [slot] }))
    }
    if (data.length < batch) return [...events.values()]
  }
}
