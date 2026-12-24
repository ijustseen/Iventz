import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { SettingsPage } from '@/components/settings'
import { requestDictionary } from '@/lib/i18n/server'
import { choiceName, feedName, themeName } from '@/lib/preferences'
import { noIndex } from '@/lib/seo'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await requestDictionary()
  return { title: t.settings.title + ' · Iventz', robots: noIndex }
}

export default async function Page() {
  const jar = await cookies()
  return (
    <SettingsPage
      initial={{
        [themeName]: jar.get(themeName)?.value,
        [choiceName]: jar.get(choiceName)?.value,
        [feedName]: jar.get(feedName)?.value,
      }}
    />
  )
}
