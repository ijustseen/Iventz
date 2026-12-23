import { Search, Clock3, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import Link from 'next/link'
import { listingHeading, listingPath, type Scope } from '@/lib/listings'
import { emptyFilters, shift, type Filters, type Listing } from '@/lib/model'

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
          <option key={v}>{v}</option>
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
        <h1>{heading ?? 'Search events'}</h1>
        <label className="search">
          <Search />
          <input
            aria-label="Find an event"
            placeholder="Try AI in Linz or a venue"
            type="search"
            value={filters.q}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
      </div>
      {intro && <p className="helper listing-intro">{intro}</p>}
      {links.length > 0 && (
        <nav className="city-links listing-links" aria-label="Related event lists">
          <span>Related</span>
          {links.slice(0, 8).map((item) => (
            <Link key={listingPath(item)} href={listingPath(item)} prefetch={false}>
              {listingHeading(item)}
            </Link>
          ))}
        </nav>
      )}
      <div className="chips">
        {['All', ...values('topic')].map((t) => (
          <button key={t} aria-pressed={filters.topic === t} onClick={() => patch({ topic: t })}>
            {t}
          </button>
        ))}
        <button
          aria-pressed={soon}
          onClick={() => patch({ deadline: soon ? '' : today, dueBy: soon ? '' : deadline })}
        >
          <Clock3 />
          Closing soon
        </button>
        <button aria-expanded={more} aria-pressed={more} onClick={() => toggle(!more)}>
          <SlidersHorizontal />
          Filters
        </button>
        {active && (
          <button className="link" onClick={() => set(emptyFilters)}>
            Clear filters
          </button>
        )}
      </div>
      {more && (
        <section className="panel filters">
          {inputDate('date', 'Event from')}
          {inputDate('until', 'Event through')}
          {inputDate('deadline', 'Deadline from')}
          {inputDate('dueBy', 'Deadline through')}
          {select('city', 'Location')}
          {select('type', 'Event type')}
          <label>
            Source
            <select value={filters.source} onChange={(e) => patch({ source: e.target.value })}>
              <option>All</option>
              {[...new Set(events.map((e) => e.origin))].map((o) => (
                <option key={o} value={o}>
                  {{ demo: 'Sample events', linz: 'Linz-Termine', community: 'Community' }[o]}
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
            Free only
          </label>
        </section>
      )}
    </>
  )
}
