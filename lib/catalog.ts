import { connected, database, partial } from './database'
import { eventSchema, type Listing, type Activity } from './model'
import { samples } from './samples'
import { cache } from 'react'
import { sessionId } from './discovery'

// Match a single occurrence while retaining the other dates of the same post.
// Filtering the slots embed itself would remove the date switcher.
export async function singleEvent(target: { slug: string } | { event: string }, now = Date.now()) {
  const bySlot = 'slug' in target
  const id = bySlot ? sessionId(target.slug) : target.event
  if (!id || !eventSchema.shape.id.safeParse(id).success) return
  if (!connected) {
    const demo = await catalog(now)
    return demo.events.find((event) =>
      bySlot ? event.slots.some((slot) => slot.id === id) : event.id === id,
    )
  }
  const table = database(false).from('events')
  const query = bySlot
    ? table.select('*,slots:occurrences(*),target:occurrences!inner(id)').eq('target.id', id)
    : table.select('*,slots:occurrences(*)').eq('id', id)
  const { data, error } = await query
    .eq('origin', 'community')
    .order('start', { referencedTable: 'slots' })
    .maybeSingle()
  if (error) throw error
  return data?.slots?.length ? eventSchema.parse(data) : undefined
}

// Share one snapshot between the page and its metadata, never across requests.
export const loadCatalog = cache(async () => {
  const now = Date.now()
  return { now, ...(await catalog(now)) }
})

export async function catalog(now: number) {
  if (!connected) {
    if (partial || (process.env.VERCEL && process.env.IVENTZ_PREVIEW !== 'true')) {
      throw new Error('Set Supabase configuration or opt in to preview mode.')
    }
    return samples(now)
  }
  const db = database(false)
  const events: Listing[] = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await db
      .from('events')
      .select('*,slots:occurrences(*)')
      .eq('origin', 'community')
      .order('id')
      .order('start', { referencedTable: 'slots' })
      .range(offset, offset + 99)
    if (error) throw error
    events.push(...eventSchema.array().parse(data.filter((row) => row.slots.length)))
    if (data.length < 100) break
  }
  return { events, activity: {} as Record<string, Activity> }
}
