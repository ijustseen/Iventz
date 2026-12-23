import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ModerationPanel } from '@/components/moderation'
import { noIndex } from '@/lib/seo'

export const metadata: Metadata = { title: 'Moderation · Iventz', robots: noIndex }

// The page itself holds no data. Reports load in the browser through database
// functions that check the admin role of the signed-in account.
export default function AdminPage() {
  return (
    <>
      <header className="bar">
        <div className="nav-wrap policies-bar">
          <Link href="/" className="brand" aria-label="Iventz home">
            <svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">
              <path d="M3 10H10L15 24 11.9 30ZM12 10h7l3 7-4 8ZM23 2h7l-6 13-3.5-8Z" />
              <circle cx="6" cy="5" r="3" />
            </svg>
            Iventz
          </Link>
          <Link className="link" href="/">
            <ArrowLeft size={16} />
            Back to events
          </Link>
        </div>
      </header>
      <main className="moderation" id="main-content">
        <ModerationPanel />
      </main>
    </>
  )
}
