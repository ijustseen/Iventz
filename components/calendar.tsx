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
import type { Dictionary, Locale } from '@/lib/i18n'
import { CalendarExport } from './calendar-export'
import { useI18n } from './i18n'

type Props = { items: Plan[]; today: string; open: (item: Choice) => void }
const tag = (r: Plan, t: Dictionary) =>
  r.kind === 'cancelled'
    ? t.common.cancelled
    : r.kind === 'deadline'
      ? r.slot.due_label || (r.slot.kind === 'application' ? t.common.applyBy : t.common.registerBy)
      : r.kind === 'saved'
        ? t.calendar.saved
        : t.calendar.going
const weekdays = (locale: Locale) =>
  Array.from({ length: 7 }, (_, i) => label('2024-01-0' + (i + 1), 'weekday', locale))
function Agenda({ items, open }: { items: Plan[]; open: Props['open'] }) {
  const { locale, t } = useI18n()
  return items.map((r) => (
    <button key={r.slot.id + r.kind} onClick={() => open(r)} className={'appt ' + r.kind}>
      <small>
        {label(dayKey(r.date), 'short', locale)} · {clock(r.date)} · {tag(r, t)}
      </small>
      <b>{r.event.title}</b>
      {r.conflict && <small className="warning">{t.calendar.overlap}</small>}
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
  const { locale, t } = useI18n()
  const start = monthStart(month),
    last = shift(monthStart(start, 1), -1)
  const gap = (localDate(start).getUTCDay() + 6) % 7
  return (
    <div className="days">
      {weekdays(locale).map((w) => (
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
              label(day, 'long', locale) +
              ' ' +
              rows.map((r) => (publicView ? '' : tag(r, t) + ' ') + r.event.title).join(', ')
            }
            aria-current={day === today ? 'date' : undefined}
            aria-pressed={selected === day}
            onClick={() => choose(day)}
          >
            {i + 1}
            {!mini &&
              rows.slice(0, 2).map((r) => (
                <span key={r.slot.id + r.kind} className={'cell-tag ' + r.kind}>
                  {r.kind === 'deadline' ? t.calendar.due : clock(r.date)} {r.event.title}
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
  const { locale, t } = useI18n()
  const upcoming = items.filter((r) => r.kind !== 'saved' && Date.parse(r.date) >= now)
  return (
    <aside className="rail mini">
      <button className="rail-title" onClick={() => go()}>
        {label(today, 'yearMonth', locale)}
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
        <h3>{logged ? t.calendar.myPlans : t.calendar.comingUp}</h3>
        <button className="link" onClick={() => go()}>
          {t.calendar.viewAll} <ChevronRight size={15} />
        </button>
      </div>
      {logged ? (
        <>
          <Agenda items={upcoming.slice(0, 4)} open={open} />
          {!upcoming.length && <p className="meta">{t.calendar.firstPlan}</p>}
        </>
      ) : (
        <>
          <div className="guest-agenda">
            {upcoming.slice(0, 3).map((r) => (
              <button key={r.slot.id} onClick={() => open(r)} className="appt">
                <small>
                  {label(dayKey(r.date), 'short', locale)} · {clock(r.date)}
                </small>
                <b>{r.event.title}</b>
              </button>
            ))}
          </div>
          <button className="link sign" onClick={signIn}>
            {t.calendar.signInToPlan} <ArrowRight size={14} />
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
  const { locale, t } = useI18n()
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
        <h1>{t.common.myCalendar}</h1>
        <CalendarExport items={items} />
        <div className="chips view">
          {(['Month', 'List'] as const).map((v) => (
            <button
              key={v}
              className={v.toLowerCase()}
              aria-pressed={view === v}
              onClick={() => setView(v)}
            >
              {v === 'Month' ? t.calendar.month : t.calendar.list}
            </button>
          ))}
        </div>
      </div>
      <div className="chips">
        {(
          [
            ['All', t.common.all],
            ['Plans', t.calendar.plans],
            ['Deadlines', t.calendar.deadlines],
            ['Saved', t.calendar.saved],
          ] as const
        ).map(([f, title]) => (
          <button key={f} aria-pressed={filter === f} onClick={() => change(f)}>
            {title}
          </button>
        ))}
      </div>
      <div className="datebar">
        <h2>{label(month, 'yearMonth', locale)}</h2>
        <div className="flex items-center gap-1">
          <button aria-label={t.calendar.previous} onClick={() => move(monthStart(month, -1))}>
            <ChevronLeft />
          </button>
          <button
            onClick={() => {
              move(today)
              select(today)
            }}
          >
            {t.calendar.today}
          </button>
          <button aria-label={t.calendar.next} onClick={() => move(monthStart(month, 1))}>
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
            <h3>{day ? label(day, 'long', locale) : t.calendar.thisMonth}</h3>
            {day && (
              <button className="link" onClick={() => select('')}>
                {t.calendar.fullMonth}
              </button>
            )}
          </div>
          <Agenda items={visible} open={open} />
          {!visible.length && (
            <div className="empty">
              <p>{t.calendar.empty}</p>
              <button className="secondary" onClick={find}>
                {t.calendar.find}
              </button>
            </div>
          )}
        </aside>
      </div>
      <p className="helper">{t.calendar.hint}</p>
    </div>
  )
}
