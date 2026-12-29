'use client'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Suspense, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { googleId } from '@/lib/google-analytics'
import { GoogleAnalytics } from './google-analytics'
import { safeUrl } from '@/lib/monitoring'
import { consentEvent, readCookie, statisticsAllowed } from '@/lib/preferences'

// Checked again for every event, so a withdrawal applies without a reload.
function send<T extends { url: string }>(event: T) {
  if (!statisticsAllowed(readCookie)) return null
  const url = new URL(event.url, location.origin)
  if (url.pathname === '/admin' || location.pathname === '/admin') return null
  return { ...event, url: url.origin + safeUrl(url.pathname + url.search) }
}

export function Telemetry() {
  return googleId ? (
    <Suspense fallback={null}>
      <GoogleAnalytics />
    </Suspense>
  ) : (
    <VercelTelemetry />
  )
}

// Nothing is loaded from Vercel until the visitor allows anonymous statistics.
function VercelTelemetry() {
  const pathname = usePathname()
  const [allowed, setAllowed] = useState(false)
  // Loading speed describes the page load itself, so it needs a permission given before it.
  const [fromStart, setFromStart] = useState(false)
  useEffect(() => {
    const sync = () => setAllowed(statisticsAllowed(readCookie))
    const timer = setTimeout(() => {
      sync()
      setFromStart(statisticsAllowed(readCookie))
    }, 0)
    window.addEventListener(consentEvent, sync)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(consentEvent, sync)
    }
  }, [])
  if (!allowed || pathname === '/admin') return null
  return (
    <>
      <Analytics beforeSend={send} />
      {fromStart && <SpeedInsights beforeSend={send} />}
    </>
  )
}
