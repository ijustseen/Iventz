import { useI18n } from './i18n'
// Match the real containers so the navigation and card columns stay put.
export function ReactionsSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="reactions" aria-hidden="true">
      <span className={compact ? 'skeleton size-5' : 'skeleton w-10 h-5'} />
      {!compact && <span className="skeleton w-10 h-5" />}
      <span className="skeleton size-5" />
      <span className="skeleton save size-5" />
      <span className="skeleton w-22 h-9" />
    </div>
  )
}

export function FeedSkeleton() {
  return (
    <>
      {[0, 1, 2].map((n) => (
        <div key={n} className="post" aria-hidden="true">
          <div className="identity">
            <span className="skeleton size-10" />
            <div className="grid gap-2 w-1/3">
              <span className="skeleton w-4/5 h-3.5" />
              <span className="skeleton w-1/2 h-2.5" />
            </div>
            <span className="skeleton ml-auto w-16 h-6" />
          </div>
          <div className="feature">
            <div className="cover skeleton" />
            <div className="event-copy">
              <span className="skeleton w-1/2 h-3" />
              <span className="skeleton w-5/6 h-5 my-1" />
              <span className="skeleton w-2/3 h-3" />
              <span className="skeleton w-full h-3 mt-3" />
              <span className="skeleton w-3/4 h-3" />
            </div>
          </div>
          <ReactionsSkeleton />
        </div>
      ))}
    </>
  )
}

function PlansSkeleton() {
  return (
    <div className="grid gap-5 mt-5" aria-hidden="true">
      {[0, 1, 2].map((n) => (
        <div key={n} className="grid gap-2">
          <span className="skeleton h-2.5 w-1/2" />
          <span className="skeleton h-3.5 w-5/6" />
        </div>
      ))}
    </div>
  )
}

export function SidebarSkeleton() {
  return (
    <aside className="rail mini" aria-hidden="true">
      <div className="rail-title">
        <span className="skeleton h-5 w-2/3" />
      </div>
      <div className="days gap-y-3 py-1 justify-items-center">
        {Array.from({ length: 42 }, (_, n) => (
          <span key={n} className="skeleton size-4" />
        ))}
      </div>
      <div className="rail-sub">
        <span className="skeleton h-4 w-1/2" />
      </div>
      <PlansSkeleton />
    </aside>
  )
}

export function CalendarSkeleton() {
  const { t } = useI18n()
  return (
    <section className="calendar auto" aria-busy="true">
      <div className="head">
        <h1>{t.common.myCalendar}</h1>
      </div>
      <div className="chips" aria-hidden="true">
        {[0, 1, 2, 3].map((n) => (
          <span className="skeleton h-9 w-18" key={n} />
        ))}
      </div>
      <div className="datebar" aria-hidden="true">
        <span className="skeleton h-6 w-40" />
      </div>
      <div className="calbody" aria-hidden="true">
        <div className="days">
          {Array.from({ length: 35 }, (_, n) => (
            <div key={n} className="calendar-cell-skeleton skeleton" />
          ))}
        </div>
        <aside className="rail">
          <span className="skeleton w-1/2 h-4" />
          <PlansSkeleton />
        </aside>
      </div>
    </section>
  )
}
