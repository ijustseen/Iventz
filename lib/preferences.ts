import { googleId } from './google-analytics'

// Only the version, the choices and their expiry are necessary to remember a decision.
// Consent for cookieless Vercel statistics must never enable Google Analytics or vice versa.
const version = googleId ? 'ga1' : 'v2'
export const choiceName = 'iventz_choice'
export const feedName = 'iventz_feed'
export const themeName = 'iventz_theme'
export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

export function currentTheme(value?: string): Theme {
  return value === 'light' || value === 'dark' ? value : 'system'
}
export const maxAge = 180 * 24 * 60 * 60
type ReadCookie = (name: string) => string | undefined
type WriteCookie = (name: string, value: string, seconds: number) => void
export type Choice = 'essential' | 'preferences'
export const consentEvent = 'iventz:consent'

const seconds = () => Math.floor(Date.now() / 1000)
export function decision(read: ReadCookie, now = seconds()) {
  const match = /^(v2|ga1)\.(essential|preferences)\.([01])\.(\d{10})$/.exec(read(choiceName) ?? '')
  if (!match || match[1] !== version) return null
  const remaining = Number(match[4]) - now
  if (remaining <= 0 || remaining > maxAge) return null
  return { choice: match[2] as Choice, statistics: match[3] === '1', remaining }
}
export function latestEnabled(read: ReadCookie, now = seconds()) {
  return decision(read, now)?.choice === 'preferences' && read(feedName) === 'latest'
}
export function statisticsAllowed(read: ReadCookie, now = seconds()) {
  return decision(read, now)?.statistics === true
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
  statistics = false,
) {
  if (value === 'essential') write(feedName, '', 0)
  write(choiceName, `${version}.${value}.${statistics ? 1 : 0}.${now + maxAge}`, maxAge)
  const stored = decision(read, now)
  if (stored?.choice !== value || stored.statistics !== statistics) return false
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
