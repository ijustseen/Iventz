import type { Database } from './database'
import { feedToken } from './ics'

// Row-level security limits every request to the signed-in owner's single row.
async function owner(db: Database) {
  const {
    data: { session },
  } = await db.auth.getSession()
  if (!session) throw Error('Sign in again to manage your calendar link.')
  return session.user.id
}

export async function readFeed(db: Database): Promise<string | null> {
  const { data, error } = await db.from('calendar_feeds').select('token').maybeSingle()
  if (error) throw error
  return data && feedToken.test(data.token) ? data.token : null
}

export async function removeFeed(db: Database) {
  const { error } = await db
    .from('calendar_feeds')
    .delete()
    .eq('user_id', await owner(db))
  if (error) throw error
}

// The database chooses the secret. Replacing it makes the previous address stop working.
export async function createFeed(db: Database): Promise<string> {
  const user_id = await owner(db)
  const removed = await db.from('calendar_feeds').delete().eq('user_id', user_id)
  if (removed.error) throw removed.error
  const { data, error } = await db
    .from('calendar_feeds')
    .insert({ user_id })
    .select('token')
    .single()
  if (error || !feedToken.test(data.token)) throw error ?? Error('Unexpected calendar link.')
  return data.token
}
