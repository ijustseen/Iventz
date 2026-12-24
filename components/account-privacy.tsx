import Link from 'next/link'
import { useState } from 'react'
import { Download, ShieldCheck } from 'lucide-react'
import type { Account } from '@/lib/account'
import { accountExport } from '@/lib/account-export'
import { CookieSettingsButton } from './cookie-settings'
import { useI18n } from './i18n'

export function DataExport({ account }: { account: Account }) {
  const { t } = useI18n()
  const x = t.privacyPanel
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<'' | 'requested' | 'failed'>('')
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
      setMessage('requested')
    } catch {
      setMessage('failed')
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <button className="link" onClick={download} disabled={loading}>
        <Download size={15} />
        {loading ? x.preparing : x.download}
      </button>
      <p className="helper" role="status">
        {message ? x[message] : x.hint}
      </p>
    </>
  )
}

export function AccountPrivacy({ account }: { account: Account }) {
  const { t } = useI18n()
  const x = t.privacyPanel
  return (
    <section className="panel privacy-panel">
      <div className="profile-heading">
        <h3>{x.title}</h3>
        <ShieldCheck size={17} />
      </div>
      {account.db && <DataExport account={account} />}
      <CookieSettingsButton className="link" />
      <Link href="/privacy#rights">{x.rights}</Link>
      {account.db && <Link href="/contact?topic=deletion">{x.deletion}</Link>}
    </section>
  )
}
