import { useRef, useState } from 'react'
import { ArrowRight, CalendarClock, FilePenLine, Trash2 } from 'lucide-react'
import {
  editError,
  facts,
  fields,
  formPatch,
  wallTime,
  type Field,
  type Patch,
} from '@/lib/changes'
import { clock, dayKey, label, type Choice, type Listing } from '@/lib/model'
import type { Account } from '@/lib/account'
import { useI18n } from './i18n'
import { Modal } from './dialogs'

export function ChangeList({ original, patch }: { original: Patch; patch: Patch }) {
  const { t, locale } = useI18n()
  const x = t.changes
  function format(key: Field, value: Patch[Field]) {
    if (value === null || value === undefined || value === '') return '—'
    if (key === 'price') return value === 0 ? t.common.free : '€' + value
    const s = String(value)
    if (key === 'start' || key === 'end' || key === 'due')
      return (
        label(dayKey(s), 'long', locale) +
        ' ' +
        dayKey(s).slice(0, 4) +
        ' · ' +
        clock(s) +
        ' ' +
        t.common.viennaTime
      )
    if (key === 'status') return s === 'cancelled' ? t.common.cancelled : x.scheduled
    if (key === 'kind')
      return s === 'application' ? t.importInput.application : t.importInput.registration
    return s
  }
  return (
    <dl className="change-list">
      {fields
        .filter((k) => Object.hasOwn(patch, k))
        .map((k) => (
          <div key={k}>
            <dt>{x.field[k]}</dt>
            <dd>
              <del>{format(k, original[k])}</del>
              <ins>{format(k, patch[k])}</ins>
            </dd>
          </div>
        ))}
    </dl>
  )
}

export function DeletePostDialog({
  event,
  account,
  close,
  deleted,
}: {
  event: Listing
  account: Account
  close: () => void
  deleted: () => void
}) {
  const { t } = useI18n()
  const x = t.changes
  if (!account.mine(event)) return null
  return (
    <Modal
      title={x.deleteTitle}
      close={() => {
        if (!account.busy) close()
      }}
    >
      <strong className="break-words">{event.title}</strong>
      <p>{x.deleteHint}</p>
      {account.error && <p role="alert">{account.error}</p>}
      <div className="change-actions">
        <button type="button" className="secondary" disabled={account.busy} onClick={close}>
          {t.common.cancel}
        </button>
        <button
          type="button"
          className="primary confirm-delete"
          disabled={account.busy}
          onClick={async () => {
            if (await account.deletePost(event)) deleted()
          }}
        >
          <Trash2 size={16} />
          {account.busy ? x.deleting : x.deletePost}
        </button>
      </div>
    </Modal>
  )
}

export function ChangeDialog({
  account,
  choice,
  close,
  saved,
}: {
  account: Account
  choice: Choice
  close: () => void
  saved: (own: boolean) => void
}) {
  const { t } = useI18n()
  const x = t.changes
  const { event, slot } = choice
  const own = account.mine(event)
  const [preview, setPreview] = useState<{ patch: Patch; explanation: string }>()
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const busy = working || account.busy
  const top = () => requestAnimationFrame(() => anchor.current?.closest('dialog')?.scrollTo(0, 0))
  async function check(data: FormData) {
    setWorking(true)
    account.setError('')
    setError('')
    try {
      const patch = await formPatch(data, choice, own)
      setPreview({ patch, explanation: String(data.get('explanation') ?? '').trim() })
      top()
    } catch (e) {
      setError(x.errors[editError((e as Error).message)])
    } finally {
      setWorking(false)
    }
  }
  async function submit() {
    if (!preview || busy) return
    if (
      await account.changePost(event, {
        action: own ? 'edit' : 'suggest',
        slot: slot.id,
        revision: event.revision ?? 0,
        ...preview,
      })
    )
      saved(own)
  }
  return (
    <Modal
      title={preview ? x.review : own ? x.edit : x.suggest}
      close={() => {
        if (!busy) close()
      }}
    >
      <div ref={anchor} className="change-context">
        <strong>{event.title}</strong>
        <small>
          {wallTime(slot.start).replace('T', ' · ')} · {t.common.viennaTime}
        </small>
      </div>
      <form
        className="stack change-form"
        style={preview ? { display: 'none' } : undefined}
        onSubmit={(e) => {
          e.preventDefault()
          void check(new FormData(e.currentTarget))
        }}
      >
        <p className="helper">{own ? x.ownerHint : x.memberHint}</p>
        {own && (
          <label>
            {x.field.note}
            <textarea name="note" maxLength={280} rows={3} defaultValue={event.note} />
          </label>
        )}
        <h3>
          <FilePenLine size={17} />
          {x.facts}
        </h3>
        <label>
          {t.importInput.title}
          <input required minLength={3} name="title" maxLength={200} defaultValue={event.title} />
        </label>
        <label>
          {x.field.summary}
          <textarea name="summary" rows={4} maxLength={1200} defaultValue={event.summary} />
        </label>
        <div className="edit-grid">
          <label>
            {t.importInput.venue}
            <input required name="venue" maxLength={180} defaultValue={event.venue} />
          </label>
          <label>
            {t.importInput.city}
            <input required name="city" maxLength={90} defaultValue={event.city} />
          </label>
          <label>
            {t.importInput.organizer}
            <input name="organizer" maxLength={140} defaultValue={event.organizer} />
          </label>
          <label>
            {t.importInput.price}
            <input
              name="price"
              type="number"
              min="0"
              max="99999"
              step="0.01"
              defaultValue={event.price ?? ''}
              placeholder={t.importInput.pricePlaceholder}
            />
          </label>
        </div>
        <h3>
          <CalendarClock size={17} />
          {x.date} · {t.common.viennaTime}
        </h3>
        <div className="edit-grid">
          <label>
            {t.importInput.starts}
            <input
              required
              name="start"
              type="datetime-local"
              defaultValue={wallTime(slot.start)}
            />
          </label>
          <label>
            {t.importInput.ends}
            <input name="end" type="datetime-local" defaultValue={wallTime(slot.end)} />
          </label>
          <label>
            {x.field.due}
            <input name="due" type="datetime-local" defaultValue={wallTime(slot.due)} />
          </label>
          <label>
            {t.importInput.deadlineType}
            <select name="kind" defaultValue={slot.kind ?? 'registration'}>
              <option value="registration">{t.importInput.registration}</option>
              <option value="application">{t.importInput.application}</option>
            </select>
          </label>
        </div>
        <label>
          {x.field.status}
          <select name="status" defaultValue={slot.status}>
            <option value="scheduled">{x.scheduled}</option>
            <option value="cancelled">{t.common.cancelled}</option>
          </select>
        </label>
        {!own && (
          <label>
            {x.reason}
            <textarea
              required
              minLength={3}
              rows={3}
              name="explanation"
              maxLength={500}
              placeholder={x.reasonHint}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {x.review}
          <ArrowRight size={16} />
        </button>
      </form>
      {preview && (
        <>
          <ChangeList original={facts(choice)} patch={preview.patch} />
          {preview.explanation && <p className="helper break-words">{preview.explanation}</p>}
          {own && <p className="helper">{x.confirm}</p>}
          {account.error && <p role="alert">{account.error}</p>}
          <div className="change-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPreview(undefined)
                account.setError('')
                top()
              }}
            >
              {t.common.back}
            </button>
            <button className="primary" disabled={busy} onClick={submit}>
              {busy ? t.common.saving : own ? x.publish : x.send}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
