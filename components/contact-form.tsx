'use client'

import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, Copy, Mail } from 'lucide-react'
import { draftMail, reportedLocation, topicFrom, topics, type Topic } from '@/lib/contact'
import { operator } from '@/lib/site'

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
  const [topic, setTopic] = useState(initial.topic)
  const [draft, setDraft] = useState('')
  const [copied, notify] = useState('')
  const notice = topic === 'illegal' || topic === 'copyright'
  const report = notice || topic === 'report' || topic === 'correction'
  const account = topic === 'privacy' || topic === 'deletion'
  const message =
    topic === 'deletion'
      ? 'Please close my Iventz account and erase my personal data. Please confirm when this is complete.'
      : ''
  return (
    <form
      className="stack contact-form"
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        const field = (name: string) => String(form.get(name) ?? '').trim()
        const lines = [
          field('name') ? 'Name or organization: ' + field('name') : '',
          field('reply') ? 'Reply address: ' + field('reply') : '',
          field('url') ? 'Page: ' + field('url') : '',
          field('message'),
          notice ? 'I believe in good faith that this notice is accurate and complete.' : '',
        ]
        if (field('message')) setDraft(lines.filter(Boolean).join('\n\n'))
      }}
    >
      <label>
        What do you need help with?
        <select
          value={topic}
          onChange={(e) => {
            setTopic(topicFrom(e.target.value))
            setDraft('')
            notify('')
          }}
        >
          {Object.entries(topics).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div className="stack" hidden={!!draft} key={topic}>
        {account && (
          <p className="helper">
            For an account request, send the email from the address you use for Iventz. We may need
            to verify your identity.
          </p>
        )}
        {topic === 'deletion' && (
          <p className="helper">
            Closing your account removes your profile, comments, reactions and submissions. Shared
            event facts may remain without your name. Identify any personal notes or other details
            you want removed.
          </p>
        )}
        {topic === 'security' && (
          <p className="helper">
            Describe the affected feature and what you observed. Do not include credentials, private
            records or exploit code.
          </p>
        )}
        {notice && (
          <>
            <p className="helper">
              Identify the content, explain why you believe it is unlawful and state the relevant
              country or rights. For copyright, identify the original work and your authority to
              act.
            </p>
            <p className="helper">
              For suspected sexual abuse or exploitation of children, use{' '}
              <a href={'mailto:' + operator.email + '?subject=Iventz%20safety%20report'}>
                direct email
              </a>{' '}
              without a name or contact details in the notice. Provide the location only. Never
              attach or redistribute images.
            </p>
            <label>
              Full name or organization
              <input
                name="name"
                autoComplete="name"
                required={!draft}
                maxLength={120}
                pattern={'.*\\S.*'}
              />
            </label>
            <label>
              Reply email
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
            Exact page URL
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
          {report ? 'What happened and what should change?' : 'Message'}
          <textarea
            name="message"
            rows={5}
            required={!draft}
            maxLength={4000}
            defaultValue={message}
            onChange={(e) =>
              e.currentTarget.setCustomValidity(
                e.target.value.trim() ? '' : 'Please enter a message.',
              )
            }
            placeholder={
              topic === 'appeal'
                ? 'Include the decision and why it should be reviewed.'
                : 'Include only the information needed to help you.'
            }
          />
        </label>
        {notice && (
          <label className="affirmation">
            <input name="confirm" type="checkbox" required={!draft} />I believe in good faith that
            this notice is accurate and complete.
          </label>
        )}
        <p className="helper">
          This form prepares a draft on your device. Nothing is sent until you send it from your
          email app. <Link href="/privacy">Privacy Policy</Link>
        </p>
        <button className="primary">
          Review email <ArrowRight size={16} />
        </button>
      </div>
      {draft && (
        <>
          <p className="helper" role="status">
            Ready for review. Send the message to <b>{operator.email}</b> from your email app. If
            the draft is long or the app does not open, copy the text instead.
          </p>
          <label>
            Email preview
            <textarea readOnly value={draft} rows={7} onFocus={(e) => e.target.select()} />
          </label>
          <div className="contact-actions">
            <a className="primary" href={draftMail(topic, draft)}>
              <Mail size={16} />
              Open email app
            </a>
            <button
              className="secondary"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(draft)
                  notify('Message copied.')
                } catch {
                  notify('Select the text above to copy it manually.')
                }
              }}
            >
              <Copy size={16} />
              Copy text
            </button>
            <button
              className="link"
              type="button"
              onClick={() => {
                setDraft('')
                notify('')
              }}
            >
              Edit
            </button>
          </div>
          <span role="status">{copied}</span>
        </>
      )}
    </form>
  )
}
