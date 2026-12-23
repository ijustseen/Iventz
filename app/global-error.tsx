'use client'
import { useEffect } from 'react'
import { reportError } from '@/lib/monitoring'

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error])
  return (
    <html lang="en">
      <body
        style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem 1.5rem', textAlign: 'center' }}
      >
        <title>Something went wrong · Iventz</title>
        <h1>We couldn’t load this page</h1>
        <p>Please try again in a moment.</p>
        <button onClick={() => retry()}>Try again</button>
      </body>
    </html>
  )
}
