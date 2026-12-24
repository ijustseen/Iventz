'use client'
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { analyticsPage, googleId } from '@/lib/google-analytics'
import { consentEvent, decision, readCookie, writeCookie } from '@/lib/preferences'

declare global {
  interface Window {
    dataLayer?: IArguments[]
    [key: `ga-disable-${string}`]: boolean
  }
}

// The Google tag expects the arguments object, including commands sent before it is ready.
function gtag(...args: unknown[]): void
function gtag() {
  const layer = (window.dataLayer ??= [])
  // eslint-disable-next-line prefer-rest-params
  layer.push(arguments)
}

const disabled = `ga-disable-${googleId}` as const
let scriptState: 'idle' | 'loading' | 'ready' = 'idle'
let configured = false
let pendingStart: number | undefined
let previous = ''

function discardPendingConfig() {
  if (pendingStart === undefined) return
  window.dataLayer?.splice(pendingStart, 3)
  pendingStart = undefined
  configured = false
}

function clearCookies() {
  for (const name of ['_ga', '_ga_' + googleId.slice(2)]) {
    if (readCookie(name) !== undefined) writeCookie(name, '', 0)
  }
}

function sync() {
  const consent = decision(readCookie)
  const url = new URL(location.href)
  const page = analyticsPage(url)
  if (!consent?.statistics || !page) {
    window[disabled] = true
    discardPendingConfig()
    previous = ''
    if (!consent?.statistics) clearCookies()
    return
  }
  if (previous === url.pathname + page.path) return
  window[disabled] = false

  const fields = {
    page_location: url.origin + page.path,
    page_title: page.title + ' | Iventz',
    page_referrer: document.referrer && !previous ? new URL(document.referrer).origin : '',
  }
  // Queue privacy settings and disable the automatic first view before gtag.js runs.
  if (!configured) {
    if (scriptState !== 'ready') pendingStart = window.dataLayer?.length ?? 0
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    })
    gtag('js', new Date())
    gtag('config', googleId, {
      ...fields,
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'none',
      cookie_update: false,
      cookie_expires: consent.remaining,
      cookie_flags: location.protocol === 'https:' ? 'SameSite=Lax;Secure' : 'SameSite=Lax',
    })
    configured = true
  }
  if (scriptState === 'idle') {
    scriptState = 'loading'
    const script = document.createElement('script')
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + googleId
    script.onload = () => {
      scriptState = 'ready'
      pendingStart = undefined
      sync() // Consent or route may have changed while the script loaded.
    }
    script.onerror = () => {
      discardPendingConfig()
      script.remove()
      scriptState = 'idle'
    }
    document.head.append(script)
    return
  }
  if (scriptState === 'loading') return
  gtag('set', fields)
  gtag('event', 'page_view', { ...fields, send_to: googleId })
  previous = url.pathname + page.path
}

export function GoogleAnalytics() {
  const path = usePathname()
  const params = useSearchParams()
  useEffect(() => {
    const channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(consentEvent) : null
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      sync()
      const consent = decision(readCookie)
      // JS timers cannot wait the full 180 days in one go.
      if (consent?.statistics)
        timer = setTimeout(refresh, Math.min(consent.remaining, 86400) * 1000)
    }
    function changed() {
      refresh()
      channel?.postMessage(null)
    }
    refresh()
    channel?.addEventListener('message', refresh)
    window.addEventListener(consentEvent, changed)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      clearTimeout(timer)
      channel?.close()
      window.removeEventListener(consentEvent, changed)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [path, params])
  return null
}
