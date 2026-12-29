import { useEffect, useRef, useState } from 'react'
import { ArrowRight, MailCheck, X } from 'lucide-react'
import { connected } from '@/lib/database'
import { beginSignIn, signInError } from '@/lib/auth'
import type { Account } from '@/lib/account'
import { PhotoEditor, PhotoCropper, type Selection } from './profile-media'
import type { Edits } from '@/lib/profile-media'
import { topicName } from '@/lib/i18n'
import { interestNames } from '@/lib/recommendations'
import { useI18n } from './i18n'

type Props = { account: Account; close: () => void }
export function Modal({
  close,
  title,
  children,
}: {
  close: () => void
  title: string
  children: React.ReactNode
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-labelledby="modal-title"
    >
      <div className="dialog-body">
        <div className="flex justify-between items-center gap-2">
          <h2 id="modal-title">{title}</h2>
          <button className="close" aria-label={t.common.close} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

// Google's sign-in mark from https://developers.google.com/identity/branding-guidelines
function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export function Login({
  account,
  close,
}: {
  account: Pick<Account, 'logged' | 'db'> & Partial<Pick<Account, 'demo' | 'error'>>
  close: () => void
}) {
  const { t } = useI18n()
  const x = t.login
  const [email, set] = useState('')
  const [message, notify] = useState<'' | 'storage' | ReturnType<typeof signInError>>('')
  const [sending, send] = useState(false)
  const [sent, confirm] = useState(false)
  useEffect(() => {
    // A magic link can sign the user in from another tab.
    if (account.logged) close()
  }, [account.logged, close])
  async function login(google = false) {
    if (!account.db || sending) return
    send(true)
    notify('')
    try {
      const redirectTo = beginSignIn()
      const result = google
        ? await account.db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
        : await account.db.auth.signInWithOtp({
            email: email.trim(),
            options: { emailRedirectTo: redirectTo },
          })
      if (result.error) notify(signInError(result.error.code))
      else if (!google) confirm(true)
    } catch {
      notify('storage')
    } finally {
      send(false)
    }
  }
  return (
    <Modal title={sent ? x.sentTitle : x.title} close={close}>
      {!sent && (
        <p className="helper legal-copy">
          {x.agree}
          <a href="/terms" target="_blank" rel="noopener">
            {t.common.termsOfUse}
          </a>
          {x.and}
          <a href="/guidelines" target="_blank" rel="noopener">
            {t.common.communityGuidelines}
          </a>
          {x.data}
          <a href="/privacy" target="_blank" rel="noopener">
            {t.common.privacyPolicy}
          </a>
          {x.end}
        </p>
      )}
      {sent ? (
        <div className="stack" role="status">
          <MailCheck className="text-[var(--brand)]" size={32} />
          <p className="break-words">
            {x.sentBefore}
            <strong>{email.trim()}</strong>
            {x.sentAfter}
          </p>
          <button className="secondary" onClick={() => confirm(false)}>
            {x.another}
          </button>
        </div>
      ) : connected ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void login()
          }}
        >
          {process.env.NEXT_PUBLIC_GOOGLE_AUTH === 'true' && (
            <>
              <button
                type="button"
                className="secondary"
                disabled={sending}
                aria-describedby="google-data"
                onClick={() => login(true)}
              >
                <GoogleIcon />
                {x.google}
              </button>
              <p id="google-data" className="helper">
                {x.googleData}
              </p>
            </>
          )}
          <label>
            {x.email}
            <input
              type="email"
              required
              disabled={sending}
              value={email}
              onChange={(e) => set(e.target.value)}
              autoComplete="email"
              placeholder={x.emailPlaceholder}
            />
          </label>
          <button className="primary" disabled={sending}>
            {x.send}
          </button>
          {process.env.NEXT_PUBLIC_TEAM_EMAIL_ONLY === 'true' && (
            <p className="helper">{x.teamOnly}</p>
          )}
          {message && <p role="alert">{x[message]}</p>}
        </form>
      ) : (
        <>
          <p className="helper">{x.demo}</p>
          <button
            className="primary"
            onClick={() => {
              if (account.demo?.()) close()
            }}
          >
            {x.tryDemo} <ArrowRight />
          </button>
          {account.error && <p role="alert">{account.error}</p>}
        </>
      )}
      {account.demo && (
        <button className="link" onClick={close}>
          {x.browse}
        </button>
      )}
    </Modal>
  )
}
export function ProfileDialog({
  account,
  close,
  saved,
  topics,
  interestsOnly = false,
}: Props & { saved: () => void; topics: string[]; interestsOnly?: boolean }) {
  const { t } = useI18n()
  const x = t.profileEdit
  const { profile } = account
  const [name, rename] = useState(profile.alias)
  const [city, setCity] = useState(profile.city)
  const [bio, setBio] = useState(profile.bio)
  const [interests, set] = useState(() => interestNames(profile.interests))
  const [edits, setEdits] = useState<Edits>({})
  const [selection, pick] = useState<Selection>()
  if (selection)
    return (
      <Modal
        key="crop"
        title={selection.kind === 'avatar' ? x.adjustPhoto : x.adjustCover}
        close={() => pick(undefined)}
      >
        <PhotoCropper
          selection={selection}
          apply={(value) => {
            setEdits({
              ...edits,
              [selection.kind]: value,
              ...(selection.kind === 'cover' ? { cover_hidden: false } : {}),
            })
            pick(undefined)
          }}
          cancel={() => pick(undefined)}
        />
      </Modal>
    )
  return (
    <Modal key="edit" title={interestsOnly ? x.interests : x.title} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            name.trim() &&
            (await account.setProfile(name.trim(), interests, bio.trim(), city.trim(), edits))
          )
            saved()
        }}
      >
        {!interestsOnly && (
          <>
            <PhotoEditor
              name={name}
              profile={profile}
              edits={edits}
              change={setEdits}
              pick={pick}
            />
            <label>
              {x.name}
              <input
                value={name}
                onChange={(e) => rename(e.target.value)}
                maxLength={40}
                required
              />
            </label>
            <label>
              {x.city}
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                placeholder={x.cityPlaceholder}
              />
            </label>
            <label>
              {x.bio}
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={240}
                placeholder={x.bioPlaceholder}
              />
            </label>
            <p className="helper">{x.publicHint}</p>
          </>
        )}
        <div>
          {!interestsOnly && <h3>{x.interests}</h3>}
          <p className="helper mt-1">{x.interestsHint}</p>
        </div>
        <div className="chips">
          {interestNames(topics).map((topic) => (
            <button
              type="button"
              key={topic}
              aria-pressed={interests.includes(topic)}
              onClick={() =>
                set(
                  interests.includes(topic)
                    ? interests.filter((v) => v !== topic)
                    : [...interests, topic],
                )
              }
            >
              {topicName(topic, t)}
            </button>
          ))}
        </div>
        {interestsOnly && interests.length > 0 && (
          <button className="link" type="button" onClick={() => set([])}>
            {t.feed.clearInterests}
          </button>
        )}
        <button className="primary" disabled={!name.trim() || account.busy}>
          {account.busy ? t.common.saving : x.save}
        </button>
        {account.error && <p role="alert">{account.error}</p>}
      </form>
    </Modal>
  )
}
