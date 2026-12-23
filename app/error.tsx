'use client'
import { useEffect } from 'react'
import { reportError } from '@/lib/monitoring'

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportError(error), [error])
  return (
    <main id="main-content" className="empty justify-center">
      <h1>We couldn’t load this page</h1>
      <p className="helper">Please try again in a moment.</p>
      <button className="primary" onClick={() => retry()}>
        Try again
      </button>
    </main>
  )
}
