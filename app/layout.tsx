import type { Metadata } from 'next'
import Link from 'next/link'
import { CookieControls, CookieSettingsButton } from '@/components/cookie-settings'
import { policyLinks, siteTitle } from '@/lib/site'
import { connected } from '@/lib/database'
import '@fontsource-variable/inter'
import './globals.css'

export const metadata: Metadata = {
  title: siteTitle,
  description:
    'Discover events shared by your community, find people to go with and keep track of deadlines.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-content">
          Skip to content
        </a>
        {children}
        <footer className="site-footer">
          <div className="site-footer-links">
            {policyLinks.map(([path, label]) => (
              <Link key={path} href={'/' + path}>
                {label}
              </Link>
            ))}
            <CookieSettingsButton />
          </div>
          <p>
            © {new Date().getUTCFullYear()} Iventz · Linz, Austria · Vienna time
            {!connected && ' · Local preview. Sample events are fictional.'}
          </p>
        </footer>
        <CookieControls />
      </body>
    </html>
  )
}
