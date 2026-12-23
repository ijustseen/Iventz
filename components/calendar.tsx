import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  dayKey,
  clock,
  label,
  shift,
  monthStart,
  localDate,
  type Plan,
  type Choice,
} from '@/lib/model'
import { CalendarExport } from './calendar-export'

type Props = { items: Plan[]; today: string; open: (item: Choice) => void }
const tag = (r: Plan) =>
  r.kind === 'cancelled'
    ? 'Cancelled'
    : r.kind === 'deadline'
      ? r.slot.due_label || (r.slot.kind === 'application' ? 'Apply by' : 'Register by')
      : r.kind === 'saved'
        ? 'Saved'
        : 'Going'
function Agenda({ items, open }: { items: Plan[]; open: Props['open'] }) {
  return items.map((r) => (
    <button key={r.slot.id + r.kind} onClick={() => open(r)} className={'appt ' + r.kind}>
      <small>
        {label(dayKey(r.date), 'short')} · {clock(r.date)} · {tag(r)}
      </small>
      <b>{r.event.title}</b>
      {r.conflict && <small className="warning">Overlaps another event</small>}
    </button>
  ))
}
function Grid({
  items,
  month,
  today,
  selected,
  choose,
  mini = false,
  publicView = false,
}: {
  items: Plan[]
  month: string
  today: string
  selected?: string
  choose: (d: string) => void
  mini?: boolean
  publicView?: boolean
}) {
  const start = monthStart(month),
    last = shift(monthStart(start, 1), -1)
  const gap = (localDate(start).getUTCDay() + 6) % 7
  return (
    <div className="days">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => (
        <span key={w}>{w}</span>
      ))}
      {Array.from({ length: gap }, (_, i) => (
        <span key={i} />
      ))}
      {Array.from({ length: Number(last.slice(-2)) }, (_, i) => {
        const day = shift(start, i)
        const rows = items.filter((r) => dayKey(r.date) === day)
        return (
          <button
            key={day}
            aria-label={
              label(day) +
              ' ' +
              rows.map((r) => (publicView ? '' : tag(r) + ' ') + r.event.title).join(', ')
            }
            aria-current={day === today ? 'date' : undefined}
            aria-pressed={selected === day}
            onClick={() => choose(day)}
          >
            {i + 1}
            {!mini &&
              rows.slice(0, 2).map((r) => (
                <span key={r.slot.id + r.kind} className={'cell-tag ' + r.kind}>
                  {r.kind === 'deadline' ? 'Due' : clock(r.date)} {r.event.title}
                </span>
              ))}
            {!mini && rows.length > 2 && <small>+{rows.length - 2}</small>}
            <span className="dots">
              {rows.slice(0, 3).map((r) => (
                <i key={r.slot.id + r.kind} className={r.kind} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}
export function Sidebar({
  items,
  today,
  open,
  go,
  logged,
  now,
  signIn,
}: Props & { go: (date?: string) => void; logged: boolean; now: number; signIn: () => void }) {
  const upcoming = items.filter((r) => r.kind !== 'saved' && Date.parse(r.date) >= now)
  return (
    <aside className="rail mini">
      <button className="rail-title" onClick={() => go()}>
        {label(today, 'yearMonth')}
        <ArrowRight />
      </button>
      <Grid
        items={upcoming}
        month={today}
        today={today}
        choose={(day) => go(day)}
        mini
        publicView={!logged}
      />
      <div className="rail-sub">
        <h3>{logged ? 'My plans' : 'Coming up'}</h3>
        <button className="link" onClick={() => go()}>
          View all <ChevronRight size={15} />
        </button>
      </div>
      {logged ? (
        <>
          <Agenda items={upcoming.slice(0, 4)} open={open} />
          {!upcoming.length && <p className="meta">Choose Going to add your first plan.</p>}
        </>
      ) : (
        <>
          <div className="guest-agenda">
            {upcoming.slice(0, 3).map((r) => (
              <button key={r.slot.id} onClick={() => open(r)} className="appt">
                <small>
                  {label(dayKey(r.date), 'short')} · {clock(r.date)}
                </small>
                <b>{r.event.title}</b>
              </button>
            ))}
          </div>
          <button className="link sign" onClick={signIn}>
            Sign in to plan your week <ArrowRight size={14} />
          </button>
        </>
      )}
    </aside>
  )
}

export function Calendar({
  items,
  today,
  open,
  initialDay,
  find,
}: Props & { initialDay: string; find: () => void }) {
  const [month, setMonth] = useState(monthStart(initialDay || today))
  const [day, select] = useState(initialDay)
  const [filter, change] = useState('All')
  const [view, setView] = useState<string>()
  const list = view === 'List'
  const within = items.filter(
    (r) =>
      dayKey(r.date).slice(0, 7) === month.slice(0, 7) &&
      (filter === 'All'
        ? r.kind !== 'saved'
        : filter === 'Deadlines'
          ? r.kind === 'deadline'
          : filter === 'Saved'
            ? r.kind === 'saved' || (r.kind === 'going' && !!r.saved)
            : r.kind === 'going' || r.kind === 'cancelled'),
  )
  const visible = within.filter((r) => !day || dayKey(r.date) === day)
  const move = (m: string) => {
    setMonth(monthStart(m))
    select('')
  }
  return (
    <div className={'calendar ' + (view ? (list ? 'list' : 'month') : 'auto')}>
      <div className="head">
        <h1>My calendar</h1>
        <CalendarExport items={items} />
        <div className="chips view">
          {['Month', 'List'].map((v) => (
            <button
              key={v}
              className={v.toLowerCase()}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="chips">
        {['All', 'Plans', 'Deadlines', 'Saved'].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => change(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="datebar">
        <h2>{label(month, 'yearMonth')}</h2>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" onClick={() => move(monthStart(month, -1))}>
            <ChevronLeft />
          </button>
          <button
            onClick={() => {
              move(today)
              select(today)
            }}
          >
            Today
          </button>
          <button aria-label="Next month" onClick={() => move(monthStart(month, 1))}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="calbody">
        <Grid
          items={within}
          today={today}
          month={month}
          selected={day}
          choose={(d) => select(d === day ? '' : d)}
        />
        <aside className="rail">
          <div className="rail-title">
            <h3>{day ? label(day) : 'This month'}</h3>
            {day && (
              <button className="link" onClick={() => select('')}>
                Full month
              </button>
            )}
          </div>
          <Agenda items={visible} open={open} />
          {!visible.length && (
            <div className="empty">
              <p>No plans for these dates</p>
              <button className="secondary" onClick={find}>
                Find an event
              </button>
            </div>
          )}
        </aside>
      </div>
      <p className="helper">
        Vienna time · Going reserves time in your calendar. Register with the organizer separately.
      </p>
    </div>
  )
}
