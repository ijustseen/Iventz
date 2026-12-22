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
import { Post, SearchResult, type Actions } from './post'
import { submissionStatus } from './submission'
import { FeedSkeleton } from './skeletons'
import { AccountPrivacy } from './account-privacy'
import { reportPath } from '@/lib/contact'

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

function Landscape() {
  return (
    <svg
      className="profile-banner"
      aria-hidden="true"
      viewBox="0 0 760 124"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="760" height="124" fill="#cbdafa" />
      <circle cx="554" cy="65" r="43" fill="#ff9165" />
      <path d="M0 87 Q120 0 213 43 T410 78 Q469 46 547 81 T760 14 V124 H0Z" fill="#9daffa" />
      <path d="M0 26 Q76 32 170 83 T342 90 Q413 54 521 91 T760 45 V124 H0Z" fill="#6078e8" />
      <path d="M0 52 Q91 49 191 102 T422 106 Q535 97 654 67 T760 65 V124 H0Z" fill="#334ad2" />
      <path d="M372 124 Q486 70 589 105 T760 66 V124Z" fill="#1c329d" />
      <g stroke="#f5f5ff" fill="none" opacity=".42" strokeWidth=".85">
        {Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            d={`M-10 ${4 * i + 6} C78 ${4 * i + 6} 160 ${169 + i * 1.5} 338 ${77 + 4 * i} S542 ${214 + i * 3} 795 ${4 * i - 6}`}
          />
        ))}
      </g>
      <g stroke="#243b9d" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d="M417 38q7-3 13 3q4-8 11-8M451 23q4-1 8 2q2-5 7-5M465 40q4-1 7 2q2-5 7-5" />
      </g>
    </svg>
  )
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
    <header className="profile-header panel">
      <Landscape />
      <div className="profile-about">
        <div className="profile-portrait">
          <Avatar name={card.alias} />
          <div className="profile-tools">
            {card.public_id && posts.length > 0 && (
              <button
                type="button"
                className="secondary"
                title="Copy public profile link"
                aria-label={copied ? 'Profile link copied' : 'Copy public profile link'}
                onClick={copy}
              >
                {copied ? <Check /> : <Share2 />}
                <span className="sr-only" role="status">
                  {copied ? 'Link copied' : ''}
                </span>
              </button>
            )}
            {edit && (
              <button className="secondary" onClick={edit}>
                <Pencil size={15} /> Edit profile
              </button>
            )}
          </div>
        </div>
        {copyUrl && (
          <label className="mb-3">
            Public profile link
            <input readOnly value={copyUrl} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <h1>{card.alias}</h1>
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
            {posts.length === 1 ? 'post' : 'posts'}
          </span>
          <span>
            <b>{count}</b>
            {count === 1 ? 'like received' : 'likes received'}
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
  const { account, now } = actions
  const interests = account.profile.interests
  const going = marked(events, actions, 'going').filter(({ slot }) => active(slot, now))
  return (
    <aside className="stack profile-aside">
      <section className="panel">
        <div className="profile-heading">
          <h3>My interests</h3>
          <button className="link" onClick={edit}>
            {interests.length ? 'Edit' : 'Add'}
          </button>
        </div>
        {interests.length ? (
          <div className="profile-topics">
            {interests.map((topic) => (
              <span key={topic}>{topic}</span>
            ))}
          </div>
        ) : (
          <p className="helper">Pick topics to personalize your feed.</p>
        )}
        <small>
          <LockKeyhole size={13} />
          Only you
        </small>
      </section>
      <section className="panel">
        <div className="profile-heading">
          <h3>Going</h3>
          <CalendarDays />
        </div>
        {going.length ? (
          going.slice(0, 3).map((c) => (
            <button className="appt going" key={c.slot.id} onClick={() => actions.open(c)}>
              <small>{when(c.slot)}</small>
              <b>{c.event.title}</b>
            </button>
          ))
        ) : (
          <p className="helper">Events you’re going to will appear here.</p>
        )}
        <button className="link mt-4" onClick={calendar}>
          My calendar <ArrowRight size={15} />
        </button>
      </section>
      <section className="panel">
        <div className="profile-heading">
          <h3>Account</h3>
          <LockKeyhole size={15} />
        </div>
        <p className="helper">{account.email || 'Demo account'}</p>
        {account.profile.public_id &&
          events.some((e) => e.author_key === account.profile.public_id) && (
            <div className="mt-4">
              <Link className="link" href={authorPath(account.profile.public_id)} prefetch={false}>
                View public profile <ArrowRight size={15} />
              </Link>
            </div>
          )}
        <button className="sign-out" disabled={account.busy} onClick={logout}>
          <LogOut size={16} />
          Sign out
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
          Show more posts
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
  const author = own ? profile : card
  if (author === undefined) return <ProfileSkeleton />
  if (!author)
    return (
      <div className="empty panel">
        <h2>Profile unavailable</h2>
        <button className="secondary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    )
  return (
    <div className="public-profile stack">
      <Header posts={posts} actions={actions} card={author} />
      {!own && (
        <a className="report-profile" href={reportPath({ member })}>
          Report profile
        </a>
      )}
      <h2 className="mt-2">Posts</h2>
      <ProfilePosts posts={posts.map((e) => ({ ...e, author: author.alias }))} actions={actions} />
    </div>
  )
}

const tabs = [
  ['posts', 'Posts'],
  ['saved', 'Saved'],
  ['liked', 'Liked'],
  ['submissions', 'Submissions'],
] as const
export default function ProfilePage(props: Props) {
  const { actions, events, member, edit, add, section, switchTo, explore } = props
  const { account } = actions
  const { profile } = account
  const key = member ?? profile.public_id
  const posts = key
    ? events
        .filter((event) => event.author_key === key)
        .sort((a, b) => Date.parse(b.published) - Date.parse(a.published))
    : []
  if (member !== null) {
    return posts.length ? (
      <PublicProfile key={member} posts={posts} member={member} actions={actions} />
    ) : (
      <section className="empty panel">
        <h1>Profile unavailable</h1>
        <button className="secondary" onClick={explore}>
          Explore events
        </button>
      </section>
    )
  }
  if (!account.logged)
    return (
      <section className="empty panel">
        <h1>My profile</h1>
        <p>Sign in to see your posts and saved events.</p>
        <button className="primary" onClick={actions.gate}>
          Sign in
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
        <div className="profile-tabs" role="group" aria-label="My activity">
          {tabs.map(([id, title]) => (
            <button key={id} aria-pressed={current === id} onClick={() => switchTo(id)}>
              {title} <span>{counts[id]}</span>
            </button>
          ))}
        </div>
        {current !== 'posts' && (
          <p className="profile-privacy helper">
            <LockKeyhole size={13} />
            Only you can see this list
          </p>
        )}
        {!counts[current] ? (
          <section className="panel empty">
            {current === 'posts' || current === 'submissions' ? (
              <>
                {current === 'posts' ? <Plus /> : <Link2 />}
                <h2>{current === 'posts' ? 'Share your first event' : 'No submissions yet'}</h2>
                <p className="helper">Found an event worth sharing? Start with a link.</p>
                <button className="primary" onClick={() => add()}>
                  <Plus />
                  Add event
                </button>
              </>
            ) : (
              <>
                {current === 'saved' ? <Bookmark /> : <Heart />}
                <h2>{current === 'saved' ? 'No saved events yet' : 'No likes yet'}</h2>
                <p className="helper">
                  {current === 'saved'
                    ? 'Bookmark events to find them here.'
                    : 'Events you like will appear here.'}
                </p>
                <button className="primary" onClick={explore}>
                  Explore events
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
                      s.url}
                  </b>
                  <small>{new URL(s.url).hostname}</small>
                </span>
                <span className="tag">{submissionStatus(s)}</span>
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
