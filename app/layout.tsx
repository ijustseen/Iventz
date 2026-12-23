import type { Metadata } from 'next'
import Link from 'next/link'
import { CookieControls, CookieSettingsButton } from '@/components/cookie-settings'
import { LanguageSwitcher, LocaleProvider } from '@/components/i18n'
import { Telemetry } from '@/components/telemetry'
import { statisticsEnabled } from '@/lib/monitoring'
import { policyLinks } from '@/lib/site'
import { connected } from '@/lib/database'
import { requestDictionary } from '@/lib/i18n/server'
import { indexable, noIndex, origin } from '@/lib/seo'
import '@fontsource-variable/inter'
import './globals.css'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await requestDictionary()
  return {
    title: t.meta.siteTitle,
    description: t.meta.description,
    metadataBase: new URL(origin),
    verification:
      indexable && process.env.GOOGLE_SITE_VERIFICATION
        ? { google: process.env.GOOGLE_SITE_VERIFICATION }
        : undefined,
    robots: indexable ? undefined : noIndex,
  }
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await requestDictionary()
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale}>
          <a href="#main-content" className="skip-content">
            {t.layout.skip}
          </a>
          {children}
          <CookieControls />
          {statisticsEnabled && <Telemetry />}
          <footer className="site-footer">
            <div className="site-footer-links">
              {policyLinks.map(([path]) => (
                <Link key={path} href={'/' + path}>
                  {t.policy.titles[path]}
                </Link>
              ))}
              <CookieSettingsButton />
              <LanguageSwitcher />
            </div>
            <p className="site-footer-about">{t.layout.about}</p>
            <p>
              © {new Date().getUTCFullYear()} Iventz · {t.layout.place}
              {!connected && t.layout.preview}
            </p>
          </footer>
        </LocaleProvider>
      </body>
    </html>
  )
}
