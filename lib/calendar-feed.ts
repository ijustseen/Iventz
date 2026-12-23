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

// The database chooses the secret and swaps it in one statement, so a failed request
// leaves the previous address working.
export async function createFeed(db: Database): Promise<string> {
  const { data, error } = await db.rpc('replace_calendar_feed')
  if (error || typeof data !== 'string' || !feedToken.test(data))
    throw error ?? Error('Unexpected calendar link.')
  return data
}
