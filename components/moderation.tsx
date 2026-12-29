'use client'
import { useEffect, useState } from 'react'
import { Login } from './dialogs'
import { AdminEdits } from './notifications'
import { EyeOff, ExternalLink, RotateCcw, X } from 'lucide-react'
import { browserDatabase, connected, type Database } from '@/lib/database'
import {
  allowed,
  isAdmin,
  loadBoard,
  moment,
  noteLimit,
  sendDecision,
  type Board,
  type Decision,
  type Report,
} from '@/lib/moderation'

import { useI18n } from './i18n'

type Access =
  | { status: 'checking' | 'guest' | 'member' | 'failed' }
  | { status: 'admin'; uid: string; board: Board }
type Tab = 'open' | 'resolved' | 'log' | 'edits'
const icons = { hide: EyeOff, dismiss: X, restore: RotateCcw }

export function ModerationPanel() {
  const { t } = useI18n()
  const x = t.moderation
  const [db] = useState(browserDatabase)
  const [access, setAccess] = useState<Access>({ status: 'checking' })
  const [login, setLogin] = useState(false)

  useEffect(() => {
    if (!db) return
    let last: string | null | undefined
    let seq = 0
    let timer: ReturnType<typeof setTimeout>
    const check = (uid: string | null) => {
      const current = ++seq
      clearTimeout(timer)
      if (last !== uid) {
        last = uid
        setLogin(false)
        setAccess({ status: uid ? 'checking' : 'guest' })
      }
      if (!uid) return
      // Run outside the auth callback. Discard responses for an earlier session.
      timer = setTimeout(async () => {
        try {
          const admin = await isAdmin(db)
          if (current !== seq) return
          if (!admin) {
            setAccess({ status: 'member' })
            return
          }
          const board = await loadBoard(db)
          if (current === seq) setAccess({ status: 'admin', uid, board })
        } catch {
          if (current === seq) setAccess({ status: 'failed' })
        }
      }, 0)
    }
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      const uid = session?.user.id ?? null
      if (uid !== last || event === 'TOKEN_REFRESHED') check(uid)
    })
    const onVisible = () => {
      if (last && !document.hidden) check(last)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      seq++
      clearTimeout(timer)
      subscription.unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [db])

  if (access.status === 'admin' && db)
    return (
      <Dashboard
        key={access.uid}
        db={db}
        board={access.board}
        update={(board) =>
          setAccess((current) => {
            if (current.status !== 'admin' || current.uid !== access.uid) return current
            return board ? { ...current, board } : { status: 'failed' }
          })
        }
      />
    )

  return (
    <section className="panel empty" aria-live="polite">
      <h1>{x.title}</h1>
      {!connected && <p>{x.unavailable}</p>}
      {connected && access.status === 'checking' && <p>{x.checking}</p>}
      {access.status === 'guest' && db && (
        <>
          <p>{x.guest}</p>
          <button className="primary" onClick={() => setLogin(true)}>
            {t.common.signIn}
          </button>
          {login && <Login account={{ db, logged: false }} close={() => setLogin(false)} />}
        </>
      )}
      {access.status === 'member' && <p>{x.notAdmin}</p>}
      {access.status === 'failed' && (
        <>
          <p>{x.loadFailed}</p>
          <button className="secondary" onClick={() => window.location.reload()}>
            {t.common.tryAgain}
          </button>
        </>
      )}
    </section>
  )
}

function Dashboard({
  db,
  board,
  update,
}: {
  db: Database
  board: Board
  update: (board: Board | null) => void
}) {
  const { t } = useI18n()
  const x = t.moderation
  const [tab, setTab] = useState<Tab>('open')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function act(report: Report, decision: Decision, note: string) {
    if (busy) return false
    setBusy(true)
    setError('')
    try {
      await sendDecision(db, report.id, decision, note, t)
      return true
    } catch (failure) {
      setError((failure as Error).message)
      return false
    } finally {
      update(await loadBoard(db).catch(() => null))
      setBusy(false)
    }
  }

  const open = board.reports.filter((r) => r.status === 'open')
  const resolved = board.reports.filter((r) => r.status !== 'open')
  const tabs: [Tab, string, number?][] = [
    ['open', x.open, open.length],
    ['edits', t.changes.proposals],
    ['resolved', x.resolved, resolved.length],
    ['log', x.log, board.log.length],
  ]
  const list = tab === 'open' ? open : resolved
  return (
    <div className="stack">
      <div className="moderation-head">
        <h1>{x.title}</h1>
      </div>
      <div className="profile-tabs" role="group" aria-label={x.sections}>
        {tabs.map(([id, title, count]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {title} {count !== undefined && <span>{count}</span>}
          </button>
        ))}
      </div>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      {tab === 'edits' ? (
        <AdminEdits db={db} />
      ) : tab === 'log' ? (
        <AuditTrail board={board} />
      ) : list.length ? (
        list.map((report) => <ReportCard key={report.id} report={report} busy={busy} act={act} />)
      ) : (
        <section className="panel empty">
          <h2>{tab === 'open' ? x.noOpen : x.noResolved}</h2>
          <p className="helper">{tab === 'open' ? x.openHint : x.resolvedHint}</p>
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
  const { locale, t } = useI18n()
  const x = t.moderation
  const [note, setNote] = useState('')
  const { event, comment } = report
  const hidden = comment ? comment.hidden : !event.visible
  const noteId = 'note-' + report.id
  return (
    <article className="panel stack report-card" aria-label={x.reportOn(event.title)}>
      <div className="report-meta">
        <span className="tag">{comment ? x.comment : x.post}</span>
        <strong>{t.report.reasons[report.reason]}</strong>
        <span className="helper">
          {x.reportedBy(report.reporter, moment(report.created, locale))}
        </span>
        <span className={'tag report-status ' + report.status}>{x.statuses[report.status]}</span>
      </div>
      {report.details && <p className="report-details">“{report.details}”</p>}
      <div className={'reported' + (hidden ? ' is-hidden' : '')}>
        {comment ? (
          <>
            <p className="helper">
              {x.commentBy(comment.author, moment(comment.created, locale), event.title)}
              {!event.visible && x.postHidden}
            </p>
            <p className="reported-text">{comment.body}</p>
          </>
        ) : (
          <>
            <p className="helper">{x.sharedBy(event.author)}</p>
            <h2>{event.title}</h2>
            {event.note && <p className="reported-text">{event.note}</p>}
            {event.summary && <p>{event.summary}</p>}
          </>
        )}
        <div className="reported-links">
          {event.visible && (
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={'/?event=' + event.id + (comment ? '#comment-' + comment.id : '')}
            >
              {x.view}
            </a>
          )}
          {!comment && event.source && (
            <a href={event.source} target="_blank" rel="noopener noreferrer">
              {x.originalSource} <ExternalLink size={13} />
            </a>
          )}
          <span className="helper">
            {hidden ? x.hidden : event.visible ? x.visible : x.hiddenWithPost}
          </span>
        </div>
      </div>
      {report.resolved_at && (
        <p className="helper">
          {x.resolvedBy(
            x.statuses[report.status],
            report.resolved_by,
            moment(report.resolved_at, locale),
          )}
        </p>
      )}
      {allowed(report).length > 0 && (
        <>
          <label htmlFor={noteId}>
            {x.note}
            <input
              id={noteId}
              value={note}
              maxLength={noteLimit}
              onChange={(e) => setNote(e.target.value)}
              placeholder={x.notePlaceholder}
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
                    ? x.actions.dismiss
                    : x.actions[`${decision}${comment ? 'Comment' : 'Post'}`]}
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
  const { locale, t } = useI18n()
  const x = t.moderation
  if (!board.log.length)
    return (
      <section className="panel empty">
        <h2>{x.noDecisions}</h2>
        <p className="helper">{x.decisionsHint}</p>
      </section>
    )
  return (
    <ol className="panel audit-trail">
      {board.log.map((entry) => (
        <li key={entry.id}>
          <time dateTime={entry.at}>{moment(entry.at, locale)}</time>
          <p>
            <b>{entry.actor}</b> · {x.entry(entry.action, entry.target, entry.title)}
            {entry.note && <span className="helper"> — {entry.note}</span>}
          </p>
        </li>
      ))}
    </ol>
  )
}
