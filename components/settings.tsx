'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserRound,
} from 'lucide-react'
import { useAccount } from '@/lib/account'
import { topicName } from '@/lib/i18n'
import { topics } from '@/lib/model'
import { statisticsEnabled } from '@/lib/monitoring'
import {
  choiceName,
  consentEvent,
  currentTheme,
  decision,
  feedName,
  latestEnabled,
  maxAge,
  readCookie,
  rememberFeed,
  themeName,
  themes,
  writeCookie,
  type Theme,
} from '@/lib/preferences'
import { photoSrc } from '@/lib/profile-media'
import { Avatar, Brand } from './art'
import { DataExport } from './account-privacy'
import { CookieSettingsButton } from './cookie-settings'
import { Login, ProfileDialog } from './dialogs'
import { LanguageSwitcher, useI18n } from './i18n'

const sections = [
  ['preferences', SlidersHorizontal],
  ['account', UserRound],
  ['privacy', ShieldCheck],
] as const
const icons = { system: Monitor, light: Sun, dark: Moon }
type DeviceSettings = Record<string, string | undefined>

function readDevice() {
  return {
    [themeName]: readCookie(themeName),
    [choiceName]: readCookie(choiceName),
    [feedName]: readCookie(feedName),
  }
}

function ThemePreview({ mode }: { mode: Theme }) {
  return (
    <span className={'theme-preview preview-' + mode} aria-hidden>
      <span className="mini-window">
        <span className="mini-title">
          <i />
          <i />
          <i />
        </span>
        <span className="mini-content">
          <i />
          <span>
            <i />
            <i />
            <i />
          </span>
        </span>
      </span>
    </span>
  )
}

export function SettingsPage({ initial }: { initial: DeviceSettings }) {
  const { t } = useI18n()
  const x = t.settings
  const router = useRouter()
  const params = useSearchParams()
  const section = sections.find(([id]) => id === params.get('section'))?.[0] ?? 'preferences'
  const account = useAccount()
  const { logged, profile, restoring, failed } = account
  const [modal, show] = useState<'login' | 'edit' | null>(null)
  const [message, setMessage] = useState<'' | 'saved' | 'failed' | 'profileUpdated'>('')
  const [device, setDevice] = useState(initial)
  const read = (key: string) => device[key]
  const theme = currentTheme(read(themeName))
  const consent = decision(read)
  const remembers = consent?.choice === 'preferences'
  const latest = latestEnabled(read)
  const profileTopics = [...new Set([...topics, ...profile.interests])]

  useEffect(() => {
    document.title = x.title + ' · Iventz'
  }, [x.title])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    function sync() {
      const next = readDevice()
      setDevice(next)
    }
    window.addEventListener(consentEvent, sync)
    window.addEventListener('focus', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener(consentEvent, sync)
      window.removeEventListener('focus', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3200)
    return () => clearTimeout(timer)
  }, [message])

  function save(value: Theme | boolean) {
    try {
      if (typeof value === 'string') {
        const reset = value === 'system'
        writeCookie(themeName, reset ? '' : String(value), reset ? 0 : maxAge)
        if (currentTheme(readCookie(themeName)) !== value) throw Error()
      } else {
        rememberFeed(value)
        if (!readCookie(feedName) || latestEnabled(readCookie) !== value) throw Error()
      }
      setDevice(readDevice())
      setMessage('saved')
      router.refresh()
    } catch {
      setMessage('failed')
    }
  }

  const login = (hint: string) => (
    <div className="setting-row">
      <p className="helper">{hint}</p>
      <button className="primary" onClick={() => show('login')}>
        {t.common.signIn}
      </button>
    </div>
  )
  const loading = (
    <div className="setting-row" role="status">
      <span className="skeleton h-12 w-full" aria-hidden />
      <span className="sr-only">{t.nav.loadingAccount}</span>
    </div>
  )
  const retry = (
    <div className="setting-row">
      <p role="alert">{t.nav.accountFailed}</p>
      <button className="secondary" onClick={account.retry}>
        {t.common.retry}
      </button>
    </div>
  )
  return (
    <>
      <header className="bar">
        <div className="nav-wrap settings-bar">
          <Brand label={t.common.home} />
          <Link href="/" className="settings-back" prefetch={false}>
            <ArrowLeft size={16} />
            {x.back}
          </Link>
        </div>
      </header>
      <main
        id="main-content"
        className="settings-page"
        data-feed-order={latest ? 'latest' : 'discover'}
      >
        <h1>{x.title}</h1>
        <div className="settings-grid">
          <aside>
            <div role="navigation" aria-label={x.title} className="settings-menu">
              {sections.map(([id, Icon]) => (
                <Link
                  key={id}
                  href={id === 'preferences' ? '/settings' : '/settings?section=' + id}
                  aria-current={section === id ? 'page' : undefined}
                  scroll={false}
                >
                  <Icon size={18} />
                  {x[id]}
                </Link>
              ))}
            </div>
            <Link href="/contact" className="settings-help">
              <CircleHelp size={17} />
              {x.help}
              <ArrowUpRight size={15} />
            </Link>
          </aside>

          <div className="settings-content">
            {section === 'preferences' && (
              <>
                <section className="panel settings-card">
                  <h2>{x.appearance}</h2>
                  <p className="helper">{x.themeHint}</p>
                  <div className="theme-options" role="group" aria-label={x.appearance}>
                    {themes.map((mode) => {
                      const Icon = icons[mode]
                      return (
                        <button
                          type="button"
                          key={mode}
                          aria-pressed={theme === mode}
                          onClick={() => save(mode)}
                        >
                          <ThemePreview mode={mode} />
                          <span className="theme-label">
                            <Icon size={16} />
                            {x[mode]}
                            {mode === theme && <Check size={16} />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
                <section className="panel settings-card">
                  <h2>{x.device}</h2>
                  <div className="setting-row">
                    <div>
                      <h3>{t.language.label}</h3>
                      <p className="helper">{x.languageHint}</p>
                    </div>
                    <LanguageSwitcher />
                  </div>
                  <div className="setting-row">
                    <div>
                      <h3>{x.feedOrder}</h3>
                      <p className="helper">{remembers ? x.feedHint : x.feedOff}</p>
                    </div>
                    {remembers ? (
                      <div className="order-switch" role="group" aria-label={x.feedOrder}>
                        <button aria-pressed={!latest} onClick={() => save(false)}>
                          {profile.interests.length ? t.feed.forYou : t.feed.discover}
                        </button>
                        <button aria-pressed={latest} onClick={() => save(true)}>
                          {t.feed.latest}
                        </button>
                      </div>
                    ) : (
                      <CookieSettingsButton className="secondary" />
                    )}
                  </div>
                </section>
              </>
            )}

            {section === 'account' && (
              <section className="panel settings-card">
                <h2>{x.account}</h2>
                {restoring ? (
                  loading
                ) : failed ? (
                  retry
                ) : !logged ? (
                  login(x.guest)
                ) : (
                  <>
                    <div className="setting-row">
                      <Link className="settings-person" href="/?view=profile" prefetch={false}>
                        <Avatar name={profile.alias} src={photoSrc(profile, 'avatar')} />
                        <div>
                          <h3>{profile.alias}</h3>
                          <p className="helper">{account.email || t.profile.demoAccount}</p>
                        </div>
                      </Link>
                      <button className="secondary" onClick={() => show('edit')}>
                        <Pencil size={15} />
                        {t.profile.edit}
                      </button>
                    </div>
                    <div className="setting-row">
                      <div>
                        <h3>{t.profile.interests}</h3>
                        {profile.interests.length ? (
                          <div className="profile-topics">
                            {profile.interests.map((topic) => (
                              <span key={topic}>{topicName(topic, t)}</span>
                            ))}
                          </div>
                        ) : (
                          <p className="helper">{t.profile.pickTopics}</p>
                        )}
                      </div>
                      <button className="link" onClick={() => show('edit')}>
                        {t.common.edit}
                        <ChevronRight size={15} />
                      </button>
                    </div>
                    <Link className="setting-row" prefetch={false} href="/?view=calendar">
                      <div>
                        <h3>{t.common.myCalendar}</h3>
                        <p className="helper">{x.plans}</p>
                      </div>
                      <CalendarDays size={18} />
                    </Link>
                    <div className="setting-row">
                      <h3>{x.session}</h3>
                      <button
                        className="secondary"
                        disabled={account.busy}
                        onClick={async () => {
                          if (await account.logout()) show(null)
                        }}
                      >
                        <LogOut size={16} />
                        {t.profile.signOut}
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}

            {section === 'privacy' && (
              <>
                <section className="panel settings-card">
                  <h2>{x.privacy}</h2>
                  <div className="setting-row">
                    <p className="helper">{x.cookieHint}</p>
                    <CookieSettingsButton className="secondary" />
                  </div>
                  <div className="settings-consent">
                    <div>
                      {t.cookies.essential}
                      <span>{t.cookies.alwaysOn}</span>
                    </div>
                    <div>
                      {t.cookies.feed}
                      <span>{remembers ? x.on : x.off}</span>
                    </div>
                    {statisticsEnabled && (
                      <div>
                        {t.cookies.statistics}
                        <span>{consent?.statistics ? x.on : x.off}</span>
                      </div>
                    )}
                  </div>
                </section>
                <section className="panel settings-card">
                  <h2>{x.data}</h2>
                  {restoring
                    ? loading
                    : failed
                      ? retry
                      : !logged
                        ? login(x.guestData)
                        : account.db && (
                            <div className="settings-export">
                              <DataExport account={account} />
                            </div>
                          )}
                  <Link className="setting-row" href="/privacy#rights">
                    {t.privacyPanel.rights}
                    <ArrowUpRight size={16} />
                  </Link>
                  {logged && account.db && (
                    <Link className="setting-row" href="/contact?topic=deletion">
                      {t.privacyPanel.deletion}
                      <ChevronRight size={16} />
                    </Link>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </main>
      {modal === 'login' && <Login account={account} close={() => show(null)} />}
      {modal === 'edit' && logged && (
        <ProfileDialog
          account={account}
          topics={profileTopics}
          close={() => show(null)}
          saved={() => {
            show(null)
            setMessage('profileUpdated')
          }}
        />
      )}
      {!modal && (message || account.error) && (
        <div className="toast" role="status">
          {account.error ||
            (message === 'profileUpdated' ? t.toast.profileUpdated : message && x[message])}
          {account.error && (
            <button onClick={() => account.setError('')}>{t.common.dismiss}</button>
          )}
        </div>
      )}
    </>
  )
}
