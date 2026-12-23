import { useEffect, useRef, useState } from 'react'
import { CalendarPlus, Check, Copy, Download } from 'lucide-react'
import { browserDatabase } from '@/lib/database'
import { createFeed, readFeed, removeFeed } from '@/lib/calendar-feed'
import { calendarFile, feedPath, subscribeLinks } from '@/lib/ics'
import type { Plan } from '@/lib/model'
import { Modal } from './dialogs'

function ExportDialog({ items, close }: { items: Plan[]; close: () => void }) {
  const [db] = useState(browserDatabase)
  // undefined while loading, null when the member has no subscription link.
  const [token, setToken] = useState<string | null>()
  const [unknown, setUnknown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'copied' | 'manual' | 'failed' | null>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!db) return
    let current = true
    readFeed(db).then(
      (value) => current && setToken(value),
      () => current && setUnknown(true),
    )
    return () => {
      current = false
    }
  }, [db])
  async function change(action: typeof createFeed | typeof removeFeed) {
    if (!db || busy) return
    setBusy(true)
    setStatus(null)
    try {
      setToken((await action(db)) ?? null)
    } catch {
      setStatus('failed')
    } finally {
      setBusy(false)
    }
  }
  function download() {
    const file = new Blob(
      [calendarFile(items, window.location.origin, Date.now(), 'Iventz plans')],
      {
        type: 'text/calendar;charset=utf-8',
      },
    )
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'iventz-plans.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const links = token ? subscribeLinks(window.location.origin + feedPath(token)) : null
  async function copy() {
    try {
      await navigator.clipboard.writeText(links!.url)
      setStatus('copied')
    } catch {
      field.current?.focus()
      field.current?.select()
      setStatus('manual')
    }
  }
  return (
    <Modal title="Export calendar" close={close}>
      <section className="stack">
        <h3>Subscribe</h3>
        {!db ? (
          <p>
            A subscription link needs an Iventz account. In this demo your plans stay in this
            browser, so you can download them as a file instead.
          </p>
        ) : unknown ? (
          // Without knowing whether a link exists, offering to create one could replace it.
          <p role="alert">
            Couldn’t load your calendar link. Check your connection, then close and reopen this
            window.
          </p>
        ) : token === undefined ? (
          <p role="status">Loading your calendar link…</p>
        ) : links ? (
          <>
            <p>
              Your calendar app follows this private link and picks up new plans, saved events and
              deadlines within a few hours. Anyone with the link can see them, so keep it to
              yourself.
            </p>
            <div className="share-link">
              <input
                aria-label="Calendar subscription link"
                ref={field}
                value={links.url}
                readOnly
                onFocus={(e) => e.target.select()}
                onClick={(e) => e.currentTarget.select()}
              />
              <button type="button" className="primary" onClick={copy}>
                {status === 'copied' ? (
                  <>
                    <Check /> Copied
                  </>
                ) : (
                  <>
                    <Copy /> Copy link
                  </>
                )}
              </button>
            </div>
            <div className="export-apps">
              <a className="secondary" href={links.webcal}>
                Apple Calendar
              </a>
              <a
                className="secondary"
                href={links.google}
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Calendar
              </a>
              <a
                className="secondary"
                href={links.outlook}
                target="_blank"
                rel="noopener noreferrer"
              >
                Outlook
              </a>
            </div>
            <div className="export-apps">
              <button className="link" disabled={busy} onClick={() => change(createFeed)}>
                Reset link
              </button>
              <button className="link" disabled={busy} onClick={() => change(removeFeed)}>
                Turn off
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              Create a private link to see your Going plans, saved events and deadlines in Google,
              Apple or Outlook Calendar. It stays up to date on its own.
            </p>
            <button className="primary" disabled={busy} onClick={() => change(createFeed)}>
              <CalendarPlus /> Create subscription link
            </button>
          </>
        )}
        <p className="helper" role="status">
          {status === 'failed'
            ? 'Couldn’t update your calendar link. Check your connection and try again.'
            : status === 'manual'
              ? 'Select the link above and copy it manually.'
              : status === 'copied'
                ? 'Link copied to clipboard.'
                : links
                  ? 'Reset link replaces the address. Calendars using the old one stop updating.'
                  : ''}
        </p>
      </section>
      <section className="stack">
        <h3>Download</h3>
        <p>
          A one-time .ics file with everything in My calendar. It will not update after you import
          it.
        </p>
        <button className="secondary" disabled={!items.length} onClick={download}>
          <Download /> Download .ics file
        </button>
      </section>
    </Modal>
  )
}

export function CalendarExport({ items }: { items: Plan[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <CalendarPlus /> Export
      </button>
      {open && <ExportDialog items={items} close={() => setOpen(false)} />}
    </>
  )
}
