import { useState } from 'react'
import {
  ArrowUp,
  Bookmark,
  CalendarPlus,
  Check,
  Clock3,
  Heart,
  MessageCircle,
  PencilLine,
  Plus,
  Sparkles,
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
import { useI18n } from './i18n'
import { ReactionsSkeleton } from './skeletons'
import { EventSources } from './event-sources'
import { SharePost } from './share-post'
import { ReportContent } from './report'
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
  edit?: (choice: Choice) => void
  remove?: (event: Listing) => void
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
  const { t } = useI18n()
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
      aria-label={title}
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
        t.post.like(event.title),
        <>
          <Heart />
          {talk && account.likes(event.id, slot.id)}
        </>,
      )}
      {talk && (
        <button onClick={talk} aria-label={t.post.commentsOn(event.title)}>
          <MessageCircle />
          {account.discussion(event.id).length}
        </button>
      )}
      <SharePost choice={choice} />
      {control('save', t.post.save(event.title), <Bookmark />)}
      {control(
        'going',
        t.post.goingTo(event.title),
        <>
          {flags.going ? <Check /> : <Plus />}
          {t.post.going}
        </>,
      )}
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
  const { locale, t } = useI18n()
  const Title = detail ? 'h1' : 'h2'
  return (
    <div className="event-copy">
      <time className="when" dateTime={slot.start}>
        {compact ? (
          <>
            <span className="wday">{label(dayKey(slot.start), 'weekday', locale)}</span>
            <span className="full-date">{label(dayKey(slot.start), 'long', locale)}</span> ·{' '}
            {clock(slot.start)} · {event.type}
          </>
        ) : (
          when(slot, detail, locale)
        )}
      </time>
      <Title className="event-title">{event.title}</Title>
      <span className="meta">
        {[
          event.venue.trim().toLowerCase() === event.city.trim().toLowerCase() ? '' : event.venue,
          event.city,
          event.price === 0
            ? t.common.free
            : event.price === null
              ? t.common.checkPrice
              : '€' + event.price,
          compact && event.origin === 'demo' ? t.common.sample : '',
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
        <span className="due">{t.common.cancelled}</span>
      ) : (
        slot.due && (
          <span className="due">
            <Clock3 />
            {slot.due_label && slot.due_label + ' · '}
            {t.common.deadlineBy(
              slot.kind,
              label(dayKey(slot.due), 'short', locale) + ', ' + clock(slot.due),
            )}
          </span>
        )
      )}
      {event.slots.length > 1 && <span className="dates">{t.post.dates(event.slots.length)}</span>}
    </div>
  )
}

function Credit({ event }: { event: Listing }) {
  const { t } = useI18n()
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
      · {t.post.adapted}
    </span>
  ) : event.origin === 'community' && event.source ? (
    <span className="credit">
      {t.post.source} ·{' '}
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
  const { locale, t } = useI18n()
  const { account, now, gate } = actions
  const [body, write] = useState('')
  if (!account.ready) return null
  const replies = account.discussion(event.id)
  if (!replies.length && !expanded) return null
  return (
    <section className="thread" aria-label={t.post.comments}>
      {(expanded ? replies : replies.slice(0, 1)).map((c) => (
        <div key={c.id} id={'comment-' + c.id} className="reply">
          <Avatar name={c.author} src={c.avatarSrc} />
          <p>
            <b>{c.author}</b>{' '}
            {event.origin === 'demo' && c.author === event.author && (
              <span className="author">{t.post.author} </span>
            )}
            {c.body} <time>{relative(c.created, now, locale)}</time>
            {!c.mine && event.origin === 'community' && (
              <ReportContent
                account={account}
                className="report-comment"
                target={{ event: event.id, comment: c.id }}
                label={t.post.reportComment(c.author)}
              />
            )}
          </p>
          {c.mine && (
            <button
              aria-label={t.post.deleteComment}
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
            ? t.post.hideComments
            : replies.length > 1
              ? t.post.viewAll(replies.length)
              : t.post.reply}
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
                aria-label={t.post.writeComment}
                placeholder={t.post.writePlaceholder}
                value={body}
                onChange={(e) => write(e.target.value)}
              />
              <button
                className="primary"
                aria-label={t.post.postComment}
                disabled={!body.trim() || account.busy}
              >
                <ArrowUp />
              </button>
            </div>
          </form>
        ) : (
          <button className="secondary" onClick={gate}>
            {t.post.signInToComment}
          </button>
        ))}
    </section>
  )
}

export function Post({
  choice,
  actions,
  detail = false,
  reason,
}: {
  choice: Choice
  actions: Actions
  detail?: boolean
  reason?: string
}) {
  const { locale, t } = useI18n()
  const { event, slot } = choice
  const { now } = actions
  const name = actions.account.author(event)
  const own = actions.account.mine?.(event)
  const person = own
    ? actions.account.profile
    : event.author_key &&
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
      <Cover event={event} />
      <DateInfo event={event} slot={slot} detail={detail} />
    </>
  )
  return (
    <article className="post">
      {reason && !detail && (
        <p className="feed-reason">
          <Sparkles aria-hidden="true" />
          {reason}
        </p>
      )}
      <div className="identity">
        {event.author_key ? (
          <button
            className="author-avatar"
            aria-label={t.post.viewProfile(name)}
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
            {t.post[event.origin === 'linz' ? 'imported' : 'shared'](
              relative(event.published, now, locale),
            )}
            {event.origin === 'demo' ? ' · ' + t.common.sample : ''}
            {!!event.revision && ' · ' + t.changes.edited}
          </small>
        </div>
        <span className="tag">{event.type}</span>
      </div>
      {event.note && <p className="note">{event.note}</p>}
      {!!event.tags?.length && (
        <div className="event-tags" aria-label={t.post.tags}>
          {event.tags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
      {detail && event.source ? (
        <a
          className="feature"
          href={event.source}
          target="_blank"
          rel="ugc nofollow noopener noreferrer"
          aria-label={t.post.openSource(event.title)}
        >
          {content}
        </a>
      ) : detail ? (
        <div className="feature">{content}</div>
      ) : (
        <a
          href={eventPath(choice)}
          className="feature"
          aria-label={t.post.open(event.title)}
          onClick={(e) => eventClick(e, actions, choice)}
        >
          {content}
        </a>
      )}
      <div className="post-attribution">
        <Credit event={event} />
        {actions.edit && event.origin !== 'linz' && actions.account.ready && (
          <div className="post-tools">
            <button type="button" className="change-post" onClick={() => actions.edit?.(choice)}>
              <PencilLine size={14} />
              {own ? t.changes.edit : t.changes.suggest}
            </button>
            {own && actions.remove && (
              <button
                type="button"
                className="change-post delete-post"
                disabled={actions.account.busy}
                onClick={() => actions.remove?.(event)}
              >
                <Trash2 size={14} />
                {t.changes.deletePost}
              </button>
            )}
          </div>
        )}
        {event.origin === 'community' && !own && (
          <ReportContent
            account={actions.account}
            className="report-post"
            target={{ event: event.id }}
            label={t.post.reportEvent(event.title)}
          />
        )}
      </div>
      {detail && (
        <div className="details">
          {event.slots.length > 1 && (
            <div className="session-links" aria-label={t.post.chooseSession} role="group">
              {event.slots
                .filter((s) => s.id === slot.id || active(s, now))
                .map((s) => (
                  <a
                    key={s.id}
                    href={eventPath({ event, slot: s })}
                    aria-current={s.id === slot.id ? 'page' : undefined}
                    onClick={(e) => eventClick(e, actions, { event, slot: s })}
                  >
                    {when(s, false, locale)}
                  </a>
                ))}
            </div>
          )}
          <p>
            {event.organizer && (
              <>
                {t.post.organizer} · <strong>{event.organizer}</strong> ·{' '}
              </>
            )}
            {t.common.viennaTime}
          </p>
          {event.source ? (
            <EventSources
              source={event.source}
              sources={event.sources}
              deadlineSource={slot.due_source}
            />
          ) : (
            <p>{event.origin === 'demo' ? t.post.fictional : t.add.announcement}</p>
          )}
          <p>{t.post.goingHint}</p>
          <a className="link" href={eventFilePath(choice)}>
            <CalendarPlus size={15} /> {t.post.addToCalendar}
          </a>
          {citySlug(event.city) && event.slots.some((s) => active(s, now)) && (
            <a className="link" href={cityPath(event.city)}>
              {t.common.eventsIn(event.city)}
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
  const { locale, t } = useI18n()
  const { event, slot } = choice
  const day = dayKey(slot.start)
  return (
    <article className="result">
      <a
        href={eventPath(choice)}
        className="result-open"
        onClick={(e) => eventClick(e, actions, choice)}
        aria-label={t.post.open(event.title)}
      >
        <span className="stamp">
          {Number(day.slice(-2))}
          <small>{label(day, 'month', locale)}</small>
        </span>
        <Cover event={event} />
        <DateInfo event={event} slot={slot} compact />
      </a>
      <Controls choice={choice} actions={actions} />
      <Credit event={event} />
    </article>
  )
}
