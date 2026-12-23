import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, Mail, MessageCircle, Send, Share2 } from 'lucide-react'
import { type Choice, when } from '@/lib/model'
import { sharePost } from '@/lib/share'
import { Cover } from './art'
import { Modal } from './dialogs'
import { useI18n } from './i18n'

function ShareDialog({ choice, close }: { choice: Choice; close: () => void }) {
  const { locale, t } = useI18n()
  const { event, slot } = choice
  const link = sharePost(choice, window.location.origin, locale)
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
    <Modal title={t.share.title} close={close}>
      <div className="share-preview">
        <Cover art={event.cover} type={event.type} />
        <div>
          <p className="when">
            {slot.status === 'cancelled' && t.common.cancelled + ' · '}
            {when(slot, false, locale)}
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
          {t.share.email}
        </a>
        {typeof navigator.share === 'function' && (
          <button type="button" onClick={share} aria-label={t.share.another}>
            <span>
              <Share2 size={20} />
            </span>
            {t.share.more}
          </button>
        )}
      </div>
      <div>
        <div className="share-link">
          <input
            aria-label={t.share.postLink}
            ref={field}
            value={link.url}
            readOnly
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          <button type="button" className="primary" onClick={copy}>
            {status === 'copied' ? (
              <>
                <Check /> {t.common.copied}
              </>
            ) : (
              <>
                <Copy /> {t.common.copyLink}
              </>
            )}
          </button>
        </div>
        <p className="helper mt-2" role="status">
          {status === 'manual'
            ? t.common.copyManually
            : status === 'failed'
              ? t.share.failed
              : status === 'copied'
                ? t.common.linkCopied
                : local
                  ? t.share.local
                  : t.share.anyone}
        </p>
      </div>
    </Modal>
  )
}

export function SharePost({ choice }: { choice: Choice }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="share-post"
        title={t.share.title}
        aria-label={t.share.label(choice.event.title)}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Share2 />
        <span>{t.share.share}</span>
      </button>
      {open &&
        createPortal(<ShareDialog choice={choice} close={() => setOpen(false)} />, document.body)}
    </>
  )
}
