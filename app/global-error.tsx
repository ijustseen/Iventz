'use client'
import { useEffect, useState } from 'react'
import { dictionaries, localeCookie, resolveLocale, type Locale } from '@/lib/i18n'
import { reportError } from '@/lib/monitoring'
import { readCookie } from '@/lib/preferences'

// The root layout and its locale are gone here, so the browser decides the language.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const [locale, setLocale] = useState<Locale>('en')
  useEffect(() => reportError(error), [error])
  useEffect(() => {
    const timer = setTimeout(
      () => setLocale(resolveLocale(readCookie(localeCookie), navigator.languages?.join(','))),
      0,
    )
    return () => clearTimeout(timer)
  }, [])
  const t = dictionaries[locale]
  return (
    <html lang={locale}>
      <body
        style={{ fontFamily: 'system-ui, sans-serif', padding: '4rem 1.5rem', textAlign: 'center' }}
      >
        <title>{t.meta.errorTitle}</title>
        <h1>{t.errors.loadTitle}</h1>
        <p>{t.errors.loadText}</p>
        <button onClick={() => retry()}>{t.common.tryAgain}</button>
      </body>
    </html>
  )
}
