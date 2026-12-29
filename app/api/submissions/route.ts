import { z } from 'zod'
import { database, connected } from '@/lib/database'
import { catalog } from '@/lib/catalog'
import {
  assistedSource,
  cityFeed,
  publicLink,
  canRecheckLuma,
  type Submission,
  type ImportDraft,
} from '@/lib/model'
import {
  importEvent,
  prepareAnnouncement,
  type Review,
  type SourceGroup,
} from '@/lib/import/universal'

export const runtime = 'nodejs'
export const maxDuration = 45

const details = z.strictObject({
  title: z.string().trim().min(3).max(200),
  venue: z.string().trim().min(1).max(180),
  organizer: z.string().trim().max(140),
  city: z.string().trim().min(1).max(90),
  start: z.iso.datetime({ local: true }),
  end: z.union([z.iso.datetime({ local: true }), z.literal('')]),
  due: z.iso.datetime({ local: true }).optional(),
  kind: z.enum(['application', 'registration']).optional(),
  due_label: z.string().trim().max(60).optional(),
  price: z.number().min(0).max(99999).nullable(),
})
const extra = z.union([
  z.strictObject({ links: z.array(z.string().max(2048)).min(1).max(2) }),
  z.strictObject({ post: z.string().trim().min(1).max(8000), allowAI: z.boolean().optional() }),
  z.strictObject({ details }),
])
const input = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('check'),
      url: z.string().max(2048),
      note: z.string().trim().max(280),
      extra: extra.optional(),
    })
    .strict(),
  z.object({ action: z.literal('share'), id: z.uuid() }).strict(),
  z.strictObject({
    action: z.literal('announce'),
    id: z.uuid(),
    details,
    summary: z.string().trim().min(1).max(260),
  }),
])

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function body(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return null
  const reader = req.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > 40000) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export async function POST(req: Request) {
  const auth = req.headers.get('authorization')
  // Reject anything that cannot be a session JWT before it reaches the auth service.
  if (!auth || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || auth.length > 4096)
    return reply({ error: 'sign_in' }, 401)
  const key = process.env.IVENTZ_IMPORT_TOKEN
  if (!connected || !key) return reply({ error: 'not_configured' }, 503)
  const parsed = input.safeParse(await body(req).catch(() => null))
  if (!parsed.success) return reply({ error: 'invalid' }, 400)
  const data = parsed.data
  const url = data.action === 'check' ? publicLink(data.url) : null
  if (data.action === 'check' && !url) return reply({ error: 'invalid' }, 400)
  if (url && cityFeed(url)) return reply({ error: 'city_paused' }, 400)
  try {
    const db = database(false)
    const user = await db.auth.getUser(auth.slice(7))
    if (user.error || !user.data.user) return reply({ error: 'sign_in' }, 401)
    const rpc = async (
      params: object,
    ): Promise<{
      item: Submission
      process: boolean
      group?: SourceGroup
      previous?: ImportDraft
    }> => {
      const { data, error } = await db
        .rpc('import_link', params)
        .setHeader('Authorization', auth)
        .setHeader('x-iventz-import', key)
      if (error) throw Error(error.message === 'rate_limit' ? 'rate_limit' : 'storage')
      return data
    }
    if (data.action === 'share') {
      const { item } = await rpc({ action: 'share', submission: data.id })
      return reply({ item })
    }
    if (data.action === 'announce') {
      const now = Date.now()
      const { events } = await catalog(now)
      const result = prepareAnnouncement(data.details, data.summary, events, now)
      if (!result) return reply({ error: 'invalid' }, 400)
      const { fields, ...analysis } = result
      const { item } = await rpc({ action: 'announce', submission: data.id, analysis })
      if (item.status === 'pending' && fields) item.fields = fields
      return reply({ item })
    }
    if (data.extra && 'links' in data.extra) {
      const links = data.extra.links.map(publicLink)
      if (
        assistedSource(url!) ||
        links.some((l) => !l || assistedSource(l)) ||
        new Set([url, ...links]).size !== links.length + 1
      )
        return reply({ error: 'invalid' }, 400)
      data.extra.links = links as string[]
    }
    let started = await rpc({
      action: data.extra && !('links' in data.extra) ? 'supplement' : 'start',
      link: url,
      message: data.note,
    })
    // Lists and incomplete details are transient. An explicit retry re-reads the
    // source under the existing database limits, including after visibility changes.
    if (
      !started.process &&
      started.item.status === 'pending' &&
      (started.item.reason === 'multiple_events' || canRecheckLuma(started.item)) &&
      !assistedSource(url!)
    )
      started = await rpc({ action: 'supplement', link: url, message: data.note })
    if (!started.process) return reply({ item: started.item })
    let result: Review
    try {
      const now = Date.now()
      const { events } = await catalog(now)
      result = await importEvent(url!, data.extra, events, now, undefined, {
        group: started.group,
        previous: started.previous,
      })
    } catch {
      result = { reason: 'source_unavailable' }
    }
    const { fields, choices, ...analysis } = result
    const { item } = await rpc({ action: 'finish', submission: started.item.id, analysis })
    if (item.status === 'pending' && fields) item.fields = fields
    // An empty list means that this check found no separate event pages.
    if (item.status === 'pending' && item.reason === 'multiple_events') item.choices = choices ?? []
    return reply({ item })
  } catch (error) {
    if (error instanceof Error && error.message === 'rate_limit')
      return reply({ error: 'rate_limit' }, 429)
    return reply({ error: 'unavailable' }, 503)
  }
}
