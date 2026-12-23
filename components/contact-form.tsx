'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, Copy, Mail } from 'lucide-react'
import { draftMail, reportedLocation, topicFrom, topics, type Topic } from '@/lib/contact'
import { operator } from '@/lib/site'
import { useI18n } from './i18n'

type FormState = { topic: Topic; url: string }
const subscribe = () => () => {}
export function ContactForm() {
  const params = useSearchParams()
  const origin = useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => null,
  )
  if (!origin) return null
  const initial = {
    topic: topicFrom(params.get('topic')),
    url: reportedLocation(new URLSearchParams(params.toString()), origin),
  }
  return <Composer key={params.toString()} initial={initial} />
}
function Composer({ initial }: { initial: FormState }) {
  const { t } = useI18n()
  const x = t.contact
  const [topic, setTopic] = useState(initial.topic)
  const [draft, setDraft] = useState('')
  const [copied, notify] = useState('')
  const notice = topic === 'illegal' || topic === 'copyright'
  const report = notice || topic === 'report' || topic === 'correction'
  const account = topic === 'privacy' || topic === 'deletion'
  const message = topic === 'deletion' ? x.deletionMessage : ''
  return (
    <form
      className="stack contact-form"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const field = (name: string) => String(form.get(name) ?? '').trim()
        const lines = [
          field('name') ? x.lineName + field('name') : '',
          field('reply') ? x.lineReply + field('reply') : '',
          field('url') ? x.linePage + field('url') : '',
          field('message'),
          notice ? x.goodFaith : '',
        ]
        if (field('message')) setDraft(lines.filter(Boolean).join('\n\n'))
      }}
    >
      <label>
        {x.question}
        <select
          value={topic}
          onChange={(e) => {
            setTopic(topicFrom(e.target.value))
            setDraft('')
            notify('')
          }}
        >
          {(Object.keys(topics) as Topic[]).map((k) => (
            <option key={k} value={k}>
              {x.topics[k]}
            </option>
          ))}
        </select>
      </label>
      <div className="stack" hidden={!!draft} key={topic}>
        {account && <p className="helper">{x.accountHint}</p>}
        {topic === 'deletion' && <p className="helper">{x.deletionHint}</p>}
        {topic === 'security' && <p className="helper">{x.securityHint}</p>}
        {notice && (
          <>
            <p className="helper">{x.noticeHint}</p>
            <p className="helper">
              {x.childBefore}
              <a href={'mailto:' + operator.email + '?subject=Iventz%20safety%20report'}>
                {x.directEmail}
              </a>
              {x.childAfter}
            </p>
            <label>
              {x.name}
              <input
                name="name"
                autoComplete="name"
                required={!draft}
                maxLength={120}
                pattern={'.*\\S.*'}
              />
            </label>
            <label>
              {x.reply}
              <input
                name="reply"
                type="email"
                autoComplete="email"
                required={!draft}
                maxLength={254}
              />
            </label>
          </>
        )}
        {report && (
          <label>
            {x.url}
            <input
              name="url"
              type="url"
              maxLength={2048}
              defaultValue={initial.url}
              required={!draft}
              placeholder="https://…"
            />
          </label>
        )}
        <label>
          {report ? x.what : x.message}
          <textarea
            name="message"
            rows={5}
            required={!draft}
            maxLength={4000}
            defaultValue={message}
            onChange={(e) =>
              e.currentTarget.setCustomValidity(e.target.value.trim() ? '' : x.required)
            }
            placeholder={topic === 'appeal' ? x.appealPlaceholder : x.placeholder}
          />
        </label>
        {notice && (
          <label className="affirmation">
            <input name="confirm" type="checkbox" required={!draft} />
            {x.goodFaith}
          </label>
        )}
        <p className="helper">
          {x.draftHint}
          <Link href="/privacy">{t.common.privacyPolicy}</Link>
        </p>
        <button className="primary">
          {x.review} <ArrowRight size={16} />
        </button>
      </div>
      {draft && (
        <>
          <p className="helper" role="status">
            {x.readyBefore}
            <b>{operator.email}</b>
            {x.readyAfter}
          </p>
          <label>
            {x.preview}
            <textarea readOnly value={draft} rows={7} onFocus={(e) => e.target.select()} />
          </label>
          <div className="contact-actions">
            <a className="primary" href={draftMail(topic, draft, t)}>
              <Mail size={16} />
              {x.openApp}
            </a>
            <button
              className="secondary"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(draft)
                  notify(x.copied)
                } catch {
                  notify(x.copyManually)
                }
              }}
            >
              <Copy size={16} />
              {x.copy}
            </button>
            <button
              className="link"
              type="button"
              onClick={() => {
                setDraft('')
                notify('')
              }}
            >
              {t.common.edit}
            </button>
          </div>
          <span role="status">{copied}</span>
        </>
      )}
    </form>
  )
}
