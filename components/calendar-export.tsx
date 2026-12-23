import { useEffect, useRef, useState } from 'react'
import { CalendarPlus, Check, Copy, Download } from 'lucide-react'
import { browserDatabase } from '@/lib/database'
import { createFeed, readFeed, removeFeed } from '@/lib/calendar-feed'
import { calendarFile, feedPath, subscribeLinks } from '@/lib/ics'
import type { Plan } from '@/lib/model'
import { Modal } from './dialogs'
import { useI18n } from './i18n'

function ExportDialog({ items, close }: { items: Plan[]; close: () => void }) {
  const { t } = useI18n()
  const x = t.exportCalendar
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
    <Modal title={x.title} close={close}>
      <section className="stack">
        <h3>{x.subscribe}</h3>
        {!db ? (
          <p>{x.demo}</p>
        ) : unknown ? (
          // Without knowing whether a link exists, offering to create one could replace it.
          <p role="alert">{x.unknown}</p>
        ) : token === undefined ? (
          <p role="status">{x.loading}</p>
        ) : links ? (
          <>
            <p>{x.explain}</p>
            <div className="share-link">
              <input
                aria-label={x.link}
                ref={field}
                value={links.url}
                readOnly
                onFocus={(e) => e.target.select()}
                onClick={(e) => e.currentTarget.select()}
              />
              <button type="button" className="primary" onClick={copy}>
                {status === 'copied' ? (
                  <>
                    <Check /> {t.common.copied}
                  </>
                ) : (
                  <>
                    <Copy /> {t.common.copyLink}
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
                {x.reset}
              </button>
              <button className="link" disabled={busy} onClick={() => change(removeFeed)}>
                {x.off}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{x.offer}</p>
            <button className="primary" disabled={busy} onClick={() => change(createFeed)}>
              <CalendarPlus /> {x.create}
            </button>
          </>
        )}
        <p className="helper" role="status">
          {status === 'failed'
            ? x.failed
            : status === 'manual'
              ? t.common.copyManually
              : status === 'copied'
                ? t.common.linkCopied
                : links
                  ? x.resetHint
                  : ''}
        </p>
      </section>
      <section className="stack">
        <h3>{x.download}</h3>
        <p>{x.once}</p>
        <button className="secondary" disabled={!items.length} onClick={download}>
          <Download /> {x.file}
        </button>
      </section>
    </Modal>
  )
}

export function CalendarExport({ items }: { items: Plan[] }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <CalendarPlus /> {t.exportCalendar.button}
      </button>
      {open && <ExportDialog items={items} close={() => setOpen(false)} />}
    </>
  )
}
