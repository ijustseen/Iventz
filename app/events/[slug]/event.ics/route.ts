import { singleEvent } from '@/lib/catalog'
import { connected } from '@/lib/database'
import { eventBySlug } from '@/lib/discovery'
import { eventFile, fileResponse } from '@/lib/ics'
import { origin } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: RouteContext<'/events/[slug]/event.ics'>) {
  const { slug } = await ctx.params
  const now = Date.now()
  const event = await singleEvent({ slug }, now)
  const choice = event && eventBySlug([event], slug)
  if (!choice) return new Response('Event not found', { status: 404 })
  // Sample events exist only on the host that serves the demo.
  const site = connected ? origin : new URL(req.url).origin
  return fileResponse(eventFile(choice, site, now), 'iventz-event.ics')
}
