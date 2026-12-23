import { Search, Clock3, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import Link from 'next/link'
import { listingHeading, listingPath, type Scope } from '@/lib/listings'
import { emptyFilters, shift, type Filters, type Listing } from '@/lib/model'
import { topicName } from '@/lib/i18n'
import { useI18n } from './i18n'

export default function SearchPanel({
  events,
  filters,
  set,
  today,
  heading,
  intro,
  links = [],
}: {
  events: Listing[]
  filters: Filters
  set: (f: Filters) => void
  today: string
  heading?: string
  intro?: string
  links?: Scope[]
}) {
  const { locale, t } = useI18n()
  const [more, toggle] = useState(false)
  const patch = (update: Partial<Filters>) => set({ ...filters, ...update })
  const values = (key: 'city' | 'topic' | 'type') => [...new Set(events.map((e) => e[key]))]
  const deadline = shift(today, 7)
  const soon = filters.dueBy === deadline && filters.deadline === today
  const inputDate = (key: 'date' | 'until' | 'deadline' | 'dueBy', title: string) => (
    <label>
      {title}
      <input type="date" value={filters[key]} onChange={(e) => patch({ [key]: e.target.value })} />
    </label>
  )
  const select = (key: 'city' | 'type', title: string) => (
    <label>
      {title}
      <select value={filters[key]} onChange={(e) => patch({ [key]: e.target.value })}>
        {['All', ...values(key)].map((v) => (
          <option key={v} value={v}>
            {v === 'All' ? t.common.all : v}
          </option>
        ))}
      </select>
    </label>
  )
  const active = Object.keys(emptyFilters).some(
    (key) => filters[key as keyof Filters] !== emptyFilters[key as keyof Filters],
  )
  return (
    <>
      <div className="head">
        <h1>{heading ?? t.search.heading}</h1>
        <label className="search">
          <Search />
          <input
            aria-label={t.search.find}
            placeholder={t.search.placeholder}
            type="search"
            value={filters.q}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
      </div>
      {intro && <p className="helper listing-intro">{intro}</p>}
      {links.length > 0 && (
        <nav className="city-links listing-links" aria-label={t.search.relatedLabel}>
          <span>{t.search.related}</span>
          {links.slice(0, 8).map((item) => (
            <Link key={listingPath(item)} href={listingPath(item)} prefetch={false}>
              {listingHeading(item, locale)}
            </Link>
          ))}
        </nav>
      )}
      <div className="chips">
        {['All', ...values('topic')].map((topic) => (
          <button
            key={topic}
            aria-pressed={filters.topic === topic}
            onClick={() => patch({ topic })}
          >
            {topicName(topic, t)}
          </button>
        ))}
        <button
          aria-pressed={soon}
          onClick={() => patch({ deadline: soon ? '' : today, dueBy: soon ? '' : deadline })}
        >
          <Clock3 />
          {t.search.closingSoon}
        </button>
        <button aria-expanded={more} aria-pressed={more} onClick={() => toggle(!more)}>
          <SlidersHorizontal />
          {t.search.filters}
        </button>
        {active && (
          <button className="link" onClick={() => set(emptyFilters)}>
            {t.feed.clearFilters}
          </button>
        )}
      </div>
      {more && (
        <section className="panel filters">
          {inputDate('date', t.search.eventFrom)}
          {inputDate('until', t.search.eventThrough)}
          {inputDate('deadline', t.search.deadlineFrom)}
          {inputDate('dueBy', t.search.deadlineThrough)}
          {select('city', t.search.location)}
          {select('type', t.search.type)}
          <label>
            {t.search.source}
            <select value={filters.source} onChange={(e) => patch({ source: e.target.value })}>
              <option value="All">{t.common.all}</option>
              {[...new Set(events.map((e) => e.origin))].map((o) => (
                <option key={o} value={o}>
                  {
                    {
                      demo: t.search.sourceDemo,
                      linz: 'Linz-Termine',
                      community: t.search.sourceCommunity,
                    }[o]
                  }
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={filters.free}
              onChange={(e) => patch({ free: e.target.checked })}
            />
            {t.search.freeOnly}
          </label>
        </section>
      )}
    </>
  )
}
