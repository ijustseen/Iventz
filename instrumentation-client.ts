import { sentryDsn, sentryOptions } from '@/lib/monitoring'

// The SDK is a separate chunk. Without a DSN the browser never downloads it.
if (sentryDsn)
  import('@sentry/nextjs')
    .then((sentry) => sentry.init(sentryOptions(process.env.NEXT_PUBLIC_VERCEL_ENV)))
    .catch(() => {})
