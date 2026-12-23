import { z } from 'zod'
import type { Database } from './database'

export const reasons = {
  spam: 'Spam or advertising',
  incorrect: 'Wrong or misleading details',
  offensive: 'Harassment or hate',
  illegal: 'Possibly illegal content',
  privacy: 'Private information',
  other: 'Something else',
}
export type Reason = keyof typeof reasons
export const reasonKeys = Object.keys(reasons) as [Reason, ...Reason[]]
export const detailsLimit = 1000
export const noteLimit = 500

const reportSchema = z.object({
  id: z.string(),
  created: z.string(),
  status: z.enum(['open', 'actioned', 'dismissed', 'restored']),
  reason: z.enum(reasonKeys),
  details: z.string(),
  reporter: z.string(),
  resolved_at: z.string().nullable(),
  resolved_by: z.string().nullable(),
  event: z.object({
    id: z.string(),
    title: z.string(),
    author: z.string(),
    note: z.string(),
    summary: z.string(),
    source: z.string().nullable(),
    visible: z.boolean(),
  }),
  comment: z
    .object({
      id: z.string(),
      body: z.string(),
      created: z.string(),
      author: z.string(),
      hidden: z.boolean(),
    })
    .nullable(),
})
const entrySchema = z.object({
  id: z.number(),
  at: z.string(),
  action: z.enum(['hide', 'restore', 'dismiss']),
  note: z.string(),
  actor: z.string(),
  target: z.enum(['post', 'comment']),
  title: z.string().nullable(),
})
export type Report = z.infer<typeof reportSchema>
export type Entry = z.infer<typeof entrySchema>
export type Decision = Entry['action']
export type Board = { reports: Report[]; log: Entry[] }

export const statusLabels: Record<Report['status'], string> = {
  open: 'Open',
  actioned: 'Hidden',
  dismissed: 'Dismissed',
  restored: 'Restored',
}
export const actionLabels: Record<Decision, string> = {
  hide: 'Hid',
  restore: 'Restored',
  dismiss: 'Dismissed a report on',
}

const sameTarget = (a: Report, b: Report) =>
  a.event.id === b.event.id && (a.comment?.id ?? null) === (b.comment?.id ?? null)

// Mirrors the rules of public.moderate, which stays the authority.
export function allowed(report: Report): Decision[] {
  if (report.status === 'open') return ['hide', 'dismiss']
  return report.status === 'actioned' ? ['restore'] : []
}

// Used for the local preview without Supabase. Returns null when the decision is not allowed.
export function decide(
  board: Board,
  id: string,
  decision: Decision,
  note: string,
  at: string,
  actor = 'You',
): Board | null {
  const report = board.reports.find((r) => r.id === id)
  if (!report || !allowed(report).includes(decision)) return null
  const hidden = decision === 'hide'
  const from = decision === 'restore' ? 'actioned' : 'open'
  const status = { hide: 'actioned', dismiss: 'dismissed', restore: 'restored' } as const
  const reports = board.reports.map((r): Report => {
    if (!sameTarget(r, report)) {
      // Comment reports show whether their post is still public.
      return decision !== 'dismiss' && !report.comment && r.event.id === report.event.id
        ? { ...r, event: { ...r.event, visible: !hidden } }
        : r
    }
    const content =
      decision === 'dismiss'
        ? {}
        : r.comment
          ? { comment: { ...r.comment, hidden } }
          : { event: { ...r.event, visible: !hidden } }
    if (r.status !== from || (decision === 'dismiss' && r.id !== id)) return { ...r, ...content }
    return { ...r, ...content, status: status[decision], resolved_at: at, resolved_by: actor }
  })
  const entry: Entry = {
    id: (board.log[0]?.id ?? 0) + 1,
    at,
    action: decision,
    note: note.trim(),
    actor,
    target: report.comment ? 'comment' : 'post',
    title: report.event.title,
  }
  return { reports, log: [entry, ...board.log] }
}

export function sampleBoard(now: number): Board {
  const ago = (hours: number) => new Date(now - hours * 3600000).toISOString()
  const event = (id: string, title: string, note: string, visible = true) => ({
    id,
    title,
    author: 'Mira Novak',
    note,
    summary: 'A fictional sample event for the local preview.',
    source: 'https://example.org/' + id,
    visible,
  })
  const base = { resolved_at: null, resolved_by: null, status: 'open' as const, comment: null }
  const hackathon = event('sample-hackathon', 'AI Builders Hackathon', 'Who wants to team up?')
  return {
    reports: [
      {
        ...base,
        id: 'sample-1',
        created: ago(30),
        reason: 'spam',
        details: 'The same link is posted under several events.',
        reporter: 'Jonas',
        event: hackathon,
        comment: {
          id: 'sample-comment',
          body: 'Cheap tickets for everything at my site!',
          created: ago(32),
          author: 'Community member',
          hidden: false,
        },
      },
      {
        ...base,
        id: 'sample-2',
        created: ago(5),
        reason: 'incorrect',
        details: 'The registration deadline on the organizer page is a week earlier.',
        reporter: 'Lena',
        event: event('sample-lab', 'Computer Vision Lab', ''),
      },
      {
        ...base,
        id: 'sample-3',
        created: ago(2),
        reason: 'other',
        details: '',
        reporter: 'Community member',
        event: hackathon,
      },
      {
        ...base,
        id: 'sample-4',
        created: ago(80),
        status: 'actioned',
        resolved_at: ago(70),
        resolved_by: 'You',
        reason: 'illegal',
        details: 'Sells counterfeit tickets.',
        reporter: 'Jonas',
        event: event('sample-resale', 'Ticket resale night', 'DM me for tickets', false),
      },
    ],
    log: [
      {
        id: 1,
        at: ago(70),
        action: 'hide',
        note: 'Counterfeit tickets',
        actor: 'You',
        target: 'post',
        title: 'Ticket resale night',
      },
    ],
  }
}

const stamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Vienna',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
export const moment = (instant: string) => stamp.format(new Date(instant))

export function reportError(message: string | undefined) {
  if (message?.includes('rate_limit'))
    return 'You have sent many reports in the last hour. Please try again later.'
  if (message?.includes('not_found')) return 'This content is no longer available.'
  return 'Could not send the report. Check your connection and try again.'
}
export function decisionError(message: string | undefined, code?: string) {
  if (code === '42501' || message?.includes('insufficient_privilege'))
    return 'Your account does not have the admin role.'
  if (message?.includes('conflict'))
    return 'This report was already handled. The list has been refreshed.'
  if (message?.includes('not_found')) return 'This report no longer exists.'
  return 'Could not save the decision. Check your connection and try again.'
}

export async function sendReport(
  db: Database,
  target: { event: string; comment?: string },
  reason: Reason,
  details: string,
) {
  const { error } = await db.rpc('report_content', {
    event: target.event,
    category: reason,
    message: details,
    reply: target.comment ?? null,
  })
  if (error) throw Error(reportError(error.message))
}
export async function isAdmin(db: Database) {
  const { data, error } = await db.rpc('is_admin')
  if (error) throw error
  return data === true
}
export async function loadBoard(db: Database): Promise<Board> {
  const [open, resolved, log] = await Promise.all([
    db.rpc('moderation_queue', { resolved: false }),
    db.rpc('moderation_queue', { resolved: true }),
    db.rpc('moderation_history'),
  ])
  const failed = open.error ?? resolved.error ?? log.error
  if (failed) throw failed
  return {
    reports: reportSchema.array().parse([...open.data, ...resolved.data]),
    log: entrySchema.array().parse(log.data),
  }
}
export async function sendDecision(db: Database, id: string, decision: Decision, note: string) {
  const { error } = await db.rpc('moderate', { report: id, decision, reason_note: note })
  if (error) throw Error(decisionError(error.message, error.code))
}
