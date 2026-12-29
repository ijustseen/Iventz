import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ImagePlus, LoaderCircle } from 'lucide-react'
import { clock, dayKey, needsPublicLink, type ImportFields, type Submission } from '@/lib/model'
import type { Worker } from 'tesseract.js'
import { useI18n } from './i18n'

export function PostInput({
  value,
  setValue,
}: {
  value: string
  setValue: (text: string) => void
}) {
  const { t } = useI18n()
  const x = t.importInput
  const fileInput = useRef<HTMLInputElement>(null)
  const job = useRef<{ worker?: Worker } | null>(null)
  const [progress, report] = useState('')
  const [error, warn] = useState('')
  useEffect(
    () => () => {
      void job.current?.worker?.terminate()
      job.current = null
    },
    [],
  )

  async function read(file: File) {
    if (job.current) return
    warn('')
    if (file.type === 'text/calendar' || /\.ics$/i.test(file.name)) {
      const excerpt =
        file.size <= 256 * 1024
          ? await Promise.all([import('@/lib/import/ical'), file.text()])
              .then(([{ calendarExcerpt }, text]) => calendarExcerpt(text))
              .catch(() => null)
          : null
      if (excerpt) setValue(excerpt)
      else warn(x.calendarFile)
      return
    }
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 6 * 1024 * 1024
    ) {
      warn(x.imageFile)
      return
    }
    const task: { worker?: Worker } = {}
    job.current = task
    report(x.reading)
    try {
      const image = await createImageBitmap(file)
      const pixels = image.width * image.height
      image.close()
      if (pixels > 16000000) throw Error('Image size')
      const { createWorker, OEM } = await import('tesseract.js')
      if (job.current !== task) return
      const base = location.origin + '/ocr'
      task.worker = await createWorker(['eng', 'deu'], OEM.LSTM_ONLY, {
        workerPath: base + '/worker.min.js',
        corePath: base,
        langPath: base,
        workerBlobURL: false,
        cacheMethod: 'none',
        logger: ({ status, progress }) => {
          if (status === 'recognizing text' && job.current === task)
            report(x.readingProgress(Math.round(progress * 100)))
        },
        errorHandler: () => warn(x.unreadable),
      })
      if (job.current !== task) return
      const { data } = await task.worker.recognize(file)
      if (!data.text.trim()) throw Error('Empty')
      if (job.current !== task) return
      const combined = [value.trim(), data.text.trim()].filter(Boolean).join('\n')
      setValue(combined.slice(0, 8000))
      if (combined.length > 8000) warn(x.tooLong)
    } catch {
      warn(x.failed)
    } finally {
      if (job.current === task) {
        job.current = null
        report('')
      }
      await task.worker?.terminate()
    }
  }

  return (
    <div className="stack post-input">
      <label>
        {x.text}
        <textarea
          rows={5}
          placeholder={x.textPlaceholder}
          value={value}
          readOnly={!!progress}
          maxLength={8000}
          required
          onChange={(e) => setValue(e.target.value)}
          onPaste={(e) => {
            const image = e.clipboardData.files[0]
            if (image) {
              e.preventDefault()
              void read(image)
            }
          }}
        />
      </label>
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp,text/calendar,.ics"
        ref={fileInput}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void read(file)
        }}
      />
      <button
        className="secondary"
        type="button"
        disabled={!!progress}
        onClick={() => fileInput.current?.click()}
      >
        {progress ? (
          <>
            <LoaderCircle className="animate-spin" />
            <span role="status">{progress}</span>
          </>
        ) : (
          <>
            <ImagePlus />
            {x.read}
          </>
        )}
      </button>
      {error && <p role="alert">{error}</p>}
      <p className="helper">{x.deviceHint}</p>
      <label className="flex !flex-row items-start gap-2">
        <input type="checkbox" name="allowAI" className="shrink-0" />
        {x.allowAI}
      </label>
      <p className="helper legal-copy">
        {x.aiHint}
        <a href="/privacy#imports" target="_blank" rel="noopener">
          {x.how}
        </a>
      </p>
    </div>
  )
}

function local(value?: string | null) {
  return value ? dayKey(value) + 'T' + clock(value) : ''
}

export function DetailForm({
  item,
  save,
  cancel,
}: {
  item: Submission
  save: (fields: ImportFields, summary?: string) => void
  cancel: () => void
}) {
  const { t } = useI18n()
  const x = t.importInput
  const announcement = !item.url || needsPublicLink(item)
  const draft = item.draft
  const slot = draft?.slots[0]
  const fields =
    item.fields ??
    (draft
      ? {
          ...draft,
          start: local(slot?.start),
          end: local(slot?.end),
          due: local(slot?.due),
          kind: slot?.kind,
          due_label: slot?.due_label,
        }
      : undefined)
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const val = (key: string) => String(form.get(key) ?? '').trim()
        save(
          {
            title: val('title'),
            venue: val('venue') || (announcement ? val('city') : ''),
            city: val('city'),
            start: val('start'),
            end: val('end'),
            ...(val('due')
              ? {
                  due: val('due'),
                  kind:
                    val('kind') === 'application'
                      ? ('application' as const)
                      : ('registration' as const),
                  due_label: val('due_label'),
                }
              : {}),
            organizer: val('organizer'),
            price: val('price') ? Number(val('price')) : null,
          },
          announcement ? val('summary') : undefined,
        )
      }}
    >
      <p className="helper">{announcement ? x.announcementHint : x.formHint}</p>
      <label>
        {x.title}
        <input name="title" required minLength={3} maxLength={200} defaultValue={fields?.title} />
      </label>
      {announcement && (
        <label>
          {x.announcementText}
          <textarea
            name="summary"
            required
            maxLength={260}
            rows={4}
            defaultValue={item.announcementText ?? draft?.summary}
          />
        </label>
      )}
      <label>
        {x.starts}
        <input name="start" type="datetime-local" required defaultValue={fields?.start} />
      </label>
      <label>
        {x.ends}
        <input name="end" type="datetime-local" defaultValue={fields?.end} />
      </label>
      <label>
        {announcement ? x.publicVenue : x.venue}
        <input
          name="venue"
          required={!announcement}
          maxLength={180}
          defaultValue={announcement && fields?.venue === fields?.city ? '' : fields?.venue}
        />
      </label>
      <label>
        {x.city}
        <input name="city" required maxLength={90} defaultValue={fields?.city} />
      </label>
      <label>
        {x.organizer}
        <input name="organizer" maxLength={140} defaultValue={fields?.organizer} />
      </label>
      <label>
        {x.price}
        <input
          name="price"
          type="number"
          min="0"
          max="99999"
          step="0.01"
          defaultValue={fields?.price ?? ''}
          placeholder={x.pricePlaceholder}
        />
      </label>
      <details open={!!fields?.due}>
        <summary className="cursor-pointer font-semibold">{x.deadline}</summary>
        <div className="stack mt-3">
          <label>
            {x.deadlineType}
            <select name="kind" defaultValue={fields?.kind ?? 'registration'}>
              <option value="registration">{x.registration}</option>
              <option value="application">{x.application}</option>
            </select>
          </label>
          <label>
            {x.closes}
            <input type="datetime-local" name="due" defaultValue={fields?.due} />
          </label>
          <label>
            {x.whatCloses}
            <input
              name="due_label"
              maxLength={60}
              defaultValue={fields?.due_label}
              placeholder={x.whatClosesPlaceholder}
            />
          </label>
        </div>
      </details>
      <button className="primary">
        {t.add.preview} <ArrowRight />
      </button>
      <button type="button" className="link" onClick={cancel}>
        {x.goBack}
      </button>
    </form>
  )
}
