import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ModerationPanel } from '@/components/moderation'
import { requestDictionary } from '@/lib/i18n/server'
import { noIndex } from '@/lib/seo'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await requestDictionary()
  return { title: t.meta.moderationTitle, robots: noIndex }
}

// The page itself holds no data. Reports load in the browser through database
// functions that check the admin role of the signed-in account.
export default async function AdminPage() {
  const { t } = await requestDictionary()
  return (
    <>
      <header className="bar">
        <div className="nav-wrap policies-bar">
          <Link href="/" className="brand" aria-label={t.common.home}>
            <svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">
              <path d="M3 10H10L15 24 11.9 30ZM12 10h7l3 7-4 8ZM23 2h7l-6 13-3.5-8Z" />
              <circle cx="6" cy="5" r="3" />
            </svg>
            Iventz
          </Link>
          <Link className="link" href="/">
            <ArrowLeft size={16} />
            {t.common.backToEvents}
          </Link>
        </div>
      </header>
      <main className="moderation" id="main-content">
        <ModerationPanel />
      </main>
    </>
  )
}
