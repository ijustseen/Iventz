import { z } from 'zod'

const returnKey = 'iventz.auth.return'
export const callbackPath = '/auth/callback'

// The browser can contain arbitrary data. Rebuild a relative route from known fields.
export function returnPath(search: string) {
  if (search === '/admin' || search.startsWith('/admin?')) return '/admin'
  if (search === '/settings' || search.startsWith('/settings?')) {
    const section = new URLSearchParams(search.split('?')[1]).get('section')
    return section === 'account' || section === 'privacy'
      ? '/settings?section=' + section
      : '/settings'
  }
  if (search.startsWith('/events/')) {
    try {
      const path = decodeURIComponent(search.split(/[?#]/)[0])
      if (
        /^\/events\/(?:(?:topic\/[\p{L}\p{N}-]{1,80}\/)?in\/[\p{L}\p{N}-]{1,80}|topic\/[\p{L}\p{N}-]{1,80}|[\p{L}\p{N}-]{1,80}-[0-9a-f-]{36})$/u.test(
          path,
        )
      )
        return encodeURI(path)
    } catch {
      return '/'
    }
    return '/'
  }
  const current = new URLSearchParams(search)
  const clean = new URLSearchParams()
  const view = current.get('view')
  const event = current.get('event')
  const session = current.get('session')
  const day = current.get('day')
  if (view === 'calendar' || view === 'search') clean.set('view', view)
  if (view === 'profile') {
    clean.set('view', view)
    const member = current.get('member')
    const section = current.get('section')
    if (member && z.uuid().safeParse(member).success) clean.set('member', member)
    else if (section && ['saved', 'liked', 'submissions'].includes(section))
      clean.set('section', section)
  }
  if (view === 'calendar' && day && z.iso.date().safeParse(day).success) clean.set('day', day)
  if (event && z.uuid().safeParse(event).success) {
    clean.set('event', event)
    if (session && z.uuid().safeParse(session).success) clean.set('session', session)
  }
  return clean.size ? '/?' + clean.toString() : '/'
}

export function beginSignIn() {
  const target =
    location.pathname === '/settings'
      ? location.pathname + location.search
      : location.pathname === '/admin' || location.pathname.startsWith('/events/')
        ? location.pathname
        : location.search
  localStorage.setItem(returnKey, returnPath(target))
  return location.origin + callbackPath
}

export function finishSignIn() {
  try {
    const search = localStorage.getItem(returnKey) ?? ''
    localStorage.removeItem(returnKey)
    return returnPath(search.startsWith('/?') ? search.slice(1) : search)
  } catch {
    return '/'
  }
}

export function signInError(code?: string) {
  switch (code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'rateLimit'
    case 'email_address_not_authorized':
      return 'notAuthorized'
    case 'email_address_invalid':
      return 'invalidEmail'
    default:
      return 'failed'
  }
}
