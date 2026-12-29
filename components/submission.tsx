import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Link2, LoaderCircle, Clock3 } from 'lucide-react'
import { connected } from '@/lib/database'
import type { Account } from '@/lib/account'
import {
  active,
  hasSource,
  canRecheckLuma,
  needsPublicLink,
  publicLink,
  cityFeed,
  assistedSource,
  type Supplement,
  type Announcement,
  dayKey,
  clock,
  label,
  type Submission,
  type Listing,
  type Choice,
  type ImportDraft,
} from '@/lib/model'
import type { Dictionary } from '@/lib/i18n'
import { Modal } from './dialogs'
import { useI18n } from './i18n'
import { PostInput, DetailForm } from './import-input'
import { EventSources } from './event-sources'

function needsInput(item: Submission) {
  return (
    connected &&
    item.status === 'pending' &&
    !needsPublicLink(item) &&
    (!item.url || !cityFeed(item.url)) &&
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
export function submissionStatus(item: Submission, t: Dictionary) {
  if (item.reason === 'luma_restricted') return t.add.restrictedTitle
  if (needsPublicLink(item)) return t.add.unavailableTitle
  if (!item.url && item.status === 'pending' && item.reason === 'expired') return t.add.addDetails
  return needsInput(item) ? t.add.addDetails : t.add.statuses[item.status]
}
const reason = (key: string | null | undefined, t: Dictionary) =>
  key && Object.hasOwn(t.add.reasons, key)
    ? t.add.reasons[key as keyof Dictionary['add']['reasons']]
    : undefined

function Preview({ draft }: { draft: ImportDraft }) {
  const { locale, t } = useI18n()
  const x = t.add
  const slot = draft.slots[0]
  const dates = draft.slots.map(
    (s) =>
      label(dayKey(s.start), 'long', locale) +
      ' · ' +
      clock(s.start) +
      (s.end
        ? ' – ' +
          (dayKey(s.start) !== dayKey(s.end) ? label(dayKey(s.end), 'short', locale) + ' ' : '') +
          clock(s.end)
        : ''),
  )
  return (
    <section className="import-draft">
      <div className="when">
        {dates[0]} · {t.common.viennaTime}
      </div>
      <h3>{draft.title}</h3>
      <div className="meta">
        {draft.venue}
        {draft.city && draft.venue !== draft.city && ' · ' + draft.city}{' '}
        {draft.price === 0 ? '· ' + t.common.free : draft.price !== null ? '· €' + draft.price : ''}
      </div>
      {dates.length > 1 && (
        <details className="mt-2">
          <summary>{x.allDates(dates.length)}</summary>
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
          {t.common.deadlineBy(
            slot.kind,
            label(dayKey(slot.due), 'long', locale) + ', ' + clock(slot.due),
          )}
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
      {!!draft.organizer && <p className="helper">{x.organizedBy(draft.organizer)}</p>}
      <p className="credit">
        {!draft.source
          ? x.announcement
          : draft.provenance === 'post'
            ? x.fromText
            : draft.provenance === 'details'
              ? x.fromDetails
              : x.fromWeb}{' '}
        ·{' '}
        {
          { openai: 'OpenAI', zai: 'GLM', local: x.localAnalysis, gateway: 'AI Gateway' }[
            draft.method
          ]
        }
      </p>
      {draft.source && (
        <EventSources
          source={draft.source}
          sources={draft.sources}
          deadlineSource={slot.due_source}
        />
      )}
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
  const { locale, t } = useI18n()
  const x = t.add
  const [raw, type] = useState('')
  const [note, write] = useState('')
  const [post, setPost] = useState('')
  const [editing, edit] = useState(false)
  const [current, select] = useState<Submission | undefined>(initial)
  const [stage, setStage] = useState('')
  const router = useRouter()
  const url = publicLink(raw)
  const social = connected && url && assistedSource(url)
  const duplicate = events.find((e) => url && hasSource(e, url))
  const sent = account.profile.submissions.find(
    (s) =>
      url &&
      hasSource(
        { source: s.url, sources: s.status === 'ready' ? s.draft?.sources : undefined },
        url,
      ),
  )
  function restart() {
    select(undefined)
    edit(false)
    setPost('')
    type('')
    write('')
    account.setError('')
  }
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
    url: string | null,
    note: string,
    id?: string,
    extra?: Supplement | Announcement,
    manual = false,
  ) {
    setStage(id ? x.sharing : extra ? x.preparing : x.checking)
    try {
      const row = await account.submit(url, note, id, extra)
      if (row) {
        show(
          extra && 'announcement' in extra && row.fields
            ? { ...row, announcementText: extra.summary }
            : row,
        )
        if (manual && needsInput(row)) edit(true)
      } else if (extra && 'details' in extra && current)
        select({
          ...current,
          fields: extra.details,
          announcementText: 'announcement' in extra ? extra.summary : undefined,
        })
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
      title={current ? (editing ? x.checkDetails : submissionStatus(current, t)) : x.title}
      close={dismiss}
    >
      {stage ? (
        <div role="status" className="import-status">
          <LoaderCircle className="animate-spin" />
          {stage}
        </div>
      ) : current && editing ? (
        <>
          {current.reason && !['needs_input', 'luma_restricted'].includes(current.reason) && (
            <p role="status">{reason(current.reason, t)}</p>
          )}
          <DetailForm
            item={current}
            cancel={() => edit(false)}
            save={(details, summary) =>
              summary === undefined
                ? processLink(current.url, current.note, undefined, { details })
                : processLink(null, '', undefined, { announcement: current.id, details, summary })
            }
          />
        </>
      ) : current ? (
        <>
          {current.event_id && ['published', 'linked'].includes(current.status) ? (
            <>
              <div className="import-status">
                <CheckCircle2 />
                {current.status === 'published' ? x.inFeed : x.hasDiscussion}
              </div>
              <button className="primary" onClick={() => visit(current.event_id!)}>
                {x.viewEvent} <ArrowRight />
              </button>
            </>
          ) : (
            <>
              {current.draft && <Preview draft={current.draft} />}
              {current.status === 'ready' ? (
                <>
                  {current.draft?.provenance && (
                    <button className="link" onClick={() => edit(true)}>
                      {x.editDetails}
                    </button>
                  )}
                  <p className="helper">
                    {current.url ? x.checkBefore : x.checkAnnouncement}
                    <strong>{account.profile.alias}</strong>
                    {current.url ? x.checkAfter : '.'}
                  </p>
                  {current.note && <blockquote className="break-words">{current.note}</blockquote>}
                  <p className="legal-copy helper">
                    {x.permission}
                    <a href="/guidelines" target="_blank" rel="noopener">
                      {t.common.communityGuidelines}
                    </a>
                  </p>
                  <button
                    className="primary"
                    disabled={account.busy}
                    onClick={() => processLink(current.url, current.note, current.id)}
                  >
                    {x.shareEvent} <ArrowRight />
                  </button>
                </>
              ) : (
                <>
                  <p role="status">
                    {!connected
                      ? x.demoSaved
                      : current.status === 'processing'
                        ? x.running
                        : current.status === 'declined'
                          ? x.declined
                          : needsPublicLink(current) && current.reason === 'needs_input'
                            ? x.lumaUnavailable
                            : (reason(current.reason, t) ?? x.savedForReview)}
                  </p>
                  {needsPublicLink(current) && (
                    <>
                      <button className="primary" onClick={restart}>
                        {x.usePublicLink}
                        <ArrowRight />
                      </button>
                      <button className="secondary" onClick={() => edit(true)}>
                        {x.writeAnnouncement}
                      </button>
                    </>
                  )}
                  {connected && canRecheckLuma(current) && (
                    <button className="link" onClick={() => processLink(current.url, current.note)}>
                      {x.recheckLuma}
                    </button>
                  )}
                  {!current.url && (needsInput(current) || current.reason === 'expired') && (
                    <button className="secondary" onClick={() => edit(true)}>
                      {x.editDetails}
                    </button>
                  )}
                  {!!current.choices?.length && (
                    <>
                      <p className="helper">{x.severalEvents}</p>
                      {current.choices.map((c) => (
                        <button
                          key={c.url}
                          className="secondary"
                          disabled={account.busy}
                          onClick={() => processLink(c.url, current.note)}
                        >
                          {c.title} · {label(c.day, 'long', locale)}
                          <ArrowRight />
                        </button>
                      ))}
                    </>
                  )}
                  {connected &&
                    current.url &&
                    current.reason === 'multiple_events' &&
                    !current.choices &&
                    !assistedSource(current.url) && (
                      <button
                        className="secondary"
                        disabled={account.busy}
                        onClick={() => processLink(current.url, current.note)}
                      >
                        {x.lookForEvents}
                      </button>
                    )}
                  {current.url && needsInput(current) && (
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
                        {x.openOriginal(new URL(current.url).hostname)}
                      </a>
                      <PostInput value={post} setValue={setPost} />
                      <button className="primary" disabled={!post.trim()}>
                        {x.preview} <ArrowRight />
                      </button>
                      <button type="button" className="link" onClick={() => edit(true)}>
                        {x.manual}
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
                    current.url &&
                    (current.status === 'processing' ||
                      ['source_unavailable', 'expired', 'model_failed'].includes(
                        current.reason ?? '',
                      )) && (
                      <button
                        className="secondary"
                        onClick={() => processLink(current.url, current.note)}
                      >
                        {x.refresh}
                      </button>
                    )}
                </>
              )}
              {!needsPublicLink(current) && (
                <button className="link" onClick={restart}>
                  {x.backToSubmissions}
                </button>
              )}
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
                account.setError(x.differentSources)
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
            <p>{connected ? x.intro : x.introDemo}</p>
            <label>
              {x.link}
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
            {raw && !url && <p className="warning">{x.invalidLink}</p>}
            {url && cityFeed(url) ? (
              <p role="alert">{x.cityPaused}</p>
            ) : duplicate ? (
              <>
                <p>
                  {x.alreadyShared} · <strong>{duplicate.title}</strong>
                </p>
                <button className="primary" type="button" onClick={() => visit(duplicate.id)}>
                  {x.viewDiscussion} <ArrowRight />
                </button>
              </>
            ) : sent ? (
              <button type="button" className="secondary" onClick={() => show(sent)}>
                {submissionStatus(sent, t)} · {x.viewSubmission} <ArrowRight />
              </button>
            ) : (
              <>
                {connected && url && !social && (
                  <details key={url}>
                    <summary className="link cursor-pointer">{x.otherSources}</summary>
                    <div className="stack mt-3">
                      <p className="helper">{x.otherSourcesHint}</p>
                      {[2, 3].map((n) => (
                        <label key={n}>
                          {x.linkN(n)}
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
                      {x.socialHint(social === 'Social media' ? x.socialMedia : social)}
                    </p>
                    <PostInput key={url} value={post} setValue={setPost} />
                  </>
                )}
                <label>
                  {x.why}
                  <textarea
                    maxLength={280}
                    rows={3}
                    value={note}
                    onChange={(e) => write(e.target.value)}
                    placeholder={x.whyPlaceholder}
                  />
                </label>
                <p className="helper">{x.noteHint}</p>
                <button
                  className="primary"
                  disabled={!url || account.busy || (!!social && !post.trim())}
                >
                  {connected ? (social ? x.preview : x.checkLink) : x.saveDemo}
                  <ArrowRight />
                </button>
                {social && url && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => processLink(url, note.trim(), undefined, undefined, true)}
                  >
                    {x.manual}
                  </button>
                )}
              </>
            )}
          </form>
          {!!account.profile.submissions.length && (
            <section className="stack">
              <h3>{x.mySubmissions}</h3>
              {account.profile.submissions.map((s) => (
                <button className="submission" key={s.id} onClick={() => show(s)}>
                  <span>{s.draft?.title || s.url || x.announcement}</span>
                  <b className="shrink-0">{submissionStatus(s, t)}</b>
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
