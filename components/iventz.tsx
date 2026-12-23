'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, CalendarDays, Compass, MapPin, Plus, Search, X } from 'lucide-react'
import { useAccount } from '@/lib/account'
import { rememberFeed } from '@/lib/preferences'
import { eventTitle } from '@/lib/share'
import {
  cityPath,
  eventBySlug,
  eventCities,
  eventPath,
  eventSchemaData,
  jsonLd,
} from '@/lib/discovery'
import {
  listingAt,
  listingByKey,
  listingHeading,
  listingIntro,
  listingKey,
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
import { useI18n } from './i18n'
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
  ['feed', Compass],
  ['search', Search],
  ['calendar', CalendarDays],
] as const

export default function Iventz({
  events,
  activity,
  now,
  initialLatest = false,
  siteOrigin,
}: Props) {
  const { locale, t } = useI18n()
  const account = useAccount(events, activity)
  const params = useSearchParams()
  const path = usePathname() ?? '/'
  const cities = useMemo(() => eventCities(events, now), [events, now])
  const scope = useMemo(() => listingAt(events, now, path), [events, now, path])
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
      ? eventSchemaData({ event: featured, slot: selected }, siteOrigin)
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
      ? eventTitle({ event: featured, slot: selected }, locale)
      : scope
        ? listingTitle(scope, locale)
        : view === 'search'
          ? t.meta.searchTitle
          : t.meta.siteTitle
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
      const origin = scope ?? listingByKey(events, now, params.get('from'))
      const suffix = origin ? '?from=' + encodeURIComponent(listingKey(origin)) : ''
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
          notify(on ? (overlap ? t.toast.addedOverlap : t.toast.added) : t.toast.removedPlan)
        if (kind === 'save') notify(on ? t.toast.saved : t.toast.unsaved)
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
          <Link href="/" className="brand" aria-label={t.common.home}>
            <svg aria-hidden viewBox="0 0 32 32" fill="currentColor">
              <path d="M3 10H10L15 24 11.9 30ZM12 10h7l3 7-4 8ZM23 2h7l-6 13-3.5-8Z" />
              <circle cx="6" cy="5" r="3" />
            </svg>
            Iventz
          </Link>
          <nav aria-label={t.nav.main}>
            {tabs.map(([id, Icon]) => (
              <button
                key={id}
                aria-current={view === id ? 'page' : undefined}
                onClick={() => tab(id)}
              >
                <Icon />
                {t.nav[id]}
              </button>
            ))}
          </nav>
          <span className="location">
            <MapPin />
            {scope?.city || featured?.city || 'Linz'}
          </span>
          <button className="primary add" disabled={restoring || failed} onClick={() => add()}>
            <Plus />
            {t.common.addEvent}
          </button>
          {restoring ? (
            <span className="user grid place-items-center" role="status">
              <span className="sr-only">{t.nav.loadingAccount}</span>
              <span className="skeleton size-9" aria-hidden="true" />
            </span>
          ) : failed ? (
            <button className="user" onClick={account.retry}>
              {t.common.retry}
            </button>
          ) : (
            <button
              className="user"
              aria-label={logged ? t.nav.yourProfile : t.common.signIn}
              aria-current={
                logged && view === 'profile' && member === null && !featured ? 'page' : undefined
              }
              onClick={() => (logged ? tab('profile') : show('login'))}
            >
              {logged ? (
                <Avatar name={profile.alias} src={photoSrc(profile, 'avatar')} />
              ) : (
                t.common.signIn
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
            {t.nav.accountFailed}{' '}
            <button className="link" onClick={account.retry}>
              {t.common.tryAgain}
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
                    const previous = listingByKey(events, now, params.get('from'))
                    navigate(previous ? listingPath(previous).slice(1) : '', true)
                    return
                  }
                  const q = new URLSearchParams(params.toString())
                  q.delete('event')
                  q.delete('session')
                  navigate(q.size ? '?' + q.toString() : '', true)
                }}
              >
                <ArrowLeft />
                {t.common.back}
              </button>
              {featured && selected ? (
                <Post
                  detail
                  key={featured.id}
                  choice={{ event: featured, slot: selected }}
                  actions={actions}
                />
              ) : (
                <h2>{t.feed.unavailable}</h2>
              )}
            </section>
            {rail}
          </div>
        ) : view === 'profile' ? (
          restoring ? (
            <ProfileSkeleton />
          ) : failed && !member ? (
            <h1>{t.common.myProfile}</h1>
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
            <h1>{t.common.myCalendar}</h1>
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
              <h1>{t.common.myCalendar}</h1>
              <p>{t.feed.calendarGuest}</p>
              <button className="primary" onClick={gate}>
                {t.common.signIn}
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
                heading={scope && listingHeading(scope, locale)}
                intro={scope && listingIntro(events, scope, now, locale)}
                links={scope && relatedListings(events, scope, now)}
              />
            ) : (
              <div className="feed-heading">
                <h1 className="sr-only">{t.feed.heading}</h1>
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
                      {interests.length ? t.feed.forYou : t.feed.discover}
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
                    {t.feed.latest}
                  </button>
                </div>
                {(cities.length > 0 || topicListings(events, now).length > 0) && (
                  <div className="city-links">
                    {cities.length > 0 && <span>{t.feed.eventsIn}</span>}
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
                          {listingHeading(item, locale)}
                        </Link>
                      ))}
                  </div>
                )}
              </div>
            )}
            <div className="columns">
              <section
                className={view === 'search' ? 'results' : 'stream'}
                aria-label={view === 'search' ? t.feed.results : t.feed.community}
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
                    <h2>{!events.length ? t.feed.none : t.feed.notFound}</h2>
                    {!events.length && (
                      <>
                        <p className="helper">{t.feed.shareFirst}</p>
                        <button
                          className="primary"
                          disabled={restoring || failed}
                          onClick={() => add()}
                        >
                          <Plus />
                          {t.feed.addFirst}
                        </button>
                      </>
                    )}
                    {view === 'search' && (
                      <button className="secondary" onClick={() => update(emptyFilters)}>
                        {t.feed.clearFilters}
                      </button>
                    )}
                  </div>
                )}
                {visible.length > count && (
                  <button className="secondary more" onClick={() => limit(count + 8)}>
                    {t.feed.more}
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
            notify(t.toast.profileUpdated)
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
            aria-label={t.common.dismiss}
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
