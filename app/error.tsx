'use client'
import { useEffect } from 'react'
import { useI18n } from '@/components/i18n'
import { reportError } from '@/lib/monitoring'

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n()
  useEffect(() => reportError(error), [error])
  return (
    <main id="main-content" className="empty justify-center">
      <h1>{t.errors.loadTitle}</h1>
      <p className="helper">{t.errors.loadText}</p>
      <button className="primary" onClick={() => retry()}>
        {t.common.tryAgain}
      </button>
    </main>
  )
}
