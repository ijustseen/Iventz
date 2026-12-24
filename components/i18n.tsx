'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Languages } from 'lucide-react'
import { connected } from '@/lib/database'
import {
  defaultLocale,
  dictionaries,
  localeCookie,
  localeMaxAge,
  localeNames,
  locales,
  type Locale,
} from '@/lib/i18n'
import { readCookie, writeCookie } from '@/lib/preferences'
import { policyLinks } from '@/lib/site'
import { CookieSettingsButton } from './cookie-settings'

const LocaleContext = createContext<{ locale: Locale; setLocale: (next: Locale) => void }>({
  locale: defaultLocale,
  setLocale: () => {},
})

// The server chooses the first language. A later switch happens in the browser, so the
// open event, filters and calendar keep their state instead of being loaded again.
export function LocaleProvider({
  locale: initial,
  children,
}: {
  locale: Locale
  children: React.ReactNode
}) {
  const [locale, setLocale] = useState(initial)
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>
}

export function useI18n() {
  const { locale } = useContext(LocaleContext)
  return { locale, t: dictionaries[locale] }
}

export function SkipLink() {
  const { t } = useI18n()
  return (
    <a href="#main-content" className="skip-content">
      {t.layout.skip}
    </a>
  )
}

// A page opened again after a language switch can keep the title of its first visit.
export function PolicyTitle({ page }: { page: (typeof policyLinks)[number][0] }) {
  const { t } = useI18n()
  const title = t.policy.titles[page] + ' · Iventz'
  useEffect(() => {
    document.title = title
  }, [title])
  return null
}

// The cookie is written only on this explicit choice, so it needs no consent banner.
export function LanguageSwitcher() {
  const { locale, setLocale } = useContext(LocaleContext)
  const t = dictionaries[locale]
  const router = useRouter()
  const path = usePathname() ?? '/'
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!failed) return
    const timer = setTimeout(() => setFailed(false), 4000)
    return () => clearTimeout(timer)
  }, [failed])
  function choose(next: Locale) {
    let saved = false
    try {
      writeCookie(localeCookie, next, localeMaxAge)
      saved = readCookie(localeCookie) === next
    } catch {
      /* Show a warning if the browser refuses storage. */
    }
    setFailed(!saved)
    if (next === locale) return
    setLocale(next)
    // Legal, moderation and error pages have texts rendered on the server.
    if (saved && path !== '/' && !path.startsWith('/events/')) router.refresh()
  }
  return (
    <>
      <span className="language-switch" role="group" aria-label={t.language.label}>
        <Languages size={15} aria-hidden="true" />
        {locales.map((item) => (
          <button
            key={item}
            type="button"
            lang={item}
            aria-pressed={item === locale}
            onClick={() => choose(item)}
          >
            {localeNames[item]}
          </button>
        ))}
      </span>
      {failed && (
        <div role="status" className="toast cookie-result">
          {t.language.failed}
        </div>
      )}
    </>
  )
}

export function SiteFooter({ year }: { year: number }) {
  const { t } = useI18n()
  return (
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
        © {year} Iventz · {t.layout.place}
        {!connected && t.layout.preview}
      </p>
    </footer>
  )
}
