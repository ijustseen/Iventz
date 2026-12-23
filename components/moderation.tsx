'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { EyeOff, ExternalLink, RotateCcw, X } from 'lucide-react'
import { browserDatabase } from '@/lib/database'
import {
  actionLabels,
  allowed,
  decide,
  isAdmin,
  loadBoard,
  moment,
  noteLimit,
  reasons,
  sampleBoard,
  sendDecision,
  statusLabels,
  type Board,
  type Decision,
  type Report,
} from '@/lib/moderation'

type Access = 'checking' | 'guest' | 'member' | 'admin' | 'failed'
type Tab = 'open' | 'resolved' | 'log'
const verbs: Record<Decision, string> = {
  hide: 'Hide',
  dismiss: 'Dismiss report',
  restore: 'Restore',
}
const icons = { hide: EyeOff, dismiss: X, restore: RotateCcw }

export function ModerationPanel() {
  const [db] = useState(browserDatabase)
  const [access, setAccess] = useState<Access>('checking')
  const [board, setBoard] = useState<Board | null>(null)
  const [tab, setTab] = useState<Tab>('open')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!db) return
    setBoard(await loadBoard(db))
  }, [db])
  useEffect(() => {
    if (!db) {
      // Local preview: fictional reports that live only in this tab.
      const start = setTimeout(() => {
        setBoard(sampleBoard(Date.now()))
        setAccess('admin')
      }, 0)
      return () => clearTimeout(start)
    }
    let last: string | null | undefined
    let seq = 0
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_, session) => {
      const uid = session?.user.id ?? null
      if (last === uid) return
      last = uid
      const current = ++seq
      setBoard(null)
      setError('')
      setAccess(uid ? 'checking' : 'guest')
      if (!uid) return
      // Supabase asks not to call it again from inside this callback.
      setTimeout(async () => {
        try {
          const admin = await isAdmin(db)
          const next = admin ? await loadBoard(db) : null
          if (current !== seq) return
          setBoard(next)
          setAccess(admin ? 'admin' : 'member')
        } catch {
          if (current === seq) setAccess('failed')
        }
      }, 0)
    })
    return () => {
      seq = -1
      subscription.unsubscribe()
    }
  }, [db])

  async function act(report: Report, decision: Decision, note: string) {
    if (busy || !board) return false
    setBusy(true)
    setError('')
    try {
      if (db) {
        await sendDecision(db, report.id, decision, note)
        await refresh()
      } else {
        const next = decide(board, report.id, decision, note, new Date().toISOString())
        if (next) setBoard(next)
      }
      return true
    } catch (failure) {
      setError((failure as Error).message)
      await refresh().catch(() => {})
      return false
    } finally {
      setBusy(false)
    }
  }

  if (access !== 'admin' || !board)
    return (
      <section className="panel empty" aria-live="polite">
        <h1>Moderation</h1>
        {access === 'checking' && <p>Checking your access…</p>}
        {access === 'guest' && (
          <>
            <p>Sign in with an admin account on the home page, then open this page again.</p>
            <Link className="primary" href="/">
              Go to Iventz
            </Link>
          </>
        )}
        {access === 'member' && <p>Your account does not have the admin role.</p>}
        {(access === 'failed' || (access === 'admin' && !board)) && (
          <>
            <p>Could not load the moderation queue.</p>
            <button className="secondary" onClick={() => window.location.reload()}>
              Try again
            </button>
          </>
        )}
      </section>
    )

  const open = board.reports.filter((r) => r.status === 'open')
  const resolved = board.reports.filter((r) => r.status !== 'open')
  const tabs: [Tab, string, number][] = [
    ['open', 'Open reports', open.length],
    ['resolved', 'Resolved', resolved.length],
    ['log', 'Audit trail', board.log.length],
  ]
  const list = tab === 'open' ? open : resolved
  return (
    <div className="stack">
      <div className="moderation-head">
        <h1>Moderation</h1>
        {!db && <p className="helper">Local preview. Sample reports, nothing is saved.</p>}
      </div>
      <div className="profile-tabs" role="group" aria-label="Moderation sections">
        {tabs.map(([id, title, count]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {title} <span>{count}</span>
          </button>
        ))}
      </div>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {tab === 'log' ? (
        <AuditTrail board={board} />
      ) : list.length ? (
        list.map((report) => <ReportCard key={report.id} report={report} busy={busy} act={act} />)
      ) : (
        <section className="panel empty">
          <h2>{tab === 'open' ? 'No open reports' : 'No resolved reports yet'}</h2>
          <p className="helper">
            {tab === 'open'
              ? 'New reports from members appear here, oldest first.'
              : 'Hidden, restored and dismissed reports appear here.'}
          </p>
        </section>
      )}
    </div>
  )
}

function ReportCard({
  report,
  busy,
  act,
}: {
  report: Report
  busy: boolean
  act: (report: Report, decision: Decision, note: string) => Promise<boolean>
}) {
  const [note, setNote] = useState('')
  const { event, comment } = report
  const hidden = comment ? comment.hidden : !event.visible
  const noteId = 'note-' + report.id
  return (
    <article className="panel stack report-card" aria-label={'Report on ' + event.title}>
      <div className="report-meta">
        <span className="tag">{comment ? 'Comment' : 'Post'}</span>
        <strong>{reasons[report.reason]}</strong>
        <span className="helper">
          Reported by {report.reporter} · {moment(report.created)}
        </span>
        <span className={'tag report-status ' + report.status}>{statusLabels[report.status]}</span>
      </div>
      {report.details && <p className="report-details">“{report.details}”</p>}
      <div className={'reported' + (hidden ? ' is-hidden' : '')}>
        {comment ? (
          <>
            <p className="helper">
              Comment by {comment.author} · {moment(comment.created)} · on “{event.title}”
              {!event.visible && ' (post hidden)'}
            </p>
            <p className="reported-text">{comment.body}</p>
          </>
        ) : (
          <>
            <p className="helper">Post shared by {event.author}</p>
            <h2>{event.title}</h2>
            {event.note && <p className="reported-text">{event.note}</p>}
            {event.summary && <p>{event.summary}</p>}
          </>
        )}
        <div className="reported-links">
          {event.visible && (
            <a href={'/?event=' + event.id + (comment ? '#comment-' + comment.id : '')}>
              View on Iventz
            </a>
          )}
          {!comment && event.source && (
            <a href={event.source} target="_blank" rel="noopener noreferrer">
              Original source <ExternalLink size={13} />
            </a>
          )}
          <span className="helper">
            {hidden
              ? 'Hidden from the public'
              : event.visible
                ? 'Publicly visible'
                : 'Not public while its post is hidden'}
          </span>
        </div>
      </div>
      {report.resolved_at && (
        <p className="helper">
          {statusLabels[report.status]} by {report.resolved_by ?? 'a former moderator'} ·{' '}
          {moment(report.resolved_at)}
        </p>
      )}
      {allowed(report).length > 0 && (
        <>
          <label htmlFor={noteId}>
            Note for the audit trail (optional)
            <input
              id={noteId}
              value={note}
              maxLength={noteLimit}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why this decision?"
            />
          </label>
          <div className="report-actions">
            {allowed(report).map((decision) => {
              const Icon = icons[decision]
              return (
                <button
                  key={decision}
                  className={decision === 'hide' ? 'primary' : 'secondary'}
                  disabled={busy}
                  onClick={async () => {
                    if (await act(report, decision, note)) setNote('')
                  }}
                >
                  <Icon size={16} />
                  {decision === 'dismiss'
                    ? verbs[decision]
                    : verbs[decision] + (comment ? ' comment' : ' post')}
                </button>
              )
            })}
          </div>
        </>
      )}
    </article>
  )
}

function AuditTrail({ board }: { board: Board }) {
  if (!board.log.length)
    return (
      <section className="panel empty">
        <h2>No decisions yet</h2>
        <p className="helper">Every hide, restore and dismissal is recorded here.</p>
      </section>
    )
  return (
    <ol className="panel audit-trail">
      {board.log.map((entry) => (
        <li key={entry.id}>
          <time dateTime={entry.at}>{moment(entry.at)}</time>
          <p>
            <b>{entry.actor}</b> · {actionLabels[entry.action].toLowerCase()}{' '}
            {entry.target === 'post' ? 'the post' : 'a comment on'}{' '}
            {entry.title ? '“' + entry.title + '”' : 'a deleted event'}
            {entry.note && <span className="helper"> — {entry.note}</span>}
          </p>
        </li>
      ))}
    </ol>
  )
}
