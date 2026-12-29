import type { Database } from './database'
import { photoSrc, profileColumns, type PhotoCard } from './profile-media'

// Use the current user's normal row-level permissions. Never serialize an Auth session.
const columns = {
  profiles: profileColumns,
  reactions: 'occurrence_id,kind',
  comments: 'id,event_id,body,created',
  submissions: 'id,url,note,submitted,status,event_id,reason,draft,checked_at,candidates',
  reports: 'id,event_id,comment_id,reason,details,created,status',
  event_edits: 'id,occurrence_id,revision,patch,explanation,status,created',
  event_notices: 'id,occurrence_id,kind,fields,created,seen,reminder_at',
}
type Table = keyof typeof columns
async function readRows(db: Database, table: Table, uid: string) {
  const items: unknown[] = []
  const size = 200
  for (let start = 0; ; start += size) {
    const request = db.from(table).select(columns[table]).eq('user_id', uid)
    if (table === 'reactions') request.order('occurrence_id').order('kind')
    else if (table !== 'profiles') request.order('id')
    const { error, data } = await request.range(start, start + size - 1)
    if (error || !data) throw Error('Could not load your records.')
    items.push(...data)
    if (data.length < size) return items
  }
}

export async function accountExport(db: Database) {
  const {
    data: { user },
    error,
  } = await db.auth.getUser()
  if (error || !user) throw Error('Sign in again to request your data.')
  const [profiles, reactions, comments, submissions, reports, edits, notifications] =
    await Promise.all((Object.keys(columns) as Table[]).map((t) => readRows(db, t, user.id)))
  const {
    data: { session },
  } = await db.auth.getSession()
  if (session?.user.id !== user.id) throw Error('Account changed during export.')
  const card = profiles[0] as PhotoCard | undefined
  return {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email, created_at: user.created_at },
    profile: profiles[0] ?? null,
    photos: card ? { avatar: photoSrc(card, 'avatar'), cover: photoSrc(card, 'cover') } : {},
    reactions,
    comments,
    submissions,
    reports,
    edits,
    notifications,
  }
}
