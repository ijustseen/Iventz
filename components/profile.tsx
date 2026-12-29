import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronRight,
  Heart,
  Link2,
  LockKeyhole,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Settings,
} from 'lucide-react'
import {
  active,
  when,
  type AuthorCard,
  type Choice,
  type Listing,
  type Submission,
} from '@/lib/model'
import { Avatar } from './art'
import { topicName } from '@/lib/i18n'
import { useI18n } from './i18n'
import { Post, SearchResult, type Actions } from './post'
import { submissionStatus } from './submission'
import { FeedSkeleton } from './skeletons'
import { AccountPrivacy } from './account-privacy'
import { reportPath } from '@/lib/contact'
import { photoSrc } from '@/lib/profile-media'
import { Banner } from './profile-media'
import { ProfileBadges } from './badges'

type Props = {
  events: Listing[]
  actions: Actions
  member: string | null
  section: string
  switchTo: (section: string) => void
  edit: () => void
  add: (s?: Submission) => void
  calendar: () => void
  explore: () => void
  logout: () => void
}

function Header({
  card,
  posts,
  actions,
  edit,
}: {
  card: AuthorCard
  posts: Listing[]
  actions: Actions
  edit?: () => void
}) {
  const { t } = useI18n()
  const x = t.profile
  const [copied, setCopied] = useState(false)
  const [copyUrl, setCopyUrl] = useState('')
  const count = posts.reduce(
    (sum, e) => sum + e.slots.reduce((likes, s) => likes + actions.account.likes(e.id, s.id), 0),
    0,
  )
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    if (!card.public_id) return
    const url = new URL(authorPath(card.public_id), window.location.origin)
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
      setCopyUrl('')
    } catch {
      setCopyUrl(url.href)
    }
  }
  return (
    <header className={'profile-header panel' + (card.cover_hidden ? ' no-cover' : '')}>
      {!card.cover_hidden && <Banner src={photoSrc(card, 'cover')} />}
      <div className="profile-about">
        <div className="profile-portrait">
          <Avatar name={card.alias} src={photoSrc(card, 'avatar')} />
          <div className="profile-tools">
            {card.public_id && posts.length > 0 && (
              <button
                type="button"
                className="secondary"
                title={x.copyLink}
                aria-label={copied ? x.linkCopied : x.copyLink}
                onClick={copy}
              >
                {copied ? <Check /> : <Share2 />}
                <span className="sr-only" role="status">
                  {copied ? x.copied : ''}
                </span>
              </button>
            )}
            {edit && (
              <button className="secondary" onClick={edit}>
                <Pencil size={15} /> {x.edit}
              </button>
            )}
          </div>
        </div>
        {copyUrl && (
          <label className="mb-3">
            {x.publicLink}
            <input readOnly value={copyUrl} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <h1>{card.alias}</h1>
        <ProfileBadges posts={posts} likes={count} owner={!!edit} />
        {card.bio && <p>{card.bio}</p>}
        <div className="profile-stats">
          {card.city && (
            <span>
              <MapPin size={15} />
              {card.city}
            </span>
          )}
          <span>
            <b>{posts.length}</b>
            {x.posts(posts.length)}
          </span>
          <span>
            <b>{count}</b>
            {x.likes(count)}
          </span>
        </div>
      </div>
    </header>
  )
}

function authorPath(key: string) {
  return '/?view=profile&member=' + encodeURIComponent(key)
}

function PrivateSidebar({
  actions,
  edit,
  calendar,
  logout,
  events,
}: Pick<Props, 'actions' | 'edit' | 'calendar' | 'logout' | 'events'>) {
  const { locale, t } = useI18n()
  const x = t.profile
  const { account, now } = actions
  const interests = account.profile.interests
  const going = marked(events, actions, 'going').filter(({ slot }) => active(slot, now))
  return (
    <aside className="stack profile-aside">
      <section className="panel">
        <div className="profile-heading">
          <h3>{x.interests}</h3>
          <button className="link" onClick={edit}>
            {interests.length ? t.common.edit : t.common.add}
          </button>
        </div>
        {interests.length ? (
          <div className="profile-topics">
            {interests.map((topic) => (
              <span key={topic}>{topicName(topic, t)}</span>
            ))}
          </div>
        ) : (
          <p className="helper">{x.pickTopics}</p>
        )}
        <small>
          <LockKeyhole size={13} />
          {x.onlyYou}
        </small>
      </section>
      <section className="panel">
        <div className="profile-heading">
          <h3>{x.going}</h3>
          <CalendarDays />
        </div>
        {going.length ? (
          going.slice(0, 3).map((c) => (
            <button className="appt going" key={c.slot.id} onClick={() => actions.open(c)}>
              <small>{when(c.slot, false, locale)}</small>
              <b>{c.event.title}</b>
            </button>
          ))
        ) : (
          <p className="helper">{x.goingEmpty}</p>
        )}
        <button className="link mt-4" onClick={calendar}>
          {t.common.myCalendar} <ArrowRight size={15} />
        </button>
      </section>
      <section className="panel">
        <div className="profile-heading">
          <h3>{x.account}</h3>
          <LockKeyhole size={15} />
        </div>
        <p className="helper">{account.email || x.demoAccount}</p>
        <Link className="link mt-3" href="/settings?section=account" prefetch={false}>
          <Settings size={16} /> {t.settings.title}
        </Link>
        {account.profile.public_id &&
          events.some((e) => e.author_key === account.profile.public_id) && (
            <div className="mt-4">
              <Link className="link" href={authorPath(account.profile.public_id)} prefetch={false}>
                {x.viewPublic} <ArrowRight size={15} />
              </Link>
            </div>
          )}
        <button className="sign-out" disabled={account.busy} onClick={logout}>
          <LogOut size={16} />
          {x.signOut}
        </button>
      </section>
      <AccountPrivacy account={account} />
    </aside>
  )
}

function marked(events: Listing[], actions: Actions, kind: 'like' | 'save' | 'going'): Choice[] {
  const { flags } = actions.account.profile
  const now = actions.now
  return events
    .flatMap((event) =>
      event.slots.filter((slot) => flags[slot.id]?.[kind]).map((slot) => ({ event, slot })),
    )
    .sort((a, b) => {
      const diff = Date.parse(a.slot.start) - Date.parse(b.slot.start)
      const next = active(a.slot, now)
      return next === active(b.slot, now) ? (next ? diff : -diff) : next ? -1 : 1
    })
}
function ProfilePosts({ posts, actions }: { posts: Listing[]; actions: Actions }) {
  const { t } = useI18n()
  const [limit, setLimit] = useState(8)
  return (
    <div className="stream">
      {posts.slice(0, limit).map((event) => (
        <Post
          key={event.id}
          actions={actions}
          choice={{
            event,
            slot:
              event.slots.find((s) => active(s, actions.now)) ??
              event.slots[event.slots.length - 1],
          }}
        />
      ))}
      {posts.length > limit && (
        <button className="secondary more" onClick={() => setLimit(limit + 8)}>
          {t.profile.morePosts}
        </button>
      )}
    </div>
  )
}
export function ProfileSkeleton() {
  return (
    <div className="columns" aria-busy="true">
      <div className="stack">
        <div className="panel profile-header" aria-hidden="true">
          <div className="skeleton profile-banner" />
          <div className="profile-about">
            <div className="profile-portrait">
              <span className="avatar skeleton" />
            </div>
            <span className="skeleton h-8 w-2/5" />
            <span className="skeleton h-4 w-1/3 mt-3" />
          </div>
        </div>
        <span className="skeleton h-7 w-2/3 my-2" />
        <FeedSkeleton />
      </div>
      <aside className="panel stack" aria-hidden="true">
        <span className="skeleton h-5 w-1/2" />
        <span className="skeleton h-9 w-full" />
      </aside>
    </div>
  )
}

function PublicProfile({
  member,
  posts,
  actions,
}: {
  member: string
  posts: Listing[]
  actions: Actions
}) {
  const { t } = useI18n()
  const { db, profile } = actions.account
  const own = profile.public_id === member
  const [card, setCard] = useState<AuthorCard | null | undefined>()
  useEffect(() => {
    if (!db || own) return
    const controller = new AbortController()
    void db
      .rpc('author_card', { member })
      .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]))
      .maybeSingle()
      .then(({ data, error }) => {
        if (!controller.signal.aborted) setCard(error ? null : (data as AuthorCard | null))
      })
    return () => controller.abort()
  }, [db, member, own])
  const author = own ? profile : card && { ...card, ...actions.account.media?.[member] }
  if (author === undefined) return <ProfileSkeleton />
  if (!author)
    return (
      <div className="empty panel">
        <h2>{t.profile.unavailable}</h2>
        <button className="secondary" onClick={() => window.location.reload()}>
          {t.common.tryAgain}
        </button>
      </div>
    )
  return (
    <div className="public-profile stack">
      <Header posts={posts} actions={actions} card={author} />
      {!own && (
        <a className="report-profile" href={reportPath({ member })}>
          {t.profile.report}
        </a>
      )}
      <h2 className="mt-2">{t.profile.postsHeading}</h2>
      <ProfilePosts posts={posts.map((e) => ({ ...e, author: author.alias }))} actions={actions} />
    </div>
  )
}

const tabs = [
  ['posts', 'tabPosts'],
  ['saved', 'tabSaved'],
  ['liked', 'tabLiked'],
  ['submissions', 'tabSubmissions'],
] as const
export default function ProfilePage(props: Props) {
  const { actions, events, member, edit, add, section, switchTo, explore } = props
  const { t } = useI18n()
  const x = t.profile
  const { account } = actions
  const { profile } = account
  const key = member ?? profile.public_id
  const posts = key
    ? events
        .filter((event) => event.author_key === key)
        .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    : events.filter((event) => account.mine?.(event))
  if (member !== null) {
    return posts.length ? (
      <PublicProfile key={member} posts={posts} member={member} actions={actions} />
    ) : (
      <section className="empty panel">
        <h1>{x.unavailable}</h1>
        <button className="secondary" onClick={explore}>
          {t.common.exploreEvents}
        </button>
      </section>
    )
  }
  if (!account.logged)
    return (
      <section className="empty panel">
        <h1>{t.common.myProfile}</h1>
        <p>{x.guest}</p>
        <button className="primary" onClick={actions.gate}>
          {t.common.signIn}
        </button>
      </section>
    )
  const saved = marked(events, actions, 'save')
  const liked = marked(events, actions, 'like')
  const rows = section === 'saved' ? saved : liked
  const counts = {
    posts: posts.length,
    saved: saved.length,
    liked: liked.length,
    submissions: profile.submissions.length,
  }
  const current = tabs.find(([id]) => id === section)?.[0] ?? 'posts'
  return (
    <div className="columns profile-page">
      <div className="min-w-0">
        <Header card={profile} actions={actions} edit={edit} posts={posts} />
        <div className="profile-tabs" role="group" aria-label={x.activity}>
          {tabs.map(([id, title]) => (
            <button key={id} aria-pressed={current === id} onClick={() => switchTo(id)}>
              {x[title]} <span>{counts[id]}</span>
            </button>
          ))}
        </div>
        {current !== 'posts' && (
          <p className="profile-privacy helper">
            <LockKeyhole size={13} />
            {x.privateList}
          </p>
        )}
        {!counts[current] ? (
          <section className="panel empty">
            {current === 'posts' || current === 'submissions' ? (
              <>
                {current === 'posts' ? <Plus /> : <Link2 />}
                <h2>{current === 'posts' ? x.firstEvent : x.noSubmissions}</h2>
                <p className="helper">{x.startWithLink}</p>
                <button className="primary" onClick={() => add()}>
                  <Plus />
                  {t.common.addEvent}
                </button>
              </>
            ) : (
              <>
                {current === 'saved' ? <Bookmark /> : <Heart />}
                <h2>{current === 'saved' ? x.noSaved : x.noLikes}</h2>
                <p className="helper">{current === 'saved' ? x.savedHint : x.likesHint}</p>
                <button className="primary" onClick={explore}>
                  {t.common.exploreEvents}
                </button>
              </>
            )}
          </section>
        ) : current === 'posts' ? (
          <ProfilePosts posts={posts} actions={actions} />
        ) : current === 'submissions' ? (
          <div className="panel profile-submissions">
            {profile.submissions.map((s) => (
              <button key={s.id} onClick={() => add(s)}>
                <Link2 />
                <span>
                  <b>
                    {(s.event_id && events.find((e) => e.id === s.event_id)?.title) ||
                      s.draft?.title ||
                      s.url ||
                      t.add.announcement}
                  </b>
                  <small>{s.url ? new URL(s.url).hostname : t.add.announcement}</small>
                </span>
                <span className="tag">{submissionStatus(s, t)}</span>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        ) : (
          <section className="results">
            {rows.map((c) => (
              <SearchResult key={c.slot.id} choice={c} actions={actions} />
            ))}
          </section>
        )}
      </div>
      <PrivateSidebar {...props} />
    </div>
  )
}
