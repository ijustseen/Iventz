import Link from 'next/link'
import { requestDictionary } from '@/lib/i18n/server'

export default async function NotFound() {
  const { t } = await requestDictionary()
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
