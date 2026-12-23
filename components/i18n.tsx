'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Languages } from 'lucide-react'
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

const LocaleContext = createContext<Locale>(defaultLocale)

export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale
  children: React.ReactNode
}) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useI18n() {
  const locale = useContext(LocaleContext)
  return { locale, t: dictionaries[locale] }
}

// The cookie is written only on this explicit choice, so it needs no consent banner.
export function LanguageSwitcher() {
  const { locale, t } = useI18n()
  const router = useRouter()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!failed) return
    const timer = setTimeout(() => setFailed(false), 4000)
    return () => clearTimeout(timer)
  }, [failed])
  function choose(next: Locale) {
    if (next === locale) return
    let saved = false
    try {
      writeCookie(localeCookie, next, localeMaxAge)
      saved = readCookie(localeCookie) === next
    } catch {
      /* Show a warning if the browser refuses storage. */
    }
    setFailed(!saved)
    if (saved) router.refresh()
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
