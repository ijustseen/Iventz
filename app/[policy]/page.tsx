import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowLeft,
  BookOpen,
  Cookie,
  Flag,
  Fingerprint,
  Info,
  Mail,
  Accessibility,
} from 'lucide-react'
import { CookieSettingsButton } from '@/components/cookie-settings'
import { ContactForm } from '@/components/contact-form'
import { operator, policyLinks, updated, type PageName } from '@/lib/site'
import { policies } from '@/lib/policies'
import { PolicyTitle } from '@/components/i18n'
import { requestDictionary } from '@/lib/i18n/server'
import { dateLocales, type Dictionary } from '@/lib/i18n'
import { indexable, noIndex } from '@/lib/seo'

const icons = {
  terms: BookOpen,
  privacy: Fingerprint,
  cookies: Cookie,
  guidelines: Flag,
  imprint: Info,
  contact: Mail,
  accessibility: Accessibility,
}
type Props = { params: Promise<{ policy: string }> }
export const dynamicParams = false
export function generateStaticParams() {
  return policyLinks.map(([policy]) => ({ policy }))
}
function lookup(slug: string) {
  return policyLinks.find(([path]) => path === slug) ?? notFound()
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [id] = lookup((await params).policy)
  const { t } = await requestDictionary()
  return {
    title: t.policy.titles[id] + ' · Iventz',
    description: policies[id].intro,
    alternates: { canonical: '/' + id },
    robots: id === 'contact' || !indexable ? noIndex : undefined,
  }
}
function Sections({ page, t }: { page: PageName; t: Dictionary }) {
  return (
    <div className="policy-menu">
      <h2>{t.policy.menu}</h2>
      <div>
        {policyLinks.map(([key]) => {
          const Icon = icons[key]
          return (
            <Link key={key} href={'/' + key} aria-current={page === key ? 'page' : undefined}>
              <Icon size={17} />
              {t.policy.titles[key]}
            </Link>
          )
        })}
      </div>
      <CookieSettingsButton className="policy-settings" />
    </div>
  )
}
export default async function Page({ params }: Props) {
  const [page] = lookup((await params).policy)
  const { locale, t } = await requestDictionary()
  const title = t.policy.titles[page]
  const revision = page === 'privacy' || page === 'cookies' ? '24 December 2026' : updated
  const date = new Date(revision + ' UTC').toLocaleDateString(dateLocales[locale], {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const doc = policies[page]
  return (
    <>
      <PolicyTitle page={page} />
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
      <main className="policy-layout" id="main-content">
        <Sections page={page} t={t} />
        <article className="panel policy-article">
          <header>
            <p className="policy-date">
              {page === 'contact' ? t.policy.support : t.policy.updated(date)}
            </p>
            <h1>{title}</h1>
            {t.policy.englishOnly && <p className="policy-language">{t.policy.englishOnly}</p>}
            <p lang="en">{doc.intro}</p>
            {page === 'cookies' && <CookieSettingsButton className="primary" />}
            {page === 'contact' && (
              <a className="policy-mail" href={'mailto:' + operator.email}>
                <Mail size={17} />
                {operator.email}
              </a>
            )}
          </header>
          {page === 'contact' && (
            <Suspense fallback={<p>{t.policy.loadingForm}</p>}>
              <ContactForm />
            </Suspense>
          )}
          {doc.sections.length > 4 && (
            <details className="policy-index">
              <summary>{t.policy.onThisPage}</summary>
              {doc.sections.map(([id, title]) => (
                <a key={id} href={'#' + id} lang="en">
                  {title}
                </a>
              ))}
            </details>
          )}
          {doc.sections.map(([id, title, content]) => (
            <section key={id} id={id} lang="en">
              <h2>{title}</h2>
              {content}
            </section>
          ))}
          {page !== 'contact' && (
            <div className="policy-help">
              <Mail size={17} />
              <Link href="/contact">{t.policy.questions}</Link>
            </div>
          )}
        </article>
      </main>
    </>
  )
}
