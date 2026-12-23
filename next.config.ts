import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'
const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
          {
            key: 'Content-Security-Policy',
            value:
              "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self' mailto:",
          },
        ],
      },
    ]
  },
}
const sentryToken = process.env.SENTRY_AUTH_TOKEN
// Without a DSN the build is untouched. Source maps are uploaded only with a token.
export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(config, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: sentryToken,
      silent: true,
      telemetry: false,
      sourcemaps: { disable: !sentryToken, deleteSourcemapsAfterUpload: true },
    })
  : config
