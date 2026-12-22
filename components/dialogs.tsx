import { useEffect, useRef, useState } from 'react'
import { ArrowRight, MailCheck, X } from 'lucide-react'
import { connected } from '@/lib/database'
import { beginSignIn, signInError } from '@/lib/auth'
import type { Account } from '@/lib/account'
import { PhotoEditor, PhotoCropper, type Selection } from './profile-media'
import type { Edits } from '@/lib/profile-media'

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
          <button className="close" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Login({ account, close }: Props) {
  const [email, set] = useState('')
  const [message, notify] = useState('')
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
      notify('Please allow browser storage, check your connection and try again.')
    } finally {
      send(false)
    }
  }
  return (
    <Modal title={sent ? 'Check your inbox' : 'Sign in to Iventz'} close={close}>
      {!sent && (
        <p className="helper legal-copy">
          By signing in, you agree to our{' '}
          <a href="/terms" target="_blank" rel="noopener">
            Terms of Use
          </a>{' '}
          and{' '}
          <a href="/guidelines" target="_blank" rel="noopener">
            Community Guidelines
          </a>
          . See how we use data in our{' '}
          <a href="/privacy" target="_blank" rel="noopener">
            Privacy Policy
          </a>
          .
        </p>
      )}
      {sent ? (
        <div className="stack" role="status">
          <MailCheck className="text-[var(--brand)]" size={32} />
          <p className="break-words">
            Open the sign-in link sent to <strong>{email.trim()}</strong> in this browser. The link
            expires in 15 minutes.
          </p>
          <button className="secondary" onClick={() => confirm(false)}>
            Use another email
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
                Continue with Google
              </button>
              <p id="google-data" className="helper">
                Iventz uses Supabase to store your Google account ID, email and basic profile for
                sign-in. You choose your public name separately.
              </p>
            </>
          )}
          <label>
            Email address
            <input
              type="email"
              required
              disabled={sending}
              value={email}
              onChange={(e) => set(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <button className="primary" disabled={sending}>
            Email me a sign-in link
          </button>
          {process.env.NEXT_PUBLIC_TEAM_EMAIL_ONLY === 'true' && (
            <p className="helper">
              During development, email sign-in is available to the Iventz team only.
            </p>
          )}
          {message && <p role="alert">{message}</p>}
        </form>
      ) : (
        <>
          <p className="helper">
            Local preview · This demo account keeps changes in this browser. Nothing is published.
          </p>
          <button
            className="primary"
            onClick={() => {
              if (account.demo()) close()
            }}
          >
            Try demo account <ArrowRight />
          </button>
          {account.error && <p role="alert">{account.error}</p>}
        </>
      )}
      <button className="link" onClick={close}>
        Continue browsing
      </button>
    </Modal>
  )
}
export function ProfileDialog({
  account,
  close,
  saved,
  topics,
}: Props & { saved: () => void; topics: string[] }) {
  const { profile } = account
  const [name, rename] = useState(profile.alias)
  const [city, setCity] = useState(profile.city)
  const [bio, setBio] = useState(profile.bio)
  const [interests, set] = useState(profile.interests)
  const [edits, setEdits] = useState<Edits>({})
  const [selection, pick] = useState<Selection>()
  if (selection)
    return (
      <Modal
        key="crop"
        title={selection.kind === 'avatar' ? 'Adjust profile photo' : 'Adjust cover'}
        close={() => pick(undefined)}
      >
        <PhotoCropper
          selection={selection}
          apply={(value) => {
            setEdits({ ...edits, [selection.kind]: value })
            pick(undefined)
          }}
          cancel={() => pick(undefined)}
        />
      </Modal>
    )
  return (
    <Modal key="edit" title="Edit profile" close={close}>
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
        <PhotoEditor name={name} profile={profile} edits={edits} change={setEdits} pick={pick} />
        <label>
          Public name
          <input value={name} onChange={(e) => rename(e.target.value)} maxLength={40} required />
        </label>
        <label>
          City (optional)
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            maxLength={80}
            placeholder="e.g. Linz"
          />
        </label>
        <label>
          Bio (optional)
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={240}
            placeholder="What kinds of events do you share?"
          />
        </label>
        <p className="helper">
          Your name, city and bio are public. Name and photo changes apply to previous posts and
          comments.
        </p>
        <div>
          <h3>My interests</h3>
          <p className="helper mt-1">
            Only you can see these. Clear all to turn off recommendations.
          </p>
        </div>
        <div className="chips">
          {topics.map((t) => (
            <button
              type="button"
              key={t}
              aria-pressed={interests.includes(t)}
              onClick={() =>
                set(interests.includes(t) ? interests.filter((v) => v !== t) : [...interests, t])
              }
            >
              {t}
            </button>
          ))}
        </div>
        <button className="primary" disabled={!name.trim() || account.busy}>
          {account.busy ? 'Saving…' : 'Save changes'}
        </button>
        {account.error && <p role="alert">{account.error}</p>}
      </form>
    </Modal>
  )
}
