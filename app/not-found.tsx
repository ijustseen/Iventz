'use client'
import Link from 'next/link'
import { useI18n } from '@/components/i18n'

// Rendered with the browser's current language, so a switch in the footer applies here too.
export default function NotFound() {
  const { t } = useI18n()
  return (
    <main id="main-content" className="empty justify-center">
      <h1>{t.errors.notFoundTitle}</h1>
      <p className="helper">{t.errors.notFoundText}</p>
      <Link href="/" className="primary">
        {t.common.backToIventz}
      </Link>
    </main>
  )
}
