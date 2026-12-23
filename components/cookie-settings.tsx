'use client'
import Link from 'next/link'
import { Cookie, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { statisticsEnabled } from '@/lib/monitoring'
import {
  choose,
  consentEvent,
  decision,
  readCookie,
  writeCookie,
  type Choice,
} from '@/lib/preferences'
import { Modal } from './dialogs'

function openSettings() {
  window.dispatchEvent(new Event('iventz:cookie-settings'))
}

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openSettings}>
      <SlidersHorizontal size={15} /> Cookie settings
    </button>
  )
}

export function CookieControls() {
  const path = usePathname()
  const [undecided, setUndecided] = useState(false)
  const [open, setOpen] = useState(false)
  const [allowed, allow] = useState(false)
  const [statistics, setStatistics] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    function sync() {
      setUndecided(!decision(readCookie))
    }
    function edit() {
      const current = decision(readCookie)
      allow(current?.choice === 'preferences')
      setStatistics(current?.statistics === true)
      setOpen(true)
    }
    const timer = setTimeout(sync, 0)
    window.addEventListener('iventz:cookie-settings', edit)
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('iventz:cookie-settings', edit)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 4000)
    return () => clearTimeout(timer)
  }, [message])
  function save(choice: Choice, measure = false) {
    let saved = false
    try {
      const feed = document.querySelector('[data-feed-order]')?.getAttribute('data-feed-order')
      saved = choose(
        choice,
        readCookie,
        writeCookie,
        feed ? feed === 'latest' : undefined,
        undefined,
        statisticsEnabled && measure,
      )
      window.dispatchEvent(new Event(consentEvent))
    } catch {
      /* Show a warning if the browser refuses storage. */
    }
    setOpen(false)
    setUndecided(false)
    setMessage(
      saved
        ? choice === 'preferences'
          ? measure && statisticsEnabled
            ? 'Feed preferences and anonymous statistics enabled.'
            : 'Feed preferences enabled.'
          : measure && statisticsEnabled
            ? 'Anonymous statistics enabled.'
            : 'Only essential storage is active.'
        : 'Could not save your choice. Check your browser’s cookie settings.',
    )
  }
  const essential = (
    <button className="secondary" onClick={() => save('essential')}>
      Essential only
    </button>
  )
  return (
    <>
      {undecided && (path === '/' || path.startsWith('/events/')) && (
        <aside className="cookie-notice" aria-labelledby="cookie-title">
          <div>
            <h3 id="cookie-title">
              <Cookie size={19} />
              Your cookie choices
            </h3>
            <p>
              We use essential storage for sign-in and your cookie choice. With permission, we’ll
              also remember your feed order for 180 days
              {statisticsEnabled
                ? ' and count visits anonymously, without cookies. No ads.'
                : '. No ads or analytics.'}{' '}
              Change this anytime in{' '}
              <button type="button" onClick={openSettings}>
                Cookie settings
              </button>
              . <Link href="/cookies">Cookie Policy</Link>
            </p>
          </div>
          <div className="cookie-actions">
            {essential}
            <button className="secondary" onClick={() => save('preferences', true)}>
              {statisticsEnabled ? 'Allow all' : 'Allow preferences'}
            </button>
          </div>
        </aside>
      )}
      {open && (
        <Modal title="Cookie settings" close={() => setOpen(false)}>
          <p className="helper">
            Your choice applies to this browser for 180 days. You can change it at any time.{' '}
            <Link className="link" href="/cookies" onClick={() => setOpen(false)}>
              Read our Cookie Policy
            </Link>
          </p>
          <div className="cookie-line">
            <h3>Essential storage</h3>
            <strong>Always on</strong>
          </div>
          <p className="helper">
            Keeps you signed in when you request it and saves your privacy choice.
          </p>
          <label className="cookie-line">
            <strong>Remember feed order</strong>
            <input type="checkbox" checked={allowed} onChange={(e) => allow(e.target.checked)} />
          </label>
          <p className="helper">
            Reopen Latest or your default feed on your next visit. Turning this off removes the
            preference cookie. Iventz uses no advertising or analytics cookies.
          </p>
          {statisticsEnabled && (
            <>
              <label className="cookie-line">
                <strong>Anonymous statistics</strong>
                <input
                  type="checkbox"
                  checked={statistics}
                  onChange={(e) => setStatistics(e.target.checked)}
                />
              </label>
              <p className="helper">
                Counts page views and loading speed with Vercel Web Analytics and Speed Insights. No
                cookies, no advertising profile. Nothing is loaded while this is off.
              </p>
            </>
          )}
          <div className="cookie-actions">
            {essential}
            <button
              className="secondary"
              onClick={() => save(allowed ? 'preferences' : 'essential', statistics)}
            >
              Save choices
            </button>
          </div>
        </Modal>
      )}
      {message && (
        <div role="status" className="toast cookie-result">
          {message}
        </div>
      )}
    </>
  )
}
