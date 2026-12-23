'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import type { Account } from '@/lib/account'
import { reportPath } from '@/lib/contact'
import { detailsLimit, isAdmin, reasons, sendReport, type Reason } from '@/lib/moderation'
import { Modal } from './dialogs'

type Target = { event: string; comment?: string }
type Props = { account: Account; target: Target; className: string; label: string }

// Signed-in members report to the moderation queue. Guests keep the email form.
export function ReportContent({ account, target, className, label }: Props) {
  const [open, setOpen] = useState(false)
  const { db } = account
  if (!db || !account.logged)
    return (
      <a className={className} href={reportPath(target)} aria-label={label}>
        Report
      </a>
    )
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={() => setOpen(true)}>
        Report
      </button>
      {open && (
        <ReportDialog
          title={target.comment ? 'Report comment' : 'Report event'}
          contact={reportPath(target)}
          send={(reason, details) => sendReport(db, target, reason, details)}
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
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  if (state === 'sent')
    return (
      <Modal title="Report sent" close={close}>
        <p role="status">
          Thank you. A moderator will review it under our{' '}
          <a href="/guidelines" target="_blank" rel="noopener">
            Community Guidelines
          </a>
          .
        </p>
        <button className="primary" onClick={close}>
          Done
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
          What is wrong?
          <select name="reason" defaultValue="spam">
            {Object.entries(reasons).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Details (optional)
          <textarea
            name="details"
            rows={4}
            maxLength={detailsLimit}
            placeholder="Include only what a moderator needs to check this."
          />
        </label>
        <p className="helper">
          Moderators see your public name with the report. For a legal notice or a copyright claim,
          use the <a href={contact.replace('topic=report', 'topic=illegal')}>contact form</a>.
        </p>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={state === 'sending'}>
          {state === 'sending' ? 'Sending…' : 'Send report'}
        </button>
      </form>
    </Modal>
  )
}

// A shortcut for admins. The database decides who is one and checks it again on every action.
export function ModerationLink({ account }: { account: Account }) {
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
      Moderation queue
    </Link>
  )
}
