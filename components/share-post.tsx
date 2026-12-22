import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, Mail, MessageCircle, Send, Share2 } from 'lucide-react'
import { type Choice, when } from '@/lib/model'
import { sharePost } from '@/lib/share'
import { Cover } from './art'
import { Modal } from './dialogs'

function ShareDialog({ choice, close }: { choice: Choice; close: () => void }) {
  const { event, slot } = choice
  const link = sharePost(choice, window.location.origin)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  const field = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'copied' | 'manual' | 'failed' | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url)
      setStatus('copied')
    } catch {
      field.current?.focus()
      field.current?.select()
      setStatus('manual')
    }
  }
  async function share() {
    setStatus(null)
    try {
      await navigator.share(link.native)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setStatus('failed')
    }
  }
  return (
    <Modal title="Share post" close={close}>
      <div className="share-preview">
        <Cover art={event.cover} type={event.type} />
        <div>
          <p className="when">
            {slot.status === 'cancelled' && 'Cancelled · '}
            {when(slot)}
          </p>
          <h3>{event.title}</h3>
          <p className="meta">{event.city}</p>
        </div>
      </div>
      <div className="share-channels">
        <a href={link.whatsapp} target="_blank" rel="noopener noreferrer">
          <span>
            <MessageCircle size={21} />
          </span>
          WhatsApp
        </a>
        <a href={link.telegram} target="_blank" rel="noopener noreferrer">
          <span>
            <Send size={20} />
          </span>
          Telegram
        </a>
        <a href={link.email}>
          <span>
            <Mail size={21} />
          </span>
          Email
        </a>
        {typeof navigator.share === 'function' && (
          <button type="button" onClick={share} aria-label="Share via another app">
            <span>
              <Share2 size={20} />
            </span>
            More
          </button>
        )}
      </div>
      <div>
        <div className="share-link">
          <input
            aria-label="Post link"
            ref={field}
            value={link.url}
            readOnly
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          <button type="button" className="primary" onClick={copy}>
            {status === 'copied' ? (
              <>
                <Check /> Copied
              </>
            ) : (
              <>
                <Copy /> Copy link
              </>
            )}
          </button>
        </div>
        <p className="helper mt-2" role="status">
          {status === 'manual'
            ? 'Select the link above and copy it manually.'
            : status === 'failed'
              ? 'Couldn’t open the share menu. Try copying the link.'
              : status === 'copied'
                ? 'Link copied to clipboard.'
                : local
                  ? 'Local preview. This link only works on this device.'
                  : 'Anyone with the link can view this post without signing in.'}
        </p>
      </div>
    </Modal>
  )
}

export function SharePost({ choice }: { choice: Choice }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="share-post"
        title="Share post"
        aria-label={'Share post ' + choice.event.title}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Share2 />
        <span>Share</span>
      </button>
      {open &&
        createPortal(<ShareDialog choice={choice} close={() => setOpen(false)} />, document.body)}
    </>
  )
}
