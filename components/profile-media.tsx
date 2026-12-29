import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { Avatar } from './art'
import { useI18n } from './i18n'
import {
  type PhotoCard,
  type PhotoKind,
  type Edits,
  photoSrc,
  maxPhotoBytes,
  cropBox,
  photoLimits,
} from '@/lib/profile-media'

function Landscape() {
  return (
    <svg
      className="profile-banner"
      aria-hidden="true"
      viewBox="0 0 760 124"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="760" height="124" fill="#cbdafa" />
      <circle cx="554" cy="65" r="43" fill="#ff9165" />
      <path d="M0 87 Q120 0 213 43 T410 78 Q469 46 547 81 T760 14 V124 H0Z" fill="#9daffa" />
      <path d="M0 26 Q76 32 170 83 T342 90 Q413 54 521 91 T760 45 V124 H0Z" fill="#6078e8" />
      <path d="M0 52 Q91 49 191 102 T422 106 Q535 97 654 67 T760 65 V124 H0Z" fill="#334ad2" />
      <path d="M372 124 Q486 70 589 105 T760 66 V124Z" fill="#1c329d" />
      <g stroke="#f5f5ff" fill="none" opacity=".42" strokeWidth=".85">
        {Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            d={`M-10 ${4 * i + 6} C78 ${4 * i + 6} 160 ${169 + i * 1.5} 338 ${77 + 4 * i} S542 ${214 + i * 3} 795 ${4 * i - 6}`}
          />
        ))}
      </g>
      <g stroke="#243b9d" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d="M417 38q7-3 13 3q4-8 11-8M451 23q4-1 8 2q2-5 7-5M465 40q4-1 7 2q2-5 7-5" />
      </g>
    </svg>
  )
}

export function Banner({ src }: { src?: string }) {
  const [failed, setFailed] = useState<string>()
  return src && failed !== src ? (
    <Image
      src={src}
      width={1440}
      height={320}
      unoptimized
      className="profile-banner"
      alt=""
      onError={() => setFailed(src)}
    />
  ) : (
    <Landscape />
  )
}

export type Selection = { file: File; kind: PhotoKind }
export function PhotoEditor({
  profile,
  name,
  edits,
  change,
  pick,
}: {
  profile: PhotoCard
  name: string
  edits: Edits
  change: (edits: Edits) => void
  pick: (item: Selection) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const kind = useRef<PhotoKind>('avatar')
  function open(which: PhotoKind) {
    kind.current = which
    input.current?.click()
  }
  const { t } = useI18n()
  const source = (key: PhotoKind) =>
    edits[key] === undefined ? photoSrc(profile, key) : edits[key] || undefined
  const avatar = source('avatar'),
    cover = source('cover')
  const hidden = edits.cover_hidden ?? profile.cover_hidden
  return (
    <div>
      <input
        hidden
        ref={input}
        type="file"
        aria-label={t.photo.choose}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) pick({ file, kind: kind.current })
          e.target.value = ''
        }}
      />
      <div className="photo-editor">
        {hidden ? <div className="profile-banner blank-cover" /> : <Banner src={cover} />}
        <button type="button" className="change-cover" onClick={() => open('cover')}>
          <ImagePlus size={15} />
          {cover ? t.photo.changeCover : t.photo.addCover}
        </button>
        <div className="edit-portrait">
          <button
            type="button"
            aria-label={avatar ? t.photo.changeAvatar : t.photo.addAvatar}
            onClick={() => open('avatar')}
          >
            <Avatar name={name} src={avatar} />
            <span>
              <Camera size={16} />
            </span>
          </button>
          <button className="link" type="button" onClick={() => open('avatar')}>
            {avatar ? t.photo.changePhoto : t.photo.addPhoto}
          </button>
        </div>
      </div>
      <div className="remove-photos">
        {avatar && (
          <button type="button" onClick={() => change({ ...edits, avatar: null })}>
            <Trash2 size={13} />
            {t.photo.remove}
          </button>
        )}
        {edits.avatar === null && profile.avatar_id && (
          <button type="button" onClick={() => change({ ...edits, avatar: undefined })}>
            <RotateCcw size={14} />
            {t.photo.undo}
          </button>
        )}
        {!hidden && (
          <button
            type="button"
            onClick={() => change({ ...edits, cover: null, cover_hidden: true })}
          >
            <Trash2 size={14} />
            {t.photo.removeCover}
          </button>
        )}
        {(cover || hidden) && (
          <button
            type="button"
            onClick={() => change({ ...edits, cover: null, cover_hidden: false })}
          >
            <RotateCcw size={13} />
            {t.photo.resetCover}
          </button>
        )}
      </div>
      <p className="helper mt-2">{t.photo.hint}</p>
    </div>
  )
}

const centered = { x: 0.5, y: 0.5, zoom: 1 }

export function PhotoCropper({
  selection,
  apply,
  cancel,
}: {
  selection: Selection
  apply: (value: string) => void
  cancel: () => void
}) {
  const { file, kind } = selection
  const size = photoLimits[kind]
  const [image, setImage] = useState<ImageBitmap>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | undefined>(
    undefined,
  )
  const [view, setView] = useState(centered)
  const { t } = useI18n()
  const [error, setError] = useState<'' | 'wrongFile' | 'tooLarge' | 'unreadable' | 'resizeFailed'>(
    '',
  )
  useEffect(() => {
    let disposed = false
    let resource: ImageBitmap | undefined
    async function load() {
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 10 * 1024 * 1024
      )
        throw Error('wrongFile')
      const bitmap = await createImageBitmap(file)
      if (disposed) {
        bitmap.close()
        return
      }
      resource = bitmap
      if (bitmap.width * bitmap.height > 32000000) throw Error('tooLarge')
      setImage(bitmap)
    }
    load().catch((e) => {
      if (!disposed)
        setError(
          e instanceof Error && (e.message === 'wrongFile' || e.message === 'tooLarge')
            ? e.message
            : 'unreadable',
        )
    })
    return () => {
      disposed = true
      resource?.close()
    }
  }, [file])
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !image) return
    const { left, top, w, h } = cropBox(image.width, image.height, kind, view.zoom, view.x, view.y)
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, size.width, size.height)
    ctx.drawImage(image, left, top, w, h, 0, 0, size.width, size.height)
  }, [image, kind, size, view])

  function confirm() {
    if (!canvas.current || !image) return
    for (const quality of [0.9, 0.8, 0.68, 0.55]) {
      const value = canvas.current.toDataURL('image/jpeg', quality)
      if (value.startsWith('data:image/jpeg;base64,') && value.length * 0.75 <= maxPhotoBytes) {
        apply(value)
        return
      }
    }
    setError('resizeFailed')
  }

  return (
    <div className="stack crop-controls">
      {image && (
        <>
          <canvas
            className={'crop-preview crop-' + kind}
            width={size.width}
            height={size.height}
            tabIndex={0}
            aria-label={t.photo.crop}
            ref={canvas}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { x: view.x, y: view.y, startX: e.clientX, startY: e.clientY }
            }}
            onLostPointerCapture={() => {
              drag.current = undefined
            }}
            onPointerMove={(e) => {
              if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
              const { w, h } = cropBox(image.width, image.height, kind, view.zoom, view.x, view.y)
              const { x, y, startX, startY } = drag.current
              const clamp = (v: number) => Math.max(0, Math.min(1, v))
              setView({
                ...view,
                x:
                  image.width > w
                    ? clamp(
                        x -
                          ((e.clientX - startX) * w) /
                            e.currentTarget.clientWidth /
                            (image.width - w),
                      )
                    : 0.5,
                y:
                  image.height > h
                    ? clamp(
                        y -
                          ((e.clientY - startY) * h) /
                            e.currentTarget.clientHeight /
                            (image.height - h),
                      )
                    : 0.5,
              })
            }}
            onKeyDown={(e) => {
              if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
              e.preventDefault()
              const clamp = (n: number) => Math.max(0, Math.min(1, n))
              setView({
                ...view,
                x: clamp(
                  view.x + (e.key === 'ArrowRight' ? 0.04 : e.key === 'ArrowLeft' ? -0.04 : 0),
                ),
                y: clamp(view.y + (e.key === 'ArrowDown' ? 0.04 : e.key === 'ArrowUp' ? -0.04 : 0)),
              })
            }}
          />
          <p className="helper">
            {t.photo.drag}
            {kind === 'cover' && t.photo.center}
          </p>
          <div className="crop-zoom">
            <Minus size={16} />
            <input
              aria-label={t.photo.zoom}
              type="range"
              min={1}
              max={4}
              step={0.05}
              value={view.zoom}
              onChange={(e) => setView({ ...view, zoom: Number(e.target.value) })}
            />
            <Plus size={16} />
            <button type="button" className="link" onClick={() => setView(centered)}>
              {t.photo.reset}
            </button>
          </div>
        </>
      )}
      {!image && !error && <p role="status">{t.photo.reading}</p>}
      {error && <p role="alert">{t.photo[error]}</p>}
      <div className="crop-actions">
        <button type="button" className="secondary" onClick={cancel}>
          {t.common.cancel}
        </button>
        <button type="button" className="primary" disabled={!image} onClick={confirm}>
          {t.photo.use}
        </button>
      </div>
    </div>
  )
}
