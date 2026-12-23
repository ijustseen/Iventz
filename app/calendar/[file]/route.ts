import { z } from 'zod'
import { connected, database } from '@/lib/database'
import { feedToken, fileResponse, plansFile } from '@/lib/ics'
import { eventSchema, type Flags } from '@/lib/model'
import { origin } from '@/lib/seo'

export const dynamic = 'force-dynamic'

const feed = z.object({
  events: eventSchema.array(),
  flags: z.record(z.string(), z.object({ save: z.boolean(), going: z.boolean() }).partial()),
})
// The same answer for a malformed, unknown and revoked address.
const missing = () =>
  new Response('Calendar not found', {
    status: 404,
    headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  })

export async function GET(_req: Request, ctx: RouteContext<'/calendar/[file]'>) {
  const { file } = await ctx.params
  const token = file.replace(/\.ics$/, '')
  if (!connected || !feedToken.test(token)) return missing()
  const { data, error } = await database(false).rpc('calendar_feed', { feed_token: token })
  if (error) return new Response('Calendar unavailable', { status: 503 })
  if (!data) return missing()
  const parsed = feed.safeParse(data)
  if (!parsed.success) return new Response('Calendar unavailable', { status: 503 })
  const { events, flags } = parsed.data
  return fileResponse(plansFile(events, flags as Flags, origin, Date.now()), 'iventz.ics')
}
