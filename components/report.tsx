'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import type { Account } from '@/lib/account'
import { reportPath } from '@/lib/contact'
import { detailsLimit, isAdmin, reasonKeys, sendReport, type Reason } from '@/lib/moderation'
import { Modal } from './dialogs'
import { useI18n } from './i18n'

type Target = { event: string; comment?: string }
type Props = { account: Account; target: Target; className: string; label: string }

// Signed-in members report to the moderation queue. Guests keep the email form.
export function ReportContent({ account, target, className, label }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const { db } = account
  if (!db || !account.logged)
    return (
      <a className={className} href={reportPath(target)} aria-label={label}>
        {t.report.report}
      </a>
    )
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={() => setOpen(true)}>
        {t.report.report}
      </button>
      {open && (
        <ReportDialog
          title={target.comment ? t.report.comment : t.report.event}
          contact={reportPath(target)}
          send={(reason, details) => sendReport(db, target, reason, details, t)}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ReportDialog({
  title,
  contact,
  send,
  close,
}: {
  title: string
  contact: string
  send: (reason: Reason, details: string) => Promise<void>
  close: () => void
}) {
  const { t } = useI18n()
  const x = t.report
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  if (state === 'sent')
    return (
      <Modal title={x.sent} close={close}>
        <p role="status">
          {x.thanksBefore}
          <a href="/guidelines" target="_blank" rel="noopener">
            {t.common.communityGuidelines}
          </a>
          {x.thanksAfter}
        </p>
        <button className="primary" onClick={close}>
          {t.common.done}
        </button>
      </Modal>
    )
  return (
    <Modal title={title} close={close}>
      <form
        className="stack report-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget)
          setState('sending')
          setError('')
          try {
            await send(form.get('reason') as Reason, String(form.get('details') ?? '').trim())
            setState('sent')
          } catch (failure) {
            setError((failure as Error).message)
            setState('idle')
          }
        }}
      >
        <label>
          {x.question}
          <select name="reason" defaultValue="spam">
            {reasonKeys.map((key) => (
              <option key={key} value={key}>
                {x.reasons[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {x.details}
          <textarea
            name="details"
            rows={4}
            maxLength={detailsLimit}
            placeholder={x.detailsPlaceholder}
          />
        </label>
        <p className="helper">
          {x.hintBefore}
          <a href={contact.replace('topic=report', 'topic=illegal')}>{x.contactForm}</a>
          {x.hintAfter}
        </p>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={state === 'sending'}>
          {state === 'sending' ? t.common.sending : x.send}
        </button>
      </form>
    </Modal>
  )
}

// A shortcut for admins. The database decides who is one and checks it again on every action.
export function ModerationLink({ account }: { account: Account }) {
  const { t } = useI18n()
  const { db, logged } = account
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    if (!db || !logged) return
    let active = true
    isAdmin(db).then(
      (yes) => active && setAdmin(yes),
      () => {},
    )
    return () => {
      active = false
      setAdmin(false)
    }
  }, [db, logged])
  if (!admin) return null
  return (
    <Link className="secondary moderation-link" href="/admin">
      <ShieldCheck size={16} />
      {t.moderation.queue}
    </Link>
  )
}
