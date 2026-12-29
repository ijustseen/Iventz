'use client'
import { useEffect, useRef, useState } from 'react'
import { connected, browserDatabase } from './database'
import { otherPlans, upcoming } from './schedule'
import { applyChange, sendChange, editError, type ChangeRequest } from './changes'
import {
  demoPhotos,
  photoSrc,
  photoUrl,
  profileColumns,
  saveProfile,
  type PhotoCard,
  type Edits,
} from './profile-media'
import type {
  Announcement,
  Listing,
  Reply,
  Profile,
  Activity,
  Submission,
  Mark,
  Flags,
  Supplement,
} from './model'
import { useI18n } from '@/components/i18n'

type Discussions = Record<string, Reply[]>
type Likes = Record<string, number>
type State = {
  id: string | null
  email?: string
  profile: Profile
  discussions: Discussions
  likes: Likes
  media: Record<string, PhotoCard>
  modified?: Record<string, Listing>
  deleted?: string[]
  previewSuggestions?: Record<string, ChangeRequest>
  readReminders?: string[]
}
const localKey = 'iventz.preview.1'
const empty: Profile = {
  alias: 'Community member',
  bio: '',
  city: '',
  interests: [],
  flags: {},
  submissions: [],
}
const initial: State = { id: null, profile: empty, discussions: {}, likes: {}, media: {} }
class ImportError extends Error {}

// Settings needs the profile and sign-in state without loading catalog activity or submissions.
export function useAccount(
  events?: Listing[],
  activity: Record<string, Activity> = {},
  detailTime?: number,
) {
  // Messages follow the interface language without restarting the account effects.
  const { t } = useI18n()
  const texts = t.account
  const x = useRef(texts)
  useEffect(() => {
    x.current = texts
  }, [texts])
  const [db] = useState(browserDatabase)
  const [account, setAccount] = useState<State>(initial)
  const [schedule, setSchedule] = useState<Listing[] | null>()
  // Keep bylines current in the already loaded catalog, even after signing out.
  const [renamed, setRenamed] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'restoring' | 'guest-activity' | 'ready' | 'failed'>(
    'restoring',
  )
  const ready = status === 'ready'
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const version = useRef(0)
  const { profile, id } = account
  useEffect(() => {
    if (!db) {
      const restore = setTimeout(() => {
        try {
          const stored = localStorage.getItem(localKey)
          if (stored) {
            const data = JSON.parse(stored)
            setAccount({ ...initial, ...data, profile: { ...empty, ...data.profile } })
          }
        } catch {
          setError(x.current.storage)
        }
        setStatus('ready')
      }, 0)
      return () => clearTimeout(restore)
    }
    let disposed = false
    const controller = new AbortController()
    async function load(uid: string | null, seq: number, email?: string) {
      if (!db || disposed || version.current !== seq) return
      try {
        const next: State = {
          id: uid,
          email,
          profile: empty,
          discussions: {},
          likes: {},
          media: {},
        }
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
        const authors = [
          ...new Set(events?.flatMap((event) => (event.author_key ? [event.author_key] : []))),
        ]
        const [social, p, r, s, images] = await Promise.all([
          events?.length
            ? db.rpc('activity', { ids: events.map((e) => e.id) }).abortSignal(signal)
            : null,
          uid ? db.from('profiles').select(profileColumns).abortSignal(signal).maybeSingle() : null,
          uid && events
            ? db.from('reactions').select('occurrence_id,kind').abortSignal(signal)
            : null,
          uid && events
            ? db
                .from('submissions')
                .select('id,url,note,status,event_id,draft,reason,candidates')
                .order('submitted', { ascending: false })
                .abortSignal(signal)
            : null,
          authors.length ? db.rpc('author_media', { members: authors }).abortSignal(signal) : null,
        ])
        if (social?.error) throw social.error
        for (const item of images?.data ?? []) next.media[item.public_id] = item
        for (const row of social?.data ?? []) {
          next.discussions[row.event_id] = row.comments
          Object.assign(next.likes, row.counts)
        }
        if (p) {
          if (p.error || r?.error || s?.error) throw Error()
          const flags: Flags = {}
          for (const item of r?.data ?? [])
            (flags[item.occurrence_id] ??= {})[item.kind as Mark] = true
          next.profile = { ...empty, ...p.data, flags, submissions: s?.data ?? [] }
        }
        if (!disposed && version.current === seq) {
          setAccount((previous) => ({ ...next, deleted: previous.deleted }))
          setStatus('ready')
          if (detailTime !== undefined && events?.length) {
            // Background work for the sidebar must not hold up sign-in or
            // overwrite a reaction made while the request was in flight.
            const request = uid
              ? otherPlans(db, events[0], next.profile.flags, signal)
              : upcoming(db, detailTime, signal)
            const dates = await request.catch(() => null)
            if (!disposed && version.current === seq) setSchedule(dates)
          }
        }
      } catch {
        if (!disposed && version.current === seq) setStatus('failed')
      }
    }
    let last: string | null | undefined
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((_, session) => {
      if (disposed) return
      const uid = session?.user.id ?? null
      if (last === uid) return
      last = uid
      const seq = ++version.current
      // A guest can browse immediately. A member needs their interests before we rank the feed.
      setStatus(uid ? 'restoring' : 'guest-activity')
      setAccount((previous) => ({ ...initial, deleted: previous.deleted }))
      setSchedule(undefined)
      setBusy(false)
      setError('')
      setTimeout(() => void load(uid, seq, session?.user.email), 0)
    })
    return () => {
      disposed = true
      controller.abort()
      subscription.unsubscribe()
    }
  }, [db, events, attempt, detailTime])

  function commit(next: State) {
    if (!db) localStorage.setItem(localKey, JSON.stringify(next))
    setAccount(next)
  }
  async function run(action: () => Promise<State | void>) {
    if (busy || !ready) return false
    const seq = version.current
    setBusy(true)
    setError('')
    try {
      const next = await action()
      if (seq !== version.current) return false
      if (next) commit(next)
      return true
    } catch (error) {
      setError(error instanceof ImportError ? error.message : x.current.saveFailed)
      return false
    } finally {
      setBusy(false)
    }
  }
  function demo() {
    if (connected) return false
    try {
      const saved = localStorage.getItem(localKey)
      const data: State = saved
        ? JSON.parse(saved)
        : { ...initial, profile: { ...empty, alias: 'Alex' } }
      commit({ ...initial, ...data, id: 'demo', profile: { ...empty, ...data.profile } })
      return true
    } catch {
      setError(x.current.demoStorage)
      return false
    }
  }
  const logout = async () => {
    let signedOut = false
    const completed = await run(async () => {
      if (db) {
        const { error } = await db.auth.signOut({ scope: 'local' })
        if (error) throw error
        // The auth listener can replace the session before run() completes.
        signedOut = true
        return
      }
      return { ...account, id: null }
    })
    return signedOut || completed
  }
  const setProfile = (
    alias: string,
    interests: string[],
    bio: string,
    city: string,
    edits: Edits = {},
  ) =>
    run(async () => {
      if (!id) throw Error()
      const changes = { alias, interests, bio, city }
      if (db) {
        const data = await saveProfile(db, id, changes, edits)
        setRenamed((names) => ({ ...names, [data.public_id]: data.alias }))
        return {
          ...account,
          profile: { ...profile, ...data },
          media: {
            ...account.media,
            [data.public_id]: {
              public_id: data.public_id,
              avatar_id: data.avatar_id,
              cover_id: data.cover_id,
            },
          },
        }
      }
      return { ...account, profile: { ...profile, ...changes, ...demoPhotos(edits) } }
    })
  const react = (slot: string, kind: Mark) =>
    run(async () => {
      if (!id) throw Error()
      const on = !profile.flags[slot]?.[kind]
      if (db) {
        const row = { user_id: id, occurrence_id: slot, kind }
        const { error } = await (on
          ? db.from('reactions').upsert(row, { ignoreDuplicates: true })
          : db.from('reactions').delete().match(row))
        if (error) throw error
      }
      const flags = { ...profile.flags, [slot]: { ...profile.flags[slot], [kind]: on } }
      const likes = { ...account.likes }
      if (db && kind === 'like') likes[slot] = Math.max(0, (likes[slot] ?? 0) + (on ? 1 : -1))
      return { ...account, profile: { ...profile, flags }, likes }
    })
  const comment = (event: string, body: string) =>
    run(async () => {
      if (!id || !body) throw Error('Comment requires an author and text')
      let reply: Reply = {
        author: profile.alias,
        body,
        id: crypto.randomUUID(),
        created: new Date().toISOString(),
        mine: true,
      }
      if (db) {
        const { data, error } = await db
          .from('comments')
          .insert({ event_id: event, body })
          .select('id,created')
          .single()
        if (error) throw error
        reply = { ...reply, ...data }
      }
      return {
        ...account,
        discussions: {
          ...account.discussions,
          [event]: [...(account.discussions[event] ?? []), reply],
        },
      }
    })
  const erase = (event: string, reply: string) =>
    run(async () => {
      if (!id) throw Error()
      if (db) {
        const { error } = await db.from('comments').delete().eq('id', reply)
        if (error) throw error
      }
      return {
        ...account,
        discussions: {
          ...account.discussions,
          [event]: account.discussions[event].filter((c) => c.id !== reply),
        },
      }
    })
  async function submit(
    url: string | null,
    note: string,
    shareId?: string,
    extra?: Supplement | Announcement,
  ): Promise<Submission | undefined> {
    let result: Submission | undefined
    const ok = await run(async () => {
      if (!id) throw Error()
      let row: Submission = { url, note, id: crypto.randomUUID(), status: 'pending' }
      if (db) {
        const {
          data: { session },
        } = await db.auth.getSession()
        if (!session) throw new ImportError(x.current.signInAgain)
        const response = await fetch('/api/submissions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + session.access_token,
          },
          body: JSON.stringify(
            shareId
              ? { action: 'share', id: shareId }
              : extra && 'announcement' in extra
                ? {
                    action: 'announce',
                    id: extra.announcement,
                    details: extra.details,
                    summary: extra.summary,
                  }
                : { action: 'check', url, note, extra },
          ),
        })
        const json = await response.json()
        if (response.status === 429) throw new ImportError(x.current.tooMany)
        if (response.status === 400)
          throw new ImportError(
            extra && 'announcement' in extra ? x.current.badAnnouncement : x.current.badRequest,
          )
        if (response.status === 401) throw new ImportError(x.current.signInAgain)
        if (json.error === 'not_configured') throw new ImportError(x.current.notConfigured)
        if (!response.ok || !json.item) throw new ImportError(x.current.checkFailed)
        row = json.item
      }
      result = row
      return {
        ...account,
        profile: {
          ...profile,
          submissions: [row, ...profile.submissions.filter((s) => s.id !== row.id)],
        },
      }
    })
    return ok ? result : undefined
  }
  function discussion(event: string) {
    return [
      ...(activity[event]?.comments ?? []),
      ...(account.discussions[event] ?? []).map((reply) =>
        reply.mine
          ? { ...reply, mine: !!id, author: profile.alias, avatarSrc: photoSrc(profile, 'avatar') }
          : { ...reply, avatarSrc: photoUrl(reply.avatar_path) },
      ),
    ]
  }
  function likes(event: string, slot: string) {
    return connected
      ? (account.likes[slot] ?? 0)
      : (activity[event]?.likes ?? 0) + Number(!!profile.flags[slot]?.like)
  }
  function mine(event: Listing) {
    if (!id) return false
    if (event.origin === 'demo') return !db && event.id === '00000000-0000-4000-8000-000000000005'
    return (
      event.origin === 'community' && !!profile.public_id && profile.public_id === event.author_key
    )
  }
  function deletePost(event: Listing) {
    return run(async () => {
      const messages = t.changes
      if (!mine(event)) throw new ImportError(messages.errors.not_allowed)
      if (db) {
        const { error } = await db.rpc('delete_post', {
          p_event: event.id,
          p_revision: event.revision ?? 0,
        })
        if (error) {
          const code = editError(error.message)
          throw new ImportError(code === 'failed' ? messages.deleteFailed : messages.errors[code])
        }
      }
      // The page snapshot may stay mounted across navigation and sign-out.
      const modified = { ...account.modified }
      const discussions = { ...account.discussions }
      const flags = { ...profile.flags }
      const likes = { ...account.likes }
      delete modified[event.id]
      delete discussions[event.id]
      for (const { id } of event.slots) {
        delete flags[id]
        delete likes[id]
      }
      return {
        ...account,
        deleted: [...(account.deleted ?? []), event.id],
        modified,
        discussions,
        likes,
        profile: {
          ...profile,
          flags,
          submissions: profile.submissions.filter((s) => s.event_id !== event.id),
        },
      }
    })
  }
  function changePost(event: Listing, request: ChangeRequest) {
    return run(async () => {
      if (!id) throw Error()
      if (db) {
        try {
          await sendChange(db, request)
        } catch (error) {
          throw new ImportError(t.changes.errors[editError((error as Error).message)])
        }
      }
      if (request.action === 'suggest') {
        if (db) return
        if (account.previewSuggestions?.[request.slot])
          throw new ImportError(t.changes.errors.already_pending)
        return {
          ...account,
          previewSuggestions: { ...account.previewSuggestions, [request.slot]: request },
        }
      }
      return {
        ...account,
        modified: { ...account.modified, [event.id]: applyChange(event, request) },
      }
    })
  }
  return {
    db,
    mine,
    changePost,
    deletePost,
    deleted: account.deleted,
    sessionKey: id,
    modified: id ? account.modified : undefined,
    readReminders: account.readReminders,
    markPreviewRead: (ids: string[]) =>
      run(async () => {
        if (db || !id) throw Error()
        return {
          ...account,
          readReminders: [...new Set([...(account.readReminders ?? []), ...ids])].slice(-100),
        }
      }),
    schedule,
    ready,
    restoring: status === 'restoring',
    failed: status === 'failed',
    retry: () => {
      setStatus('restoring')
      setAttempt((value) => value + 1)
    },
    busy,
    error,
    setError,
    logged: !!id,
    email: account.email,
    profile: id ? profile : empty,
    media: account.media,
    author: (event: Listing) => {
      if (mine(event)) return profile.alias
      const key = event.author_key
      if (!key) return event.author
      return key === profile.public_id ? profile.alias : (renamed[key] ?? event.author)
    },
    demo,
    logout,
    setProfile,
    react,
    comment,
    erase,
    submit,
    discussion,
    likes,
  }
}
export type Account = ReturnType<typeof useAccount>
