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
import { useI18n } from './i18n'

function openSettings() {
  window.dispatchEvent(new Event('iventz:cookie-settings'))
}

export function CookieSettingsButton({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <button type="button" className={className} onClick={openSettings}>
      <SlidersHorizontal size={15} /> {t.cookies.settings}
    </button>
  )
}

export function CookieControls() {
  const { t } = useI18n()
  const x = t.cookies
  const path = usePathname()
  const [undecided, setUndecided] = useState(false)
  const [open, setOpen] = useState(false)
  const [allowed, allow] = useState(false)
  const [statistics, setStatistics] = useState(false)
  const [message, setMessage] = useState<
    '' | 'savedAll' | 'savedFeed' | 'savedStatistics' | 'savedEssential' | 'failed'
  >('')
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
            ? 'savedAll'
            : 'savedFeed'
          : measure && statisticsEnabled
            ? 'savedStatistics'
            : 'savedEssential'
        : 'failed',
    )
  }
  const essential = (
    <button className="secondary" onClick={() => save('essential')}>
      {x.essentialOnly}
    </button>
  )
  return (
    <>
      {undecided && (path === '/' || path.startsWith('/events/')) && (
        <aside className="cookie-notice" aria-labelledby="cookie-title">
          <div>
            <h3 id="cookie-title">
              <Cookie size={19} />
              {x.title}
            </h3>
            <p>
              {x.noticeStart}
              {statisticsEnabled ? x.noticeStats : x.noticeNoStats} {x.change}
              <button type="button" onClick={openSettings}>
                {x.settings}
              </button>
              . <Link href="/cookies">{t.common.cookiePolicy}</Link>
            </p>
          </div>
          <div className="cookie-actions">
            {essential}
            <button className="secondary" onClick={() => save('preferences', true)}>
              {statisticsEnabled ? x.allowAll : x.allowPreferences}
            </button>
          </div>
        </aside>
      )}
      {open && (
        <Modal title={x.settings} close={() => setOpen(false)}>
          <p className="helper">
            {x.applies}{' '}
            <Link className="link" href="/cookies" onClick={() => setOpen(false)}>
              {x.read}
            </Link>
          </p>
          <div className="cookie-line">
            <h3>{x.essential}</h3>
            <strong>{x.alwaysOn}</strong>
          </div>
          <p className="helper">{x.essentialHint}</p>
          <label className="cookie-line">
            <strong>{x.feed}</strong>
            <input type="checkbox" checked={allowed} onChange={(e) => allow(e.target.checked)} />
          </label>
          <p className="helper">{x.feedHint}</p>
          {statisticsEnabled && (
            <>
              <label className="cookie-line">
                <strong>{x.statistics}</strong>
                <input
                  type="checkbox"
                  checked={statistics}
                  onChange={(e) => setStatistics(e.target.checked)}
                />
              </label>
              <p className="helper">{x.statisticsHint}</p>
            </>
          )}
          <div className="cookie-actions">
            {essential}
            <button
              className="secondary"
              onClick={() => save(allowed ? 'preferences' : 'essential', statistics)}
            >
              {x.save}
            </button>
          </div>
        </Modal>
      )}
      {message && (
        <div role="status" className="toast cookie-result">
          {x[message]}
        </div>
      )}
    </>
  )
}
