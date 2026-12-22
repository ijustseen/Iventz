import Link from 'next/link'
import { useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import type { Account } from '@/lib/account'
import { accountExport } from '@/lib/account-export'
import { CookieSettingsButton } from './cookie-settings'

export function AccountPrivacy({ account }: { account: Account }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  async function download() {
    if (!account.db || loading) return
    setLoading(true)
    setMessage('')
    try {
      const records = await accountExport(account.db)
      const file = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' })
      const href = URL.createObjectURL(file)
      const anchor = document.createElement('a')
      anchor.href = href
      anchor.download = 'iventz-data-' + records.exported_at.slice(0, 10) + '.json'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(href), 30000)
      setMessage('Download requested. Keep this file private.')
    } catch {
      setMessage('Could not export your data. Check your connection or sign in again.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <section className="panel privacy-panel">
      <div className="profile-heading">
        <h3>Data &amp; privacy</h3>
        <ShieldCheck size={17} />
      </div>
      {account.db && (
        <>
          <button className="link" onClick={download} disabled={loading}>
            <Download size={15} />
            {loading ? 'Preparing…' : 'Download my data'}
          </button>
          <p className="helper" role="status">
            {message || 'Private JSON file with your profile, reactions, comments and submissions.'}
          </p>
        </>
      )}
      <CookieSettingsButton className="link" />
      <Link href="/privacy#rights">Your privacy rights</Link>
      {account.db && <Link href="/contact?topic=deletion">Request account deletion</Link>}
    </section>
  )
}
