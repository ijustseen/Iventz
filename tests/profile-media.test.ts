import test from 'node:test'
import assert from 'node:assert/strict'
import { samples } from '../lib/samples'
import type { Database } from '../lib/database'
import { communityBadges } from '../lib/badges'
import {
  cropBox,
  photoPath,
  photoSrc,
  saveProfile,
  demoPhotos,
  type PhotoCard,
} from '../lib/profile-media'

test('community badges count credited posts, real cities and distinct topics, never sessions', () => {
  const { events } = samples(Date.parse('2027-01-10T12:00:00Z'))
  const earned = (rows: typeof events, likes = 0) =>
    communityBadges(rows, likes)
      .filter((b) => b.value >= b.goal)
      .map((b) => b.id)
  assert.deepEqual(earned([]), [])
  assert.deepEqual(
    earned([
      events[0],
      events[0],
      { ...events[1], city: '  LINZ ' },
      { ...events[1], city: 'Online' },
    ]),
    ['first'],
  )
  assert.deepEqual(earned(events.slice(0, 2)), ['first', 'cities'])
  assert.deepEqual(earned(events, 9), ['first', 'cities', 'topics', 'curator'])
  assert.ok(earned(events, 10).includes('favorite'))
})

test('crop stays within the image and preserves the intended output ratio at all zoom levels', () => {
  for (const [width, height] of [
    [150, 1200],
    [1400, 200],
    [512, 512],
  ]) {
    for (const kind of ['cover', 'avatar'] as const)
      for (const zoom of [1, 1.4, 4]) {
        const c = cropBox(width, height, kind, zoom, 4, -3)
        assert.equal(c.top, 0)
        assert.ok(c.left >= 0 && c.left + c.w <= width + 0.001 && c.top + c.h <= height + 0.001)
        assert.ok(Math.abs(c.w / c.h - (kind === 'avatar' ? 1 : 4.5)) < 0.001)
      }
  }
})

const id = '00000000-0000-4000-8000-000000000022'
const pub = '00000000-0000-4000-8000-000000000055'
const before = '00000000-0000-4000-8000-000000000066'
const current = { public_id: pub, avatar_id: before, cover_id: null }
const payload = 'data:image/jpeg;base64,/9j/2Q=='
const details = { alias: 'Ada', city: '', bio: '', interests: [] }

function simulatedDB(failure?: 'upload' | 'update') {
  const uploaded: string[] = [],
    removed: string[] = []
  let changed: PhotoCard | undefined
  const db = {
    storage: {
      from: (name: string) => {
        assert.equal(name, 'profile-media')
        return {
          upload: async (
            path: string,
            body: Uint8Array,
            options: { contentType: string; upsert: boolean },
          ) => {
            assert.equal(options.contentType, 'image/jpeg')
            assert.equal(options.upsert, false)
            assert.ok(body.length > 0)
            if (failure === 'upload' && uploaded.length === 1) return { error: Error() }
            uploaded.push(path)
            return { error: null }
          },
          remove: async (paths: string[]) => {
            removed.push(...paths)
          },
        }
      },
    },
    from: () => ({
      upsert: async () => ({ error: null }),
      update(row: PhotoCard) {
        changed = row
        return this
      },
      select() {
        return this
      },
      eq() {
        return this
      },
      is() {
        return this
      },
      single: async () => ({
        data: { ...current, ...changed },
        error: changed && failure === 'update' ? Error() : null,
      }),
    }),
  } as unknown as Database
  return { db, uploaded, removed }
}
test('save rotates only edited images, removes retired files and supports resetting both photos', async () => {
  const { db, uploaded, removed } = simulatedDB()
  const saved = await saveProfile(db, id, details, { cover: payload, avatar: null })
  assert.equal(saved.avatar_id, null)
  assert.deepEqual(removed, [photoPath(current, 'avatar')])
  assert.deepEqual(uploaded, [photoPath(saved, 'cover')])
  assert.ok(uploaded[0].startsWith(pub + '/cover-'))
  assert.ok(!uploaded[0].includes(id))
  assert.equal(photoSrc(demoPhotos({ avatar: payload }), 'avatar'), payload)
  assert.equal(
    photoSrc({ public_id: pub, avatar_id: 'https://evil.example/' }, 'avatar'),
    undefined,
  )
})

test('a failed upload or database write discards staged files and preserves the original', async () => {
  for (const failure of ['upload', 'update'] as const) {
    const { db, uploaded, removed } = simulatedDB(failure)
    await assert.rejects(saveProfile(db, id, details, { avatar: payload, cover: payload }))
    assert.equal(uploaded.length, failure === 'update' ? 2 : 1)
    assert.deepEqual(removed, uploaded)
    assert.ok(!removed.includes(photoPath(current, 'avatar')!))
  }
})
