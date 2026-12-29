import { clock, dayKey, type Choice, type Listing, type Slot, type Flags } from './model'
import type { Database } from './database'

export const fields = [
  'note',
  'title',
  'summary',
  'venue',
  'city',
  'organizer',
  'price',
  'start',
  'end',
  'due',
  'kind',
  'status',
] as const
export type Field = (typeof fields)[number]
type Facts = Pick<
  Listing,
  'title' | 'note' | 'summary' | 'city' | 'venue' | 'organizer' | 'price'
> &
  Pick<Slot, 'start' | 'end' | 'due' | 'kind' | 'status'>
export type Patch = Partial<Facts>
export type Proposal = {
  id: string
  starts_at: string
  title: string
  slot: string
  revision: number
  source: string | null
  patch: Patch
  original: Patch
  explanation: string
  created: string
}
export type Notice = {
  id: string
  title: string
  slot: string
  fields: Field[]
  kind: 'cancelled' | 'changed' | 'accepted' | 'declined' | 'superseded' | 'deadline'
  seen: boolean
  created: string
  reminder_at: string | null
}
export type Inbox = { pending: Proposal[]; notices: Notice[] }
export type ChangeRequest = {
  slot: string
  revision: number
  action: 'edit' | 'suggest' | 'accept' | 'decline'
  patch: Patch
  explanation?: string
  edit?: string
}
export const editErrors = [
  'invalid_change',
  'invalid_reason',
  'no_change',
  'already_pending',
  'stale_revision',
  'unavailable',
  'not_allowed',
  'rate_limit',
  'failed',
] as const
export function editError(code?: string) {
  return editErrors.find((x) => x === code) ?? 'failed'
}
export async function sendChange(db: Database, request: ChangeRequest) {
  const { error } = await db.rpc('change_event', {
    p_slot: request.slot,
    p_revision: request.revision,
    p_action: request.action,
    p_patch: request.patch,
    p_explanation: request.explanation ?? '',
    p_edit: request.edit ?? null,
  })
  if (error) throw new Error(editError(error.code === '23505' ? 'invalid_change' : error.message))
}
export function facts({ event, slot }: Choice): Facts {
  const { title, summary, organizer, city, venue, price, note } = event
  const { start, end, due, kind, status } = slot
  return { title, summary, organizer, city, venue, price, note, start, end, due, kind, status }
}
export const wallTime = (iso: string | null) => (iso ? dayKey(iso) + 'T' + clock(iso) : '')
async function instant(value: string, previous: string | null) {
  if (value === wallTime(previous)) return previous
  if (!value) return null
  try {
    const { Temporal } = await import('@js-temporal/polyfill')
    return Temporal.PlainDateTime.from(value)
      .toZonedDateTime('Europe/Vienna', { disambiguation: 'reject' })
      .toInstant()
      .toString()
  } catch {
    throw new Error('invalid_change')
  }
}
export async function formPatch(data: FormData, choice: Choice, own: boolean): Promise<Patch> {
  const old = facts(choice)
  const read = (name: string) => String(data.get(name) ?? '').trim()
  const start = await instant(read('start'), old.start)
  const end = await instant(read('end'), old.end)
  const due = await instant(read('due'), old.due)
  if (
    !start ||
    (end && Date.parse(end) <= Date.parse(start)) ||
    (due && Date.parse(due) >= Date.parse(start))
  )
    throw new Error('invalid_change')
  const next: Facts = {
    title: read('title'),
    summary: read('summary'),
    venue: read('venue'),
    city: read('city'),
    organizer: read('organizer'),
    note: own ? read('note') : old.note,
    price: read('price') ? Number(read('price')) : null,
    start,
    end,
    due,
    kind: due ? (read('kind') === 'application' ? 'application' : 'registration') : null,
    status: read('status') === 'cancelled' ? 'cancelled' : 'scheduled',
  }
  const changes = fields.filter((k) => next[k] !== old[k])
  if (!changes.length) throw new Error('no_change')
  if (
    next.title.length < 3 ||
    !next.venue ||
    !next.city ||
    changes.some((k) => /https?:\/\/|www\.|@/i.test(String(next[k])))
  )
    throw new Error('invalid_change')
  if (!own && (read('explanation').length < 3 || /https?:\/\/|www\.|@/i.test(read('explanation'))))
    throw new Error('invalid_reason')
  return Object.fromEntries(changes.map((k) => [k, next[k]]))
}
export function applyChange(event: Listing, change: ChangeRequest): Listing {
  const { start, end, due, kind, status, ...post } = change.patch
  const session = { start, end, due, kind, status }
  const updated = event.slots.map((slot) =>
    slot.id !== change.slot
      ? slot
      : {
          ...slot,
          ...Object.fromEntries(Object.entries(session).filter(([, v]) => v !== undefined)),
          ...(due !== undefined || kind !== undefined ? { due_label: null, due_source: null } : {}),
        },
  )
  return {
    ...event,
    ...post,
    revision: change.revision + 1,
    slots: updated.sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
  }
}

export function demoInbox(events: Listing[], flags: Flags, read: string[], now: number): Inbox {
  const notices: Notice[] = []
  for (const e of events)
    for (const s of e.slots) {
      if (!s.due || s.status !== 'scheduled' || !(flags[s.id]?.going || flags[s.id]?.save)) continue
      const remaining = Date.parse(s.due) - now
      if (remaining <= 0 || remaining > 72 * 3600000) continue
      const id = s.id + ':' + s.due
      notices.push({
        id,
        slot: s.id,
        kind: 'deadline',
        title: e.title,
        seen: read.includes(id),
        reminder_at: s.due,
        created: e.published,
        fields: [],
      })
    }
  return { pending: [], notices }
}
