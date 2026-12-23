'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Compass, MapPin, Plus, Search, X } from 'lucide-react'
import { useAccount } from '@/lib/account'
import { rememberFeed } from '@/lib/preferences'
import { siteTitle } from '@/lib/site'
import { eventTitle } from '@/lib/share'
import {
  cityPath,
  citySlug,
  eventBySlug,
  eventCities,
  eventPath,
  eventSchemaData,
  jsonLd,
} from '@/lib/discovery'
import {
  listingAt,
  listingHeading,
  listingIntro,
  listingPath,
  listingSchemaData,
  listingTitle,
  relatedListings,
  topicListings,
} from '@/lib/listings'
import { photoSrc } from '@/lib/profile-media'
import {
  dayKey,
  emptyFilters,
  plans,
  search,
  topics,
  type Choice,
  type Listing,
  type Activity,
  type Filters,
  type Plan,
  type Submission,
} from '@/lib/model'
import { Avatar } from './art'
import { Post, SearchResult, type Actions } from './post'
import { Calendar, Sidebar } from './calendar'
import SearchPanel from './search'
import { Login, ProfileDialog } from './dialogs'
import { AddDialog } from './submission'
import ProfilePage, { ProfileSkeleton } from './profile'
import { CalendarSkeleton, SidebarSkeleton } from './skeletons'

type Props = {
  events: Listing[]
  activity: Record<string, Activity>
  now: number
  initialLatest?: boolean
  siteOrigin?: string
}
type Dialog = 'login' | 'profile' | 'add' | null
const tabs = [
  ['feed', 'Feed', Compass],
  ['search', 'Search', Search],
  ['calendar', 'Calendar', CalendarDays],
] as const

export default function Iventz({
  events,
  activity,
  now,
  initialLatest = false,
  siteOrigin,
}: Props) {
  const account = useAccount(events, activity)
  const params = useSearchParams()
  const path = usePathname() ?? '/'
  const cities = useMemo(() => eventCities(events, now), [events, now])
  const scope = useMemo(() => listingAt(events, now, path), [events, now, path])
  const city = scope?.topic ? undefined : scope?.city
  const direct =
    path.startsWith('/events/') && !scope ? eventBySlug(events, path.split('/').pop()!) : undefined
  const view = scope ? 'search' : direct ? 'feed' : (params.get('view') ?? 'feed')
  const [modal, show] = useState<Dialog>(null)
  const [submission, setSubmission] = useState<Submission>()
  const member = params.get('member')
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [latest, sort] = useState(initialLatest)
  const [count, limit] = useState(8)
  const [message, notify] = useState('')
  const today = dayKey(new Date(now))
  const choices = useMemo(() => search(events, emptyFilters, now), [events, now])
  const currentFilters = useMemo(
    () =>
      scope
        ? { ...filters, city: scope.city ?? filters.city, topic: scope.topic ?? filters.topic }
        : filters,
    [scope, filters],
  )
  const results = useMemo(
    () =>
      view === 'search' && currentFilters !== emptyFilters
        ? search(events, currentFilters, now)
        : choices,
    [events, currentFilters, now, choices, view],
  )
  const { profile, logged, restoring, failed } = account
  const guest = !logged && !restoring && !failed
  const items = useMemo(() => plans(events, profile.flags), [events, profile.flags])
  const interests = profile.interests
  const feed = useMemo(() => {
    const score = (item: Choice) => Number(interests.includes(item.event.topic))
    return [...choices].sort((a, b) => {
      if (latest) return Date.parse(b.event.published) - Date.parse(a.event.published)
      return (
        score(b) - score(a) ||
        Number(a.event.origin === 'linz') - Number(b.event.origin === 'linz') ||
        (a.event.origin === 'demo' && b.event.origin === 'demo'
          ? events.indexOf(a.event) - events.indexOf(b.event)
          : 0)
      )
    })
  }, [choices, latest, events, interests])
  const requestedEvent = path === '/' ? params.get('event') : null
  const featured =
    direct?.event ?? (requestedEvent ? events.find((e) => e.id === requestedEvent) : undefined)
  const selected =
    direct?.slot ??
    (featured && (featured.slots.find((s) => s.id === params.get('session')) ?? featured.slots[0]))
  const structured = !siteOrigin
    ? null
    : featured && selected
      ? eventSchemaData({ event: featured, slot: selected }, siteOrigin, now)
      : scope
        ? listingSchemaData(events, scope, now, siteOrigin)
        : view === 'feed'
          ? {
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'Iventz',
              url: siteOrigin + '/',
            }
          : null
  // History-based navigation doesn't rerun the server's generateMetadata.
  const pageTitle =
    featured && selected
      ? eventTitle({ event: featured, slot: selected })
      : scope
        ? listingTitle(scope)
        : view === 'search'
          ? 'Search events in Austria · Iventz'
          : siteTitle
  useEffect(() => {
    document.title = pageTitle
  }, [pageTitle])
  const requested = params.get('day') ?? ''
  const selectedDay =
    /^\d{4}-\d\d-\d\d$/.test(requested) && Number.isFinite(Date.parse(requested)) ? requested : ''
  const visible = view === 'search' ? results : feed
  const guestItems: Plan[] = choices.map((c) => ({
    ...c,
    date: c.slot.start,
    kind: 'going',
    conflict: false,
  }))
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => notify(''), 3200)
    return () => clearTimeout(t)
  }, [message])
  function navigate(path: string, replace = false) {
    const url = '/' + path
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
    window.scrollTo({ top: 0 })
    limit(8)
  }
  function tab(name: string) {
    if (name === 'calendar' && guest) {
      show('login')
      navigate('?view=calendar')
      return
    }
    navigate(name === 'feed' ? '' : '?view=' + name)
  }
  function gate() {
    if (guest) show('login')
    return logged
  }
  function add(initial?: Submission) {
    if (!gate()) return
    setSubmission(initial)
    show('add')
  }
  function viewAuthor(key: string) {
    const target = key === member ? member : key === profile.public_id ? null : key
    if (view === 'profile' && !featured && member === target && !params.has('section')) {
      window.scrollTo({ top: 0 })
      return
    }
    navigate('?view=profile' + (target ? '&member=' + encodeURIComponent(target) : ''))
  }
  function open(choice: Choice) {
    const { event, slot } = choice
    if (view === 'feed' || scope) {
      const from = city ? citySlug(city) : params.get('from')
      const suffix =
        from && cities.some((name) => citySlug(name) === from)
          ? '?from=' + encodeURIComponent(from)
          : ''
      navigate(eventPath(choice).slice(1) + suffix, !!featured)
      return
    }
    const q = new URLSearchParams(params.toString())
    q.set('event', event.id)
    q.set('session', slot.id)
    navigate('?' + q.toString(), !!featured)
  }
  function update(f: Filters) {
    if (
      scope &&
      ((scope.city && f.city !== scope.city) || (scope.topic && f.topic !== scope.topic))
    )
      navigate('?view=search')
    setFilters(f)
    limit(8)
  }
  function go(day?: string) {
    if (!logged) {
      update({ ...emptyFilters, date: day ?? '', until: day ?? '' })
      tab('search')
    } else navigate('?view=calendar' + (day ? '&day=' + day : ''))
  }
  const actions: Actions = {
    account,
    now,
    gate,
    open,
    viewAuthor,
    mark: async (slot, kind) => {
      if (!gate()) return
      const on = !profile.flags[slot.id]?.[kind]
      const overlap =
        kind === 'going' &&
        on &&
        slot.end &&
        items.some(
          (r) =>
            r.kind === 'going' &&
            r.slot.end &&
            Date.parse(r.date) < Date.parse(slot.end!) &&
            Date.parse(r.slot.end) > Date.parse(slot.start),
        )
      if (await account.react(slot.id, kind)) {
        if (kind === 'going')
          notify(
            on
              ? overlap
                ? 'Added · Overlaps another event'
                : 'Added to your calendar'
              : 'Removed from your plans',
          )
        if (kind === 'save') notify(on ? 'Event saved' : 'Removed from saved events')
      }
    },
  }
  const rail = restoring ? (
    <SidebarSkeleton />
  ) : failed ? null : (
    <Sidebar
      items={logged ? items : guestItems}
      today={today}
      open={open}
      go={go}
      now={now}
      logged={logged}
      signIn={() => show('login')}
    />
  )
  const reset = () => {
    update(emptyFilters)
    tab('search')
  }
  return (
    <>
      {structured && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(structured) }}
        />
      )}
      <header className="bar">
        <div className="nav-wrap">
          <Link href="/" className="brand" aria-label="Iventz home">
            <svg aria-hidden viewBox="0 0 32 32" fill="currentColor">
              <path d="M3 10H10L15 24 11.9 30ZM12 10h7l3 7-4 8ZM23 2h7l-6 13-3.5-8Z" />
              <circle cx="6" cy="5" r="3" />
            </svg>
            Iventz
          </Link>
          <nav aria-label="Main navigation">
            {tabs.map(([id, title, Icon]) => (
              <button
                key={id}
                aria-current={view === id ? 'page' : undefined}
                onClick={() => tab(id)}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <span className="location">
            <MapPin />
            {city || featured?.city || 'Linz'}
          </span>
          <button className="primary add" disabled={restoring || failed} onClick={() => add()}>
            <Plus />
            Add event
          </button>
          {restoring ? (
            <span className="user grid place-items-center" role="status">
              <span className="sr-only">Loading your account</span>
              <span className="skeleton size-9" aria-hidden="true" />
            </span>
          ) : failed ? (
            <button className="user" onClick={account.retry}>
              Retry
            </button>
          ) : (
            <button
              className="user"
              aria-label={logged ? 'Your profile' : 'Sign in'}
              aria-current={
                logged && view === 'profile' && member === null && !featured ? 'page' : undefined
              }
              onClick={() => (logged ? tab('profile') : show('login'))}
            >
              {logged ? (
                <Avatar name={profile.alias} src={photoSrc(profile, 'avatar')} />
              ) : (
                'Sign in'
              )}
            </button>
          )}
        </div>
      </header>
      <main
        id="main-content"
        data-feed-order={latest ? 'latest' : 'discover'}
        className={view === 'search' && !featured ? 'wide' : ''}
      >
        {failed && (
          <p role="alert" className="mb-5">
            Couldn’t load your account or event activity.{' '}
            <button className="link" onClick={account.retry}>
              Try again
            </button>
          </p>
        )}
        {featured || requestedEvent ? (
          <div className="columns">
            <section>
              <button
                className="back"
                onClick={() => {
                  if (direct) {
                    const previous = cities.find((name) => citySlug(name) === params.get('from'))
                    navigate(previous ? cityPath(previous).slice(1) : '', true)
                    return
                  }
                  const q = new URLSearchParams(params.toString())
                  q.delete('event')
                  q.delete('session')
                  navigate(q.size ? '?' + q.toString() : '', true)
                }}
              >
                <ArrowLeft />
                Back
              </button>
              {featured && selected ? (
                <Post
                  detail
                  key={featured.id}
                  choice={{ event: featured, slot: selected }}
                  actions={actions}
                />
              ) : (
                <h2>Event unavailable</h2>
              )}
            </section>
            {rail}
          </div>
        ) : view === 'profile' ? (
          restoring ? (
            <ProfileSkeleton />
          ) : failed && !member ? (
            <h1>My profile</h1>
          ) : (
            <ProfilePage
              events={events}
              actions={actions}
              member={member}
              section={params.get('section') ?? 'posts'}
              switchTo={(section) =>
                navigate('?view=profile' + (section === 'posts' ? '' : '&section=' + section), true)
              }
              edit={() => show('profile')}
              add={add}
              calendar={() => tab('calendar')}
              explore={reset}
              logout={async () => {
                if (await account.logout()) navigate('', true)
              }}
            />
          )
        ) : view === 'calendar' ? (
          restoring ? (
            <CalendarSkeleton />
          ) : failed ? (
            <h1>My calendar</h1>
          ) : logged ? (
            <Calendar
              items={items}
              today={today}
              open={open}
              initialDay={selectedDay}
              find={reset}
            />
          ) : (
            <section className="empty">
              <h1>My calendar</h1>
              <p>Sign in to view your plans and deadlines.</p>
              <button className="primary" onClick={gate}>
                Sign in
              </button>
            </section>
          )
        ) : (
          <>
            {view === 'search' ? (
              <SearchPanel
                filters={currentFilters}
                set={update}
                today={today}
                events={events}
                heading={scope && listingHeading(scope)}
                intro={scope && listingIntro(events, scope, now)}
                links={scope && relatedListings(events, scope, now)}
              />
            ) : (
              <div className="feed-heading">
                <h1 className="sr-only">Upcoming events in Linz and across Austria</h1>
                <div className="feed-switch">
                  {restoring ? (
                    <span className="skeleton feed-tab-skeleton" aria-hidden="true" />
                  ) : (
                    <button
                      aria-pressed={!latest}
                      onClick={() => {
                        sort(false)
                        rememberFeed(false)
                        limit(8)
                      }}
                    >
                      {interests.length ? 'For you' : 'Discover'}
                    </button>
                  )}
                  <button
                    aria-pressed={latest}
                    onClick={() => {
                      sort(true)
                      rememberFeed(true)
                      limit(8)
                    }}
                  >
                    Latest
                  </button>
                </div>
                {(cities.length > 0 || topicListings(events, now).length > 0) && (
                  <div className="city-links">
                    {cities.length > 0 && <span>Events in</span>}
                    {cities.slice(0, 6).map((name) => (
                      <Link key={name} href={cityPath(name)} prefetch={false}>
                        {name}
                      </Link>
                    ))}
                    {topicListings(events, now)
                      .filter((item) => !item.city)
                      .slice(0, 6)
                      .map((item) => (
                        <Link key={item.topic} href={listingPath(item)} prefetch={false}>
                          {listingHeading(item)}
                        </Link>
                      ))}
                  </div>
                )}
              </div>
            )}
            <div className="columns">
              <section
                className={view === 'search' ? 'results' : 'stream'}
                aria-label={view === 'search' ? 'Search results' : 'Community events'}
                aria-busy={restoring}
              >
                {visible
                  .slice(0, count)
                  .map((c) =>
                    view === 'search' ? (
                      <SearchResult key={c.slot.id} choice={c} actions={actions} />
                    ) : (
                      <Post key={c.event.id} choice={c} actions={actions} />
                    ),
                  )}
                {!restoring && !visible.length && (
                  <div className="empty">
                    <h2>{!events.length ? 'No events yet' : 'No events found'}</h2>
                    {!events.length && (
                      <>
                        <p className="helper">
                          Share a meetup, workshop or conference with the community.
                        </p>
                        <button
                          className="primary"
                          disabled={restoring || failed}
                          onClick={() => add()}
                        >
                          <Plus />
                          Add the first event
                        </button>
                      </>
                    )}
                    {view === 'search' && (
                      <button className="secondary" onClick={() => update(emptyFilters)}>
                        Clear filters
                      </button>
                    )}
                  </div>
                )}
                {visible.length > count && (
                  <button className="secondary more" onClick={() => limit(count + 8)}>
                    Show more events
                  </button>
                )}
              </section>
              {rail}
            </div>
          </>
        )}
      </main>
      {modal === 'login' && <Login account={account} close={() => show(null)} />}
      {modal === 'profile' && logged && (
        <ProfileDialog
          account={account}
          close={() => show(null)}
          saved={() => {
            show(null)
            notify('Profile updated')
          }}
          topics={[...new Set([...topics, ...events.map((e) => e.topic)])]}
        />
      )}
      {modal === 'add' && logged && (
        <AddDialog
          account={account}
          events={events}
          initial={submission}
          close={() => {
            show(null)
            setSubmission(undefined)
          }}
          open={open}
        />
      )}
      {!modal && (message || account.error) && (
        <div className="toast" role="status">
          {account.error || message}
          <button
            aria-label="Dismiss"
            onClick={() => {
              account.setError('')
              notify('')
            }}
          >
            <X />
          </button>
        </div>
      )}
    </>
  )
}
