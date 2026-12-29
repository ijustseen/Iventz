'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell,
  CalendarClock,
  CalendarX2,
  CheckCheck,
  FilePenLine,
  ChevronRight,
  ExternalLink,
} from 'lucide-react'
import { demoInbox, editError, sendChange, type Proposal, type Inbox } from '@/lib/changes'
import { slug } from '@/lib/discovery'
import { label, dayKey, clock, type Listing } from '@/lib/model'
import type { Account } from '@/lib/account'
import type { Database } from '@/lib/database'
import { useI18n } from './i18n'
import { Modal } from './dialogs'
import { ChangeList } from './changes'

function Review({
  db,
  item,
  done,
}: {
  db: Database
  item: Proposal
  done: (accepted: boolean) => void
}) {
  const { t, locale } = useI18n()
  const x = t.changes
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  async function decide(approve: boolean) {
    if (working) return
    setWorking(true)
    setError('')
    try {
      await sendChange(db, {
        action: approve ? 'accept' : 'decline',
        edit: item.id,
        revision: item.revision,
        slot: item.slot,
        patch: {},
      })
      done(approve)
    } catch (e) {
      setError(x.errors[editError((e as Error).message)])
    } finally {
      setWorking(false)
    }
  }
  return (
    <section className="review-card stack">
      <h3>
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={'/events/' + encodeURIComponent(slug(item.title) || 'event') + '-' + item.slot}
        >
          {item.title} <ExternalLink className="inline" size={14} />
        </a>
      </h3>
      <p className="helper">
        {label(dayKey(item.starts_at), 'long', locale)} · {clock(item.starts_at)} ·{' '}
        {t.common.viennaTime}
      </p>
      {item.source && (
        <a className="link" target="_blank" rel="noopener noreferrer ugc" href={item.source}>
          {t.post.original} <ExternalLink size={14} />
        </a>
      )}
      <p className="review-reason">{item.explanation}</p>
      <ChangeList original={item.original} patch={item.patch} />
      <p className="helper">{x.pendingHint}</p>
      {error && <p role="alert">{error}</p>}
      <div className="change-actions">
        <button disabled={working} className="secondary" onClick={() => decide(false)}>
          {x.decline}
        </button>
        <button disabled={working} className="primary" onClick={() => decide(true)}>
          {x.approve}
        </button>
      </div>
    </section>
  )
}

export function AdminEdits({ db }: { db: Database }) {
  const { t } = useI18n()
  const [rows, setRows] = useState<Proposal[] | null>()
  const [refresh, bump] = useState(0)
  useEffect(() => {
    let active = true
    void db.rpc('pending_edits', { p_admin: true }).then(({ data, error }) => {
      if (active) setRows(error ? null : data)
    })
    return () => {
      active = false
    }
  }, [db, refresh])
  if (rows === undefined) return <p role="status">{t.moderation.checking}</p>
  if (rows === null) return <button onClick={() => bump((n) => n + 1)}>{t.changes.retry}</button>
  if (!rows.length)
    return (
      <section className="panel empty">
        <h2>{t.changes.noProposals}</h2>
      </section>
    )
  return rows.map((item) => (
    <Review
      key={item.id}
      db={db}
      item={item}
      done={() => {
        setRows(rows.filter((r) => r.id !== item.id))
        bump((n) => n + 1)
      }}
    />
  ))
}

export function Notifications({ account, events }: { account: Account; events: Listing[] }) {
  const router = useRouter()
  const { t, locale } = useI18n()
  const x = t.changes
  const { db, profile, readReminders } = account
  const [open, show] = useState(false)
  const [inbox, setInbox] = useState<Inbox>({ pending: [], notices: [] })
  const [failed, fail] = useState(false)
  const seq = useRef(0)
  const refresh = useCallback(
    async (read: string[] = [], all = false) => {
      const token = ++seq.current
      try {
        if (!db) {
          setInbox(demoInbox(events, profile.flags, readReminders ?? [], Date.now()))
        } else {
          const { error, data } = await db.rpc('event_inbox', { p_read: read, p_all: all })
          if (error || !data) throw Error()
          if (token === seq.current) setInbox(data)
        }
        if (token === seq.current) fail(false)
      } catch {
        if (token === seq.current) fail(true)
      }
    },
    [db, events, profile.flags, readReminders],
  )
  useEffect(() => {
    const load = () => {
      if (!document.hidden) void refresh()
    }
    const start = setTimeout(load, 0)
    const timer = setInterval(load, 120000)
    document.addEventListener('visibilitychange', load)
    return () => {
      clearTimeout(start)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [refresh])
  const unread = inbox.notices.filter((n) => !n.seen)
  const count = inbox.pending.length + unread.length
  async function mark(ids: string[], all = false) {
    if (!ids.length) return
    if (db) await refresh(ids, all)
    else if (!(await account.markPreviewRead(ids))) fail(true)
  }
  return (
    <>
      <button
        className="bell-button"
        aria-label={x.bell}
        title={x.bell}
        aria-haspopup="dialog"
        onClick={() => {
          show(true)
          void refresh()
        }}
      >
        <Bell size={20} />
        {count > 0 && <span className="bell-count">{count > 99 ? '99+' : count}</span>}
      </button>
      {open && (
        <Modal title={x.bell} close={() => show(false)}>
          <p className="helper">{x.inboxHint}</p>
          {failed && (
            <button className="link" onClick={() => refresh()}>
              {x.retry}
            </button>
          )}
          {db && inbox.pending.length > 0 && (
            <>
              <h3>
                {x.proposals} · {inbox.pending.length}
              </h3>
              {inbox.pending.map((item) => (
                <Review
                  key={item.id}
                  db={db}
                  item={item}
                  done={(accepted) => {
                    if (accepted) window.location.reload()
                    else void refresh()
                  }}
                />
              ))}
            </>
          )}
          {unread.length > 0 && (
            <button
              className="link mark-all"
              onClick={() =>
                mark(
                  unread.map((n) => n.id),
                  true,
                )
              }
            >
              <CheckCheck size={16} />
              {x.mark}
            </button>
          )}
          {!failed && !count && !inbox.notices.length && (
            <p className="empty-inbox">
              <CheckCheck size={22} />
              {x.empty}
            </p>
          )}
          <div className="notice-list">
            {inbox.notices.map((n) => {
              const Icon =
                n.kind === 'deadline'
                  ? CalendarClock
                  : n.kind === 'cancelled'
                    ? CalendarX2
                    : FilePenLine
              const date = n.reminder_at ?? n.created
              const href = '/events/' + encodeURIComponent(slug(n.title) || 'event') + '-' + n.slot
              return (
                <article key={n.id} className={'notice ' + (n.seen ? '' : 'unread')}>
                  <a
                    href={href}
                    onClick={async (e) => {
                      if (n.seen || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
                      e.preventDefault()
                      await mark([n.id])
                      show(false)
                      router.push(href)
                    }}
                  >
                    <Icon size={18} />
                    <div>
                      <small>{x.notice[n.kind]}</small>
                      <strong>{n.title}</strong>
                      {!!n.fields.length && (
                        <span>{n.fields.map((key) => x.field[key]).join(' · ')}</span>
                      )}
                      <time dateTime={date}>
                        {label(dayKey(date), 'long', locale)} · {clock(date)} ·{' '}
                        {t.common.viennaTime}
                      </time>
                    </div>
                    <ChevronRight size={16} />
                  </a>
                  {!n.seen && (
                    <button className="link" onClick={() => mark([n.id])}>
                      {x.markOne}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        </Modal>
      )}
    </>
  )
}
