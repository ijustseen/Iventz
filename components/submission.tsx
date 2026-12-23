import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Link2, LoaderCircle, Clock3 } from 'lucide-react'
import { connected } from '@/lib/database'
import type { Account } from '@/lib/account'
import {
  active,
  publicLink,
  cityFeed,
  assistedSource,
  type Supplement,
  dayKey,
  clock,
  label,
  type Submission,
  type Listing,
  type Choice,
  type ImportDraft,
} from '@/lib/model'
import { Modal } from './dialogs'
import { PostInput, DetailForm } from './import-input'
import { EventSources } from './event-sources'

const statuses = {
  ready: 'Ready to share',
  processing: 'Checking link',
  pending: 'In review',
  linked: 'Already shared',
  published: 'Published',
  declined: 'Declined',
}
const reasons: Record<string, string> = {
  unverified_source: 'You can now add the announcement text or a screenshot.',
  needs_input:
    'We couldn’t read the event details from this link. Paste the announcement or add a screenshot.',
  incomplete: 'Some details are missing. Check the time, venue and city.',
  date_issue:
    'Check the date and time. The event must start in the future and end after it starts.',
  deadline_issue: 'Check the deadline. It must be earlier than the event and include a time.',
  outside_window:
    'We couldn’t find this event in the next 28 days of Linz-Termine. It’s saved for review.',
  multiple_events: 'We found several events. Provide the announcement for just one event.',
  possible_match:
    'We found a possible match. A reviewer will check the date and venue before publishing.',
  alternate_source:
    'The city lists this link as an additional source. A reviewer will confirm the match.',
  check_facts: 'The schedule or event details need a closer look. We saved the link for review.',
  model_failed: 'The description needs review. We kept the details we could verify.',
  source_unavailable: 'The check was interrupted. Your link is saved. Try again in a minute.',
  expired: 'This preview is out of date. Check the link again to refresh it.',
}
function needsInput(item: Submission) {
  return (
    connected &&
    item.status === 'pending' &&
    !/(^|\.)linztermine\.at$/.test(new URL(item.url).hostname) &&
    [
      'unverified_source',
      'needs_input',
      'incomplete',
      'date_issue',
      'deadline_issue',
      'multiple_events',
    ].includes(item.reason ?? '')
  )
}
export function submissionStatus(item: Submission) {
  return needsInput(item) ? 'Add details' : statuses[item.status]
}

function Preview({ draft }: { draft: ImportDraft }) {
  const slot = draft.slots[0]
  const dates = draft.slots.map(
    (s) =>
      label(dayKey(s.start)) +
      ' · ' +
      clock(s.start) +
      (s.end
        ? ' – ' +
          (dayKey(s.start) !== dayKey(s.end) ? label(dayKey(s.end), 'short') + ' ' : '') +
          clock(s.end)
        : ''),
  )
  return (
    <section className="import-draft">
      <div className="when">{dates[0]} · Vienna time</div>
      <h3>{draft.title}</h3>
      <div className="meta">
        {draft.venue} · {draft.city ?? 'Linz'}{' '}
        {draft.price === 0 ? '· Free' : draft.price !== null ? '· €' + draft.price : ''}
      </div>
      {dates.length > 1 && (
        <details className="mt-2">
          <summary>All {dates.length} dates · Vienna time</summary>
          {dates.map((d) => (
            <div key={d} className="helper">
              {d}
            </div>
          ))}
        </details>
      )}
      {slot.due && (
        <p className="due">
          <Clock3 />
          {slot.due_label && slot.due_label + ' · '}
          {slot.kind === 'application' ? 'Apply' : 'Register'} by {label(dayKey(slot.due))},{' '}
          {clock(slot.due)}
        </p>
      )}
      <p>{draft.summary}</p>
      <div className="event-tags">
        {draft.tags.map((t) => (
          <span key={t} className="tag">
            {t}
          </span>
        ))}
      </div>
      {!!draft.organizer && <p className="helper">Organized by {draft.organizer}</p>}
      <p className="credit">
        {draft.provenance === 'post'
          ? 'From your text'
          : draft.provenance === 'details'
            ? 'Details you provided'
            : 'Read from website'}{' '}
        ·{' '}
        {
          { openai: 'OpenAI', zai: 'GLM', local: 'Local analysis', gateway: 'AI Gateway' }[
            draft.method
          ]
        }
      </p>
      <EventSources
        source={draft.source}
        sources={draft.sources}
        deadlineSource={slot.due_source}
      />
    </section>
  )
}
export function AddDialog({
  account,
  close,
  events,
  open,
  initial,
}: {
  account: Account
  close: () => void
  events: Listing[]
  open: (choice: Choice) => void
  initial?: Submission
}) {
  const [raw, type] = useState('')
  const [note, write] = useState('')
  const [post, setPost] = useState('')
  const [editing, edit] = useState(false)
  const [current, select] = useState<Submission | undefined>(initial)
  const [stage, setStage] = useState('')
  const router = useRouter()
  const url = publicLink(raw)
  const social = connected && url && assistedSource(url)
  const duplicate = events.find((e) => url && (e.source === url || e.sources?.includes(url)))
  const sent = account.profile.submissions.find(
    (s) => url && (s.url === url || (s.status === 'ready' && s.draft?.sources?.includes(url))),
  )
  function visit(id: string) {
    const event = events.find((e) => e.id === id)
    close()
    if (!event) {
      router.push('/?event=' + encodeURIComponent(id))
      router.refresh()
      return
    }
    open({ event, slot: event.slots.find((s) => active(s, Date.now())) ?? event.slots[0] })
  }
  function show(row: Submission) {
    account.setError('')
    setPost('')
    select(row)
    edit(!!row.fields && needsInput(row))
  }
  async function processLink(
    url: string,
    note: string,
    id?: string,
    extra?: Supplement,
    manual = false,
  ) {
    setStage(
      id
        ? 'Sharing event…'
        : extra
          ? 'Preparing your preview…'
          : 'Checking the source and looking for matches…',
    )
    try {
      const row = await account.submit(url, note, id, extra)
      if (row) {
        show(row)
        if (manual && needsInput(row)) edit(true)
      } else if (extra && 'details' in extra && current)
        select({ ...current, fields: extra.details })
    } finally {
      setStage('')
    }
  }
  function dismiss() {
    if (current?.status === 'published' && !events.some((e) => e.id === current.event_id))
      router.refresh()
    close()
  }
  return (
    <Modal
      title={
        current
          ? editing
            ? 'Check event details'
            : submissionStatus(current)
          : 'Add an event by link'
      }
      close={dismiss}
    >
      {stage ? (
        <div role="status" className="import-status">
          <LoaderCircle className="animate-spin" />
          {stage}
        </div>
      ) : current && editing ? (
        <>
          {current.reason && current.reason !== 'needs_input' && (
            <p role="status">{reasons[current.reason]}</p>
          )}
          <DetailForm
            item={current}
            cancel={() => edit(false)}
            save={(details) => processLink(current.url, current.note, undefined, { details })}
          />
        </>
      ) : current ? (
        <>
          {current.event_id && ['published', 'linked'].includes(current.status) ? (
            <>
              <div className="import-status">
                <CheckCircle2 />
                {current.status === 'published'
                  ? 'Your event is in the feed.'
                  : 'This event already has a discussion.'}
              </div>
              <button className="primary" onClick={() => visit(current.event_id!)}>
                View event <ArrowRight />
              </button>
            </>
          ) : (
            <>
              {current.draft && <Preview draft={current.draft} />}
              {current.status === 'ready' ? (
                <>
                  {current.draft?.provenance && (
                    <button className="link" onClick={() => edit(true)}>
                      Edit details
                    </button>
                  )}
                  <p className="helper">
                    Check the date and venue against the original before sharing. Sharing as{' '}
                    <strong>{account.profile.alias}</strong>. Your name and note will be public.
                  </p>
                  {current.note && <blockquote className="break-words">{current.note}</blockquote>}
                  <p className="legal-copy helper">
                    Check the source and share only what you have permission to publish.{' '}
                    <a href="/guidelines" target="_blank" rel="noopener">
                      Community Guidelines
                    </a>
                  </p>
                  <button
                    className="primary"
                    disabled={account.busy}
                    onClick={() => processLink(current.url, current.note, current.id)}
                  >
                    Share event <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <p role="status">
                    {!connected
                      ? 'Saved in this browser only. The demo does not publish events.'
                      : current.status === 'processing'
                        ? 'The check is running. Refresh to see the result.'
                        : current.status === 'declined'
                          ? 'This submission was not published.'
                          : (reasons[current.reason ?? ''] ??
                            'Saved for review. Check My submissions for updates.')}
                  </p>
                  {!!current.choices?.length && (
                    <>
                      <p className="helper">
                        This page lists several events. Choose one to check it.
                      </p>
                      {current.choices.map((c) => (
                        <button
                          key={c.url}
                          className="secondary"
                          disabled={account.busy}
                          onClick={() => processLink(c.url, current.note)}
                        >
                          {c.title} · {label(c.day)}
                          <ArrowRight />
                        </button>
                      ))}
                    </>
                  )}
                  {connected &&
                    current.reason === 'multiple_events' &&
                    !current.choices?.length &&
                    !assistedSource(current.url) && (
                      <button
                        className="secondary"
                        disabled={account.busy}
                        onClick={() => processLink(current.url, current.note)}
                      >
                        Show events from this page
                      </button>
                    )}
                  {needsInput(current) && (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (post.trim())
                          void processLink(current.url, current.note, undefined, {
                            post,
                            allowAI: new FormData(e.currentTarget).has('allowAI'),
                          })
                      }}
                    >
                      <a
                        className="link break-all"
                        href={current.url}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        Open original on {new URL(current.url).hostname}
                      </a>
                      <PostInput value={post} setValue={setPost} />
                      <button className="primary" disabled={!post.trim()}>
                        Preview event <ArrowRight />
                      </button>
                      <button type="button" className="link" onClick={() => edit(true)}>
                        Enter details manually
                      </button>
                    </form>
                  )}
                  {current.candidates?.map((c) => (
                    <button key={c.id} className="secondary" onClick={() => visit(c.id)}>
                      {c.title} · {c.reason}
                      <ArrowRight />
                    </button>
                  ))}
                  {connected &&
                    (current.status === 'processing' ||
                      ['source_unavailable', 'expired', 'model_failed'].includes(
                        current.reason ?? '',
                      )) && (
                      <button
                        className="secondary"
                        onClick={() => processLink(current.url, current.note)}
                      >
                        Refresh status
                      </button>
                    )}
                </>
              )}
              <button
                className="link"
                onClick={() => {
                  select(undefined)
                  setPost('')
                  type('')
                  write('')
                  account.setError('')
                }}
              >
                Back to submissions
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              const links = form
                .getAll('related')
                .map((v) => String(v).trim())
                .filter(Boolean)
                .map(publicLink)
              if (
                links.some((link) => !link || assistedSource(link)) ||
                new Set([url, ...links]).size !== links.length + 1
              ) {
                account.setError('Use different public event pages for each source.')
                return
              }
              if (url && !cityFeed(url) && !duplicate && !sent)
                void processLink(
                  url,
                  note.trim(),
                  undefined,
                  social && post.trim()
                    ? { post, allowAI: form.has('allowAI') }
                    : links.length
                      ? { links: links as string[] }
                      : undefined,
                )
            }}
          >
            <p>
              {connected
                ? 'Paste a public event page or social post. We’ll check for duplicates. Public web pages may be summarized by Z.ai or OpenAI.'
                : 'Paste a public announcement to check for existing events. This preview saves submissions in your browser only.'}
            </p>
            <label>
              Event link
              <div className="url">
                <Link2 />
                <input
                  type="url"
                  value={raw}
                  placeholder="https://…"
                  onChange={(e) => {
                    type(e.target.value)
                    setPost('')
                  }}
                  maxLength={2048}
                  required
                />
              </div>
            </label>
            {raw && !url && (
              <p className="warning">
                Use a public HTTPS link without private invitations or sign-in details.
              </p>
            )}
            {url && cityFeed(url) ? (
              <p role="alert">City calendar imports are paused. Try a link from the organizer.</p>
            ) : duplicate ? (
              <>
                <p>
                  Already shared · <strong>{duplicate.title}</strong>
                </p>
                <button className="primary" type="button" onClick={() => visit(duplicate.id)}>
                  View discussion <ArrowRight />
                </button>
              </>
            ) : sent ? (
              <button type="button" className="secondary" onClick={() => show(sent)}>
                {submissionStatus(sent)} · View submission <ArrowRight />
              </button>
            ) : (
              <>
                {connected && url && !social && (
                  <details key={url}>
                    <summary className="link cursor-pointer">Add other sources (optional)</summary>
                    <div className="stack mt-3">
                      <p className="helper">
                        Add up to two public pages about the same event. We’ll compare dates, city
                        and title.
                      </p>
                      {[2, 3].map((n) => (
                        <label key={n}>
                          Event link {n}
                          <input
                            type="url"
                            name="related"
                            maxLength={2048}
                            placeholder="https://…"
                          />
                        </label>
                      ))}
                    </div>
                  </details>
                )}
                {social && (
                  <>
                    <p className="helper">
                      We’ll keep the {social} link as the source. Add the public announcement here
                      so we can read it.
                    </p>
                    <PostInput key={url} value={post} setValue={setPost} />
                  </>
                )}
                <label>
                  Why share this event? (optional)
                  <textarea
                    maxLength={280}
                    rows={3}
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    placeholder="Anyone want to join me?"
                  />
                </label>
                <p className="helper">Your note will be public if the event is published.</p>
                <button
                  className="primary"
                  disabled={!url || account.busy || (!!social && !post.trim())}
                >
                  {connected ? (social ? 'Preview event' : 'Check link') : 'Save demo submission'}
                  <ArrowRight />
                </button>
                {social && url && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => processLink(url, note.trim(), undefined, undefined, true)}
                  >
                    Enter details manually
                  </button>
                )}
              </>
            )}
          </form>
          {!!account.profile.submissions.length && (
            <section className="stack">
              <h3>My submissions</h3>
              {account.profile.submissions.map((s) => (
                <button className="submission" key={s.id} onClick={() => show(s)}>
                  <span>{s.draft?.title || s.url}</span>
                  <b className="shrink-0">{submissionStatus(s)}</b>
                  {s.status === 'pending' ? <Clock3 /> : <ArrowRight />}
                </button>
              ))}
            </section>
          )}
        </>
      )}
      {account.error && <p role="alert">{account.error}</p>}
    </Modal>
  )
}
