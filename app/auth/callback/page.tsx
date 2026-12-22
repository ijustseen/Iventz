'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { browserDatabase } from '@/lib/database'
import { callbackPath, finishSignIn } from '@/lib/auth'

async function complete() {
  const url = new URL(location.href)
  const params = url.searchParams
  const fragment = new URLSearchParams(url.hash.slice(1))
  const code = params.get('code')
  history.replaceState(history.state, '', callbackPath)
  if (params.has('error') || fragment.has('error') || !code) return false
  const db = browserDatabase()
  if (!db) return false
  const result = await db.auth.exchangeCodeForSession(code)
  if (result.error || !result.data.session) return false
  location.replace(finishSignIn())
  return true
}

export default function Callback() {
  const exchange = useRef<Promise<boolean> | null>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    // An authorization code is single-use, even when React replays the effect.
    exchange.current ??= complete().catch(() => false)
    void exchange.current.then((ok) => {
      if (active && !ok) fail(true)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <main id="main-content" className="empty justify-center" aria-live="polite">
      <div className="panel stack max-w-sm">
        <h1>Iventz</h1>
        {failed ? (
          <>
            <h2>Sign-in was not completed</h2>
            <p>
              Try signing in again. For email sign-in, open the newest link in the same browser
              where you requested it.
            </p>
            <Link className="primary" href="/">
              Back to Iventz
            </Link>
          </>
        ) : (
          <p>Signing you in…</p>
        )}
      </div>
    </main>
  )
}
