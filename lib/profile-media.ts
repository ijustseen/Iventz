import type { Database } from './database'
import type { AuthorCard, Profile } from './model'

export type PhotoKind = 'avatar' | 'cover'
export type Edits = Partial<Record<PhotoKind, string | null>> & { cover_hidden?: boolean }
export type PhotoCard = Pick<AuthorCard, 'public_id' | 'avatar_id' | 'cover_id' | 'cover_hidden'>
export const profileColumns = 'public_id,alias,bio,city,interests,avatar_id,cover_id,cover_hidden'
export const photoLimits = {
  avatar: { width: 320, height: 320 },
  cover: { width: 1440, height: 320 },
}
export const maxPhotoBytes = 512 * 1024
const bucket = 'profile-media'
const kinds = ['avatar', 'cover'] as const
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const pathPattern = new RegExp('^' + uuid + '/(avatar|cover)-' + uuid + '[.]jpg$')

export function photoPath(card: PhotoCard, kind: PhotoKind) {
  const version = card[`${kind}_id`]
  return version && card.public_id ? `${card.public_id}/${kind}-${version}.jpg` : undefined
}

export function photoUrl(path?: string | null) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!path || !pathPattern.test(path) || !base) return undefined
  return new URL('/storage/v1/object/public/' + bucket + '/' + path, base).href
}

export function photoSrc(card: PhotoCard, kind: PhotoKind) {
  const value = card[`${kind}_id`]
  if (!card.public_id && value?.startsWith('data:image/jpeg;base64,')) return value
  return photoUrl(photoPath(card, kind))
}

export function demoPhotos(changes: Edits) {
  const values: PhotoCard = {}
  if (changes.cover_hidden !== undefined) values.cover_hidden = changes.cover_hidden
  for (const kind of kinds) {
    if (changes[kind] !== undefined) values[`${kind}_id`] = changes[kind]
  }
  return values
}

export function cropBox(
  width: number,
  height: number,
  kind: PhotoKind,
  zoom: number,
  x: number,
  y: number,
) {
  const target = photoLimits[kind]
  const scale = Math.min(width / target.width, height / target.height) / Math.max(1, zoom)
  const w = target.width * scale,
    h = target.height * scale
  const unit = (n: number) => Math.max(0, Math.min(1, n))
  return { left: (width - w) * unit(x), top: (height - h) * unit(y), w, h }
}

type Details = Pick<Profile, 'alias' | 'bio' | 'city' | 'interests'>

export async function saveProfile(db: Database, id: string, details: Details, edits: Edits) {
  const profiles = () => db.from('profiles')
  if (kinds.every((kind) => edits[kind] === undefined) && edits.cover_hidden === undefined) {
    const { data, error } = await profiles()
      .upsert({ user_id: id, ...details })
      .select(profileColumns)
      .single()
    if (error || !data) throw Error('Could not update profile.')
    return data
  }

  // A new member may not have a public key yet. Only the database assigns one.
  const initialized = await profiles().upsert(
    { user_id: id, alias: 'Community member' },
    { ignoreDuplicates: true },
  )
  if (initialized.error) throw Error('Could not prepare profile.')
  const { data: previous, error } = await profiles()
    .select('public_id,avatar_id,cover_id')
    .eq('user_id', id)
    .single()
  if (error || !previous) throw Error('Could not load current photos.')
  const storage = db.storage.from(bucket)
  const next: PhotoCard = {}
  if (edits.cover_hidden !== undefined) next.cover_hidden = edits.cover_hidden
  const staged: string[] = [],
    replaced: string[] = []
  let committed = false
  try {
    for (const kind of kinds) {
      const image = edits[kind]
      if (image === undefined) continue
      const old = photoPath(previous, kind)
      if (old) replaced.push(old)
      const key = `${kind}_id` as const
      next[key] = null
      if (image === null) continue
      if (!image.startsWith('data:image/jpeg;base64,')) throw Error('Invalid photo')
      const bytes = Uint8Array.from(atob(image.slice(image.indexOf(',') + 1)), (c) =>
        c.charCodeAt(0),
      )
      if (!bytes.length || bytes.length > maxPhotoBytes) throw Error('Invalid photo size')
      next[key] = crypto.randomUUID()
      const path = photoPath({ ...previous, ...next }, kind)!
      const result = await storage.upload(path, bytes, {
        contentType: 'image/jpeg',
        cacheControl: '60',
        upsert: false,
      })
      if (result.error) throw result.error
      staged.push(path)
    }
    // Bind both photos together. A second editor cannot overwrite a newer selection.
    let update = profiles()
      .update({ ...details, ...next })
      .eq('user_id', id)
    for (const key of ['avatar_id', 'cover_id'] as const) {
      if (key in next) update = previous[key] ? update.eq(key, previous[key]) : update.is(key, null)
    }
    const { data, error } = await update.select(profileColumns).single()
    if (error || !data) throw Error('Could not save photos.')
    committed = true
    return data
  } finally {
    const unused = committed ? replaced : staged
    // The Storage delete policy protects any still-referenced photo, even after a timeout.
    if (unused.length) await storage.remove(unused).catch(() => undefined)
  }
}
