import type { Breadcrumb, ErrorEvent, init } from '@sentry/nextjs'
import { googleId } from './google-analytics'

// Reports must describe the fault, never the person who met it.
export const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || ''
export const statisticsEnabled = !!googleId || process.env.NEXT_PUBLIC_VERCEL_ANALYTICS === 'true'

const email = /[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+/g
const token =
  /\b(?:eyJ[\w-]{8,}\.[\w-]+\.[\w-]+|sb_(?:publishable|secret)_[\w-]+|[A-Fa-f0-9]{32,})\b/g

export function redact(text: string) {
  return text.replace(email, '[email]').replace(token, '[token]')
}

// Only ?view= names a section. Other parameters can hold search terms, profile IDs or sign-in codes.
export function safeUrl(value: string) {
  const [path, query = ''] = value.split('#')[0].split('?')
  const view = new URLSearchParams(query).get('view')
  return redact(path) + (view && /^[a-z-]{1,20}$/.test(view) ? '?view=' + view : '')
}

export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  // Click and input trails quote accessibility labels, which can name private plans.
  if (crumb.category === 'console' || crumb.category?.startsWith('ui.')) return null
  const data = crumb.data && { ...crumb.data }
  if (data)
    for (const key of ['url', 'from', 'to'])
      if (typeof data[key] === 'string') data[key] = safeUrl(data[key])
  return { ...crumb, message: crumb.message && redact(crumb.message), data }
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user
  delete event.server_name
  if (event.request) {
    const { method, url, headers } = event.request
    const agent = headers?.['user-agent'] ?? headers?.['User-Agent']
    event.request = {
      method,
      url: url && safeUrl(url),
      headers: agent ? { 'user-agent': agent } : undefined,
    }
  }
  if (event.message) event.message = redact(event.message)
  for (const item of event.exception?.values ?? []) if (item.value) item.value = redact(item.value)
  if (typeof event.transaction === 'string') event.transaction = safeUrl(event.transaction)
  event.breadcrumbs = event.breadcrumbs?.flatMap((crumb) => scrubBreadcrumb(crumb) ?? [])
  delete event.extra
  return event
}

const unused = ['BrowserSession', 'BrowserTracing']

// Errors only: no tracing, no sessions, no replay, no IP address, cookies, bodies or variables.
export function sentryOptions(environment?: string) {
  return {
    dsn: sentryDsn,
    environment: environment || process.env.NODE_ENV,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { allow: ['user-agent'] },
      httpBodies: [],
      urlQueryParams: { allow: ['view'] },
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    integrations: (defaults) => defaults.filter((item) => !unused.includes(item.name)),
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  } satisfies Parameters<typeof init>[0]
}

export function reportError(error: unknown) {
  if (!sentryDsn) return
  import('@sentry/nextjs').then((sentry) => sentry.captureException(error)).catch(() => {})
}
