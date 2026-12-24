import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { currentTheme, themeName } from '@/lib/preferences'
import { CookieControls } from '@/components/cookie-settings'
import { LocaleProvider, SiteFooter, SkipLink } from '@/components/i18n'
import { Telemetry } from '@/components/telemetry'
import { statisticsEnabled } from '@/lib/monitoring'
import { requestDictionary, requestLocale } from '@/lib/i18n/server'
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
  const [locale, jar] = await Promise.all([requestLocale(), cookies()])
  return (
    <html lang={locale} data-theme={currentTheme(jar.get(themeName)?.value)}>
      <body>
        <LocaleProvider locale={locale}>
          <SkipLink />
          {children}
          <CookieControls />
          {statisticsEnabled && <Telemetry />}
          <SiteFooter year={new Date().getUTCFullYear()} />
        </LocaleProvider>
      </body>
    </html>
  )
}
