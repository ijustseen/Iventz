import { useState } from 'react'
import {
  ArrowUp,
  Bookmark,
  CalendarPlus,
  Check,
  Clock3,
  Heart,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react'
import type { Account } from '@/lib/account'
import {
  active,
  clock,
  dayKey,
  label,
  relative,
  when,
  type Choice,
  type Listing,
  type Mark,
  type Slot,
} from '@/lib/model'
import { Avatar, Cover } from './art'
import { ReactionsSkeleton } from './skeletons'
import { EventSources } from './event-sources'
import { SharePost } from './share-post'
import { reportPath } from '@/lib/contact'
import { photoSrc } from '@/lib/profile-media'
import { cityPath, citySlug, eventPath } from '@/lib/discovery'
import { eventFilePath } from '@/lib/ics'

function eventClick(e: React.MouseEvent<HTMLAnchorElement>, actions: Actions, choice: Choice) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented)
    return
  e.preventDefault()
  actions.open(choice)
}

export type Actions = {
  account: Account
  now: number
  open: (choice: Choice) => void
  viewAuthor: (key: string) => void
  gate: () => boolean
  mark: (slot: Slot, kind: Mark) => void
}
function Controls({
  choice,
  actions,
  talk,
}: {
  choice: Choice
  actions: Actions
  talk?: () => void
}) {
  const { account, mark } = actions,
    { event, slot } = choice
  if (account.failed)
    return (
      <div className="reactions">
        <SharePost choice={choice} />
      </div>
    )
  if (!account.ready) return <ReactionsSkeleton compact={!talk} />
  const flags = account.profile.flags[slot.id] ?? {}
  const control = (kind: Mark, title: string, icon: React.ReactNode) => (
    <button
      className={kind}
      type="button"
      disabled={account.busy || (slot.status === 'cancelled' && !flags[kind])}
      aria-label={title + ' ' + event.title}
      aria-pressed={!!flags[kind]}
      onClick={() => mark(slot, kind)}
    >
      {icon}
    </button>
  )
  return (
    <div className="reactions">
      {control(
        'like',
        'Like',
        <>
          <Heart />
          {talk && account.likes(event.id, slot.id)}
        </>,
      )}
      {talk && (
        <button onClick={talk} aria-label={'Comments on ' + event.title}>
          <MessageCircle />
          {account.discussion(event.id).length}
        </button>
      )}
      <SharePost choice={choice} />
      {control('save', 'Save', <Bookmark />)}
      {control('going', 'Going to', <>{flags.going ? <Check /> : <Plus />}Going</>)}
    </div>
  )
}
function DateInfo({
  event,
  slot,
  compact = false,
  detail = false,
}: {
  event: Listing
  slot: Slot
  compact?: boolean
  detail?: boolean
}) {
  const Title = detail ? 'h1' : 'h2'
  return (
    <div className="event-copy">
      <time className="when" dateTime={slot.start}>
        {compact ? (
          <>
            <span className="wday">{label(dayKey(slot.start), 'weekday')}</span>
            <span className="full-date">{label(dayKey(slot.start))}</span> · {clock(slot.start)} ·{' '}
            {event.type}
          </>
        ) : (
          when(slot, detail)
        )}
      </time>
      <Title className="event-title">{event.title}</Title>
      <span className="meta">
        {[
          event.venue.trim().toLowerCase() === event.city.trim().toLowerCase() ? '' : event.venue,
          event.city,
          event.price === 0 ? 'Free' : event.price === null ? 'Check price' : '€' + event.price,
          compact && event.origin === 'demo' ? 'Sample' : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {!compact && event.summary && (
        <span className="summary" lang={event.origin === 'linz' ? 'de' : undefined}>
          {event.summary}
        </span>
      )}
      {slot.status === 'cancelled' ? (
        <span className="due">Cancelled</span>
      ) : (
        slot.due && (
          <span className="due">
            <Clock3 />
            {slot.due_label && slot.due_label + ' · '}
            {slot.kind === 'application' ? 'Apply' : 'Register'} by{' '}
            {label(dayKey(slot.due), 'short')}, {clock(slot.due)}
          </span>
        )
      )}
      {event.slots.length > 1 && <span className="dates">{event.slots.length} dates</span>}
    </div>
  )
}

function Credit({ event }: { event: Listing }) {
  return event.origin === 'linz' ||
    event.source?.startsWith('https://www.linztermine.at/event/') ? (
    <span className="credit">
      <a href={event.source!} target="_blank" rel="noopener noreferrer">
        Stadt Linz / Linz-Termine
      </a>{' '}
      ·{' '}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noopener noreferrer"
      >
        CC BY 4.0
      </a>{' '}
      · Adapted by Iventz
    </span>
  ) : event.origin === 'community' && event.source ? (
    <span className="credit">
      Source ·{' '}
      <a href={event.source} target="_blank" rel="ugc nofollow noopener noreferrer">
        {new URL(event.source).hostname.replace(/^www\./, '')}
      </a>
    </span>
  ) : null
}

function Thread({
  event,
  actions,
  expanded,
  toggle,
  detail,
}: {
  event: Listing
  actions: Actions
  expanded: boolean
  toggle: () => void
  detail: boolean
}) {
  const { account, now, gate } = actions
  const [body, write] = useState('')
  if (!account.ready) return null
  const replies = account.discussion(event.id)
  if (!replies.length && !expanded) return null
  return (
    <section className="thread" aria-label="Comments">
      {(expanded ? replies : replies.slice(0, 1)).map((c) => (
        <div key={c.id} id={'comment-' + c.id} className="reply">
          <Avatar name={c.author} src={c.avatarSrc} />
          <p>
            <b>{c.author}</b>{' '}
            {event.origin === 'demo' && c.author === event.author && (
              <span className="author">Author </span>
            )}
            {c.body} <time>{relative(c.created, now)}</time>
            {!c.mine && event.origin === 'community' && (
              <a
                className="report-comment"
                href={reportPath({ event: event.id, comment: c.id })}
                aria-label={'Report comment by ' + c.author}
              >
                Report
              </a>
            )}
          </p>
          {c.mine && (
            <button
              aria-label="Delete my comment"
              disabled={account.busy}
              onClick={() => account.erase(event.id, c.id)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      ))}
      {!detail && (
        <button className="text-button" onClick={toggle}>
          {expanded
            ? 'Hide comments'
            : replies.length > 1
              ? 'View all comments (' + replies.length + ')'
              : 'Reply'}
        </button>
      )}
      {expanded &&
        (account.logged ? (
          <form
            className="compose"
            onSubmit={async (e) => {
              e.preventDefault()
              if (body.trim() && (await account.comment(event.id, body.trim()))) write('')
            }}
          >
            <Avatar name={account.profile.alias} src={photoSrc(account.profile, 'avatar')} />
            <div className="flex flex-1 items-center min-w-0">
              <input
                maxLength={400}
                required
                aria-label="Write a comment"
                placeholder="Write a comment…"
                value={body}
                onChange={(e) => write(e.target.value)}
              />
              <button
                className="primary"
                aria-label="Post comment"
                disabled={!body.trim() || account.busy}
              >
                <ArrowUp />
              </button>
            </div>
          </form>
        ) : (
          <button className="secondary" onClick={gate}>
            Sign in to comment
          </button>
        ))}
    </section>
  )
}

export function Post({
  choice,
  actions,
  detail = false,
}: {
  choice: Choice
  actions: Actions
  detail?: boolean
}) {
  const { event, slot } = choice
  const { now } = actions
  const name = actions.account.author(event)
  const person =
    event.author_key &&
    (actions.account.profile.public_id === event.author_key
      ? actions.account.profile
      : actions.account.media?.[event.author_key])
  const [expanded, setExpanded] = useState(detail)
  const toggle = () => {
    if (detail) document.getElementById('discussion')?.scrollIntoView({ block: 'center' })
    else setExpanded(!expanded)
  }
  const content = (
    <>
      <Cover art={event.cover} type={event.type} />
      <DateInfo event={event} slot={slot} detail={detail} />
    </>
  )
  return (
    <article className="post">
      <div className="identity">
        {event.author_key ? (
          <button
            className="author-avatar"
            aria-label={'View profile of ' + name}
            onClick={() => actions.viewAuthor(event.author_key!)}
          >
            <Avatar name={name} src={person ? photoSrc(person, 'avatar') : undefined} />
          </button>
        ) : (
          <Avatar name={name} />
        )}
        <div className="min-w-0">
          <strong>
            {event.author_key ? (
              <button className="author-link" onClick={() => actions.viewAuthor(event.author_key!)}>
                {name}
              </button>
            ) : (
              name
            )}
          </strong>
          <small>
            {event.origin === 'linz' ? 'Imported' : 'Shared'} {relative(event.published, now)}
            {event.origin === 'demo' ? ' · Sample' : ''}
          </small>
        </div>
        <span className="tag">{event.type}</span>
      </div>
      {event.note && <p className="note">{event.note}</p>}
      {!!event.tags?.length && (
        <div className="event-tags" aria-label="Event tags">
          {event.tags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
      {detail ? (
        <div className="feature">{content}</div>
      ) : (
        <a
          href={eventPath(choice)}
          className="feature"
          aria-label={'Open ' + event.title}
          onClick={(e) => eventClick(e, actions, choice)}
        >
          {content}
        </a>
      )}
      <div className="post-attribution">
        <Credit event={event} />
        {event.origin === 'community' && (
          <a
            className="report-post"
            href={reportPath({ event: event.id })}
            aria-label={'Report event ' + event.title}
          >
            Report
          </a>
        )}
      </div>
      {detail && (
        <div className="details">
          {event.slots.length > 1 && (
            <div className="session-links" aria-label="Choose a session" role="group">
              {event.slots
                .filter((s) => s.id === slot.id || active(s, now))
                .map((s) => (
                  <a
                    key={s.id}
                    href={eventPath({ event, slot: s })}
                    aria-current={s.id === slot.id ? 'page' : undefined}
                    onClick={(e) => eventClick(e, actions, { event, slot: s })}
                  >
                    {when(s)}
                  </a>
                ))}
            </div>
          )}
          <p>
            {event.organizer && (
              <>
                Organizer · <strong>{event.organizer}</strong> ·{' '}
              </>
            )}
            Vienna time
          </p>
          {event.source ? (
            <EventSources
              source={event.source}
              sources={event.sources}
              deadlineSource={slot.due_source}
            />
          ) : (
            <p>Fictional event for testing. No registration is available.</p>
          )}
          <p>Going adds this event to your calendar. Register with the organizer.</p>
          <a className="link" href={eventFilePath(choice)}>
            <CalendarPlus size={15} /> Add to calendar (.ics)
          </a>
          {citySlug(event.city) && event.slots.some((s) => active(s, now)) && (
            <a className="link" href={cityPath(event.city)}>
              Events in {event.city}
            </a>
          )}
        </div>
      )}
      <Controls actions={actions} choice={choice} talk={toggle} />
      <div id={detail ? 'discussion' : undefined}>
        <Thread
          event={event}
          actions={actions}
          expanded={expanded}
          toggle={toggle}
          detail={detail}
        />
      </div>
    </article>
  )
}
export function SearchResult({ choice, actions }: { choice: Choice; actions: Actions }) {
  const { event, slot } = choice
  const day = dayKey(slot.start)
  return (
    <article className="result">
      <a
        href={eventPath(choice)}
        className="result-open"
        onClick={(e) => eventClick(e, actions, choice)}
        aria-label={'Open ' + event.title}
      >
        <span className="stamp">
          {Number(day.slice(-2))}
          <small>{label(day, 'month')}</small>
        </span>
        <Cover art={event.cover} type={event.type} />
        <DateInfo event={event} slot={slot} compact />
      </a>
      <Controls choice={choice} actions={actions} />
      <Credit event={event} />
    </article>
  )
}
