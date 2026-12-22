import { z } from 'zod'

const returnKey = 'iventz.auth.return'
export const callbackPath = '/auth/callback'

// The browser can contain arbitrary data. Rebuild a relative route from known fields.
export function returnPath(search: string) {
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
  localStorage.setItem(returnKey, returnPath(location.search).slice(1))
  return location.origin + callbackPath
}

export function finishSignIn() {
  try {
    const search = localStorage.getItem(returnKey) ?? ''
    localStorage.removeItem(returnKey)
    return returnPath(search)
  } catch {
    return '/'
  }
}

export function signInError(code?: string) {
  switch (code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Please wait before requesting another link.'
    case 'email_address_not_authorized':
      return 'Email sign-in is currently limited to the Iventz development team.'
    case 'email_address_invalid':
      return 'Please check your email address and try again.'
    default:
      return 'Sign-in failed. Please try again later.'
  }
}
