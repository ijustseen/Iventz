'use client'

import { useEffect, useMemo, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  Compass,
  MapPin,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useAccount } from '@/lib/account'
import { rankFeed } from '@/lib/recommendations'
import { topicName } from '@/lib/i18n'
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
  postListing,
  relatedListings,
  topicListings,
} from '@/lib/listings'
import { photoSrc } from '@/lib/profile-media'
import {
  dayKey,
  emptyFilters,
  eventLocation,
  locationKey,
  locationOptions,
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
import { Avatar, Brand } from './art'
import { useI18n } from './i18n'
import { Post, SearchResult, type Actions } from './post'
import { Calendar, Sidebar } from './calendar'
import SearchPanel from './search'
import { Login, ProfileDialog } from './dialogs'
import { Notifications } from './notifications'
import { ChangeDialog, DeletePostDialog } from './changes'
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
type Dialog = 'login' | 'profile' | 'interests' | 'add' | null
const tabs = [
  ['feed', Compass],
  ['search', Search],
  ['calendar', CalendarDays],
] as const

function FeedPosts({
  choices,
  events,
  actions,
  latest,
  count,
  filtered,
}: {
  choices: Choice[]
  events: Listing[]
  actions: Actions
  latest: boolean
  count: number
  filtered: boolean
}) {
  const { t } = useI18n()
  const { profile } = actions.account
  // Capture reactions on entering the feed so a click never moves the post being read.
  const [flags] = useState(profile.flags)
  const { city, interests } = profile
  const ranked = useMemo(
    () =>
      rankFeed(
        choices,
        events,
        actions.now,
        { city: filtered ? '' : city, interests, flags },
        latest,
      ),
    [choices, events, actions.now, filtered, city, interests, flags, latest],
  )
  return ranked
    .slice(0, count)
    .map(({ choice, reason }) => (
      <Post
        key={choice.event.id}
        choice={choice}
        actions={actions}
        reason={
          reason &&
          t.feed.reasons[reason.kind](
            reason.kind === 'interest' || reason.kind === 'topic'
              ? topicName(reason.value, t)
              : reason.value,
          )
        }
      />
    ))
}

// A shared link is server-rendered with one post. Leaving it must load the
// destination's data instead of changing the URL over the same single post.
export function SinglePost(props: Props) {
  const router = useRouter()
  return <Iventz {...props} detailRouter={router} />
}

export default function Iventz({
  events: catalog,
  activity,
  now,
  initialLatest = false,
  siteOrigin,
  detailRouter,
}: Props & { detailRouter?: ReturnType<typeof useRouter> }) {
  const { locale, t } = useI18n()
  const account = useAccount(catalog, activity, detailRouter ? now : undefined)
  const events = useMemo(() => {
    const visible = account.deleted?.length
      ? catalog.filter((event) => !account.deleted?.includes(event.id))
      : catalog
    return account.modified
      ? visible.map((event) => account.modified?.[event.id] ?? event)
      : visible
  }, [catalog, account.deleted, account.modified])
  const [editing, setEditing] = useState<Choice>()
  const [deleting, setDeleting] = useState<Listing>()
  const params = useSearchParams()
  const path = usePathname() ?? '/'
  const cities = useMemo(() => eventCities(events, now), [events, now])
  const topicLinks = useMemo(
    () =>
      topicListings(events, now)
        .filter((item) => !item.city)
        .slice(0, 6),
    [events, now],
  )
  const scope = useMemo(() => listingAt(events, now, path), [events, now, path])
  const direct =
    path.startsWith('/events/') && !scope ? eventBySlug(events, path.split('/').pop()!) : undefined
  const view = scope ? 'search' : direct ? 'feed' : (params.get('view') ?? 'feed')
  const [modal, show] = useState<Dialog>(null)
  const [submission, setSubmission] = useState<Submission>()
  const member = params.get('member')
  const [filters, setFilters] = useState<Filters>(() => {
    const day = params.get('day')
    return view === 'search' &&
      day &&
      /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(Date.parse(day))
      ? { ...emptyFilters, date: day, until: day }
      : emptyFilters
  })
  const [latest, sort] = useState(initialLatest)
  const [count, limit] = useState(8)
  const [message, notify] = useState('')
  const today = dayKey(new Date(now))
  const choices = useMemo(() => search(events, emptyFilters, now), [events, now])
  const places = useMemo(() => locationOptions(choices), [choices])
  const requestedCity = scope?.city || params.get('city')?.trim().slice(0, 90) || 'All'
  const city =
    places.find((place) => locationKey(place) === locationKey(requestedCity)) ?? requestedCity
  const feed = useMemo(
    () =>
      city === 'All'
        ? choices
        : choices.filter(({ event }) => locationKey(eventLocation(event)) === locationKey(city)),
    [choices, city],
  )
  const currentFilters = useMemo(
    () => ({ ...filters, city, topic: scope?.topic ?? filters.topic }),
    [scope, filters, city],
  )
  const results = useMemo(
    () => (view === 'search' ? search(events, currentFilters, now) : choices),
    [events, currentFilters, now, choices, view],
  )
  const { profile, logged, restoring, failed } = account
  const guest = !logged && !restoring && !failed
  const items = useMemo(
    () =>
      plans(logged && account.schedule ? [...events, ...account.schedule] : events, profile.flags),
    [events, profile.flags, logged, account.schedule],
  )
  const interests = profile.interests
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
  const guestChoices =
    !logged && detailRouter && account.schedule
      ? search(account.schedule, { ...emptyFilters, city }, now)
      : feed
  const guestItems: Plan[] = guestChoices.map((c) => ({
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
  function navigate(path: string, replace = false, place = city) {
    const [route, query] = path.split('?')
    const target = new URLSearchParams(query)
    if (place !== 'All' && !route.startsWith('events/in/') && !route.startsWith('events/topic/'))
      target.set('city', place)
    else target.delete('city')
    const url = '/' + route + (target.size ? '?' + target.toString() : '')
    if (detailRouter) {
      if (replace) detailRouter.replace(url)
      else detailRouter.push(url)
      return
    }
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
    window.scrollTo({ top: 0 })
    limit(8)
  }
  function tab(name: string) {
    if (name === 'calendar' && guest) {
      show('login')
      if (!detailRouter) navigate('?view=calendar')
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
      const origin = detailRouter
        ? postListing(event, params.get('from'))
        : (scope ?? listingByKey(events, now, params.get('from')))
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
    if (f.city !== city || (scope?.topic && f.topic !== scope.topic))
      navigate('?view=search', false, f.city)
    setFilters(f)
    limit(8)
  }
  function go(day?: string) {
    if (!logged) {
      if (detailRouter) return navigate('?view=search' + (day ? '&day=' + day : ''))
      setFilters({ ...emptyFilters, date: day ?? '', until: day ?? '' })
      tab('search')
    } else navigate('?view=calendar' + (day ? '&day=' + day : ''))
  }
  const actions: Actions = {
    account,
    remove: (event) => {
      if (!account.mine(event)) return
      account.setError('')
      setDeleting(event)
    },
    edit: (choice) => {
      if (gate()) {
        account.setError('')
        setEditing(choice)
      }
    },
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
  const rail =
    restoring || (detailRouter && account.db && !failed && account.schedule === undefined) ? (
      <SidebarSkeleton />
    ) : failed || account.schedule === null ? null : (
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
    setFilters(emptyFilters)
    tab('search')
  }
  const locationPicker = (
    <div className="location-picker">
      <MapPin aria-hidden="true" />
      <select
        aria-label={t.search.location}
        value={city}
        onChange={(e) => {
          const place = e.target.value
          if (view === 'search') update({ ...currentFilters, city: place })
          else navigate('', false, place)
        }}
      >
        <option value="All">{t.feed.allPlaces}</option>
        {city !== 'All' && !places.includes(city) && <option value={city}>{city}</option>}
        {places.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" />
    </div>
  )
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
          <Brand label={t.common.home} />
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
          <button
            className="primary add"
            aria-label={t.common.addEvent}
            disabled={restoring || failed}
            onClick={() => add()}
          >
            <Plus />
            <span>{t.common.addEvent}</span>
          </button>
          {logged && <Notifications key={account.sessionKey} account={account} events={events} />}
          <Link
            className="settings-link"
            prefetch={false}
            href="/settings"
            aria-label={t.settings.title}
            title={t.settings.title}
          >
            <Settings size={20} />
          </Link>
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
                    const previous = detailRouter
                      ? postListing(direct.event, params.get('from'))
                      : listingByKey(events, now, params.get('from'))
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
                locationPicker={locationPicker}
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
                <div className="feed-controls">
                  {locationPicker}
                  {logged && !latest && (
                    <button className="tune-feed" onClick={() => show('interests')}>
                      <SlidersHorizontal />
                      {interests.length ? t.feed.tune : t.feed.choose}
                    </button>
                  )}
                </div>
                {city === 'All' && (cities.length > 0 || topicLinks.length > 0) && (
                  <div className="city-links">
                    {cities.length > 0 && <span>{t.feed.eventsIn}</span>}
                    {cities.slice(0, 6).map((name) => (
                      <Link key={name} href={cityPath(name)} prefetch={false}>
                        {name}
                      </Link>
                    ))}
                    {topicLinks.map((item) => (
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
                {view === 'search' ? (
                  results
                    .slice(0, count)
                    .map((c) => <SearchResult key={c.slot.id} choice={c} actions={actions} />)
                ) : (
                  <FeedPosts
                    key={JSON.stringify([logged, profile.public_id, interests, latest, city])}
                    choices={feed}
                    events={events}
                    actions={actions}
                    latest={latest}
                    count={count}
                    filtered={city !== 'All'}
                  />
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
                    {(view === 'search' || city !== 'All') && (
                      <button
                        className="secondary"
                        onClick={() =>
                          view === 'search' ? update(emptyFilters) : navigate('', false, 'All')
                        }
                      >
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
      {deleting && logged && (
        <DeletePostDialog
          key={account.sessionKey}
          event={deleting}
          account={account}
          close={() => {
            account.setError('')
            setDeleting(undefined)
          }}
          deleted={() => {
            setDeleting(undefined)
            if (direct) navigate('', true, 'All')
            else if (requestedEvent) {
              const q = new URLSearchParams(params.toString())
              q.delete('event')
              q.delete('session')
              navigate(q.size ? '?' + q.toString() : '', true)
            }
            notify(t.changes.deleted)
          }}
        />
      )}
      {editing && logged && (
        <ChangeDialog
          key={account.sessionKey}
          account={account}
          choice={editing}
          close={() => {
            account.setError('')
            setEditing(undefined)
          }}
          saved={(own) => {
            setEditing(undefined)
            notify(own ? t.changes.updated : account.db ? t.changes.sent : t.changes.demoSent)
          }}
        />
      )}
      {modal === 'login' && <Login account={account} close={() => show(null)} />}
      {(modal === 'profile' || modal === 'interests') && logged && (
        <ProfileDialog
          account={account}
          interestsOnly={modal === 'interests'}
          close={() => show(null)}
          saved={() => {
            show(null)
            notify(t.toast.profileUpdated)
          }}
          topics={[...new Set([...topics, ...interests, ...events.map((e) => e.topic)])]}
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
      {!modal && !editing && !deleting && (message || account.error) && (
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
