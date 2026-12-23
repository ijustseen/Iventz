import { connected, database, partial } from './database'
import { eventSchema, type Listing, type Activity } from './model'
import { samples } from './samples'
import { cache } from 'react'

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
      .order('start', { referencedTable: 'occurrences' })
      .range(offset, offset + 99)
    if (error) throw error
    events.push(...eventSchema.array().parse(data.filter((row) => row.slots.length)))
    if (data.length < 100) break
  }
  return { events, activity: {} as Record<string, Activity> }
}
