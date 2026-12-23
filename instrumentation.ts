import type { Instrumentation } from 'next'
import { sentryDsn, sentryOptions } from '@/lib/monitoring'

export async function register() {
  if (!sentryDsn) return
  const sentry = await import('@sentry/nextjs')
  sentry.init(sentryOptions(process.env.VERCEL_ENV))
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!sentryDsn) return
  const sentry = await import('@sentry/nextjs')
  sentry.captureRequestError(...args)
}
