// Only the version, the choice and its expiry are necessary to remember a decision.
export const choiceName = 'iventz_choice'
export const feedName = 'iventz_feed'
export const maxAge = 180 * 24 * 60 * 60
type ReadCookie = (name: string) => string | undefined
type WriteCookie = (name: string, value: string, seconds: number) => void
export type Choice = 'essential' | 'preferences'

const seconds = () => Math.floor(Date.now() / 1000)
export function decision(read: ReadCookie, now = seconds()) {
  const match = /^v1\.(essential|preferences)\.(\d{10})$/.exec(read(choiceName) ?? '')
  if (!match) return null
  const remaining = Number(match[2]) - now
  if (remaining <= 0 || remaining > maxAge) return null
  return { choice: match[1] as Choice, remaining }
}
export function latestEnabled(read: ReadCookie, now = seconds()) {
  return decision(read, now)?.choice === 'preferences' && read(feedName) === 'latest'
}
export function persistFeed(
  latest: boolean,
  read: ReadCookie,
  write: WriteCookie,
  now = seconds(),
) {
  const consent = decision(read, now)
  if (consent?.choice === 'preferences')
    write(feedName, latest ? 'latest' : 'discover', consent.remaining)
}

export function choose(
  value: Choice,
  read: ReadCookie,
  write: WriteCookie,
  latest?: boolean,
  now = seconds(),
) {
  if (value === 'essential') write(feedName, '', 0)
  write(choiceName, 'v1.' + value + '.' + (now + maxAge), maxAge)
  const stored = decision(read, now)
  if (stored?.choice !== value) return false
  if (latest !== undefined && value === 'preferences') persistFeed(latest, read, write, now)
  return true
}

export const readCookie: ReadCookie = (name) => {
  try {
    const prefix = name + '='
    return document.cookie
      .split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith(prefix))
      ?.slice(prefix.length)
  } catch {
    return undefined
  }
}

export const writeCookie: WriteCookie = (name, value, seconds) => {
  document.cookie = `${name}=${value}; Path=/; Max-Age=${seconds}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
}

export function rememberFeed(latest: boolean) {
  try {
    persistFeed(latest, readCookie, writeCookie)
  } catch {
    /* Blocking storage must not block the feed. */
  }
}
