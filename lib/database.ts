import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const connected = Boolean(url && key)
export const partial = Boolean(url) !== Boolean(key)
export function database(browser: boolean) {
  if (!url || !key) throw new Error('Supabase configuration is incomplete.')
  return createClient(url, key, {
    auth: {
      flowType: 'pkce',
      persistSession: browser,
      autoRefreshToken: browser,
      // Only /auth/callback consumes a code, once per sign-in.
      detectSessionInUrl: false,
    },
  })
}
export type Database = ReturnType<typeof database>

let browserInstance: Database | undefined
export function browserDatabase() {
  if (!connected || typeof window === 'undefined') return null
  return (browserInstance ??= database(true))
}
