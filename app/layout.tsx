import type { Metadata } from 'next'
import Link from 'next/link'
import { CookieControls, CookieSettingsButton } from '@/components/cookie-settings'
import { Telemetry } from '@/components/telemetry'
import { statisticsEnabled } from '@/lib/monitoring'
import { policyLinks, siteTitle } from '@/lib/site'
import { connected } from '@/lib/database'
import { description, indexable, noIndex, origin } from '@/lib/seo'
import '@fontsource-variable/inter'
import './globals.css'

export const metadata: Metadata = {
  title: siteTitle,
  description,
  metadataBase: new URL(origin),
  verification:
    indexable && process.env.GOOGLE_SITE_VERIFICATION
      ? { google: process.env.GOOGLE_SITE_VERIFICATION }
      : undefined,
  robots: indexable ? undefined : noIndex,
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-content">
          Skip to content
        </a>
        {children}
        <CookieControls />
        {statisticsEnabled && <Telemetry />}
        <footer className="site-footer">
          <div className="site-footer-links">
            {policyLinks.map(([path, label]) => (
              <Link key={path} href={'/' + path}>
                {label}
              </Link>
            ))}
            <CookieSettingsButton />
          </div>
          <p className="site-footer-about">
            Iventz is a free community platform for finding and sharing public events. Browse the
            feed without an account, check registration deadlines and keep your plans in a private
            calendar.
          </p>
          <p>
            © {new Date().getUTCFullYear()} Iventz · Linz, Austria · Vienna time
            {!connected && ' · Local preview. Sample events are fictional.'}
          </p>
        </footer>
      </body>
    </html>
  )
}
