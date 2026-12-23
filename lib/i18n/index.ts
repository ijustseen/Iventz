import de from './de'
import en, { type Dictionary } from './en'

export type { Dictionary }
export const locales = ['en', 'de'] as const
export type Locale = (typeof locales)[number]
export const defaultLocale: Locale = 'en'
export const dictionaries: Record<Locale, Dictionary> = { en, de }
export const localeNames: Record<Locale, string> = { en: 'English', de: 'Deutsch' }
// Dates follow Austrian conventions in German, for example "Jänner".
export const dateLocales: Record<Locale, string> = { en: 'en-GB', de: 'de-AT' }

// Set only when a visitor picks a language. Without it the browser language decides.
export const localeCookie = 'iventz_lang'
export const localeMaxAge = 180 * 24 * 60 * 60

export const isLocale = (value: unknown): value is Locale => locales.includes(value as Locale)

// The first supported language of an Accept-Language header, by its quality values.
export function preferredLocale(header: string | null | undefined): Locale {
  const ranked = (header ?? '')
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/i.exec(p)?.[1]).find(Boolean)
      const quality = q === undefined ? 1 : Number(q)
      return { language: tag.trim().toLowerCase().split('-')[0], quality, index }
    })
    .filter((item) => item.quality > 0 && isLocale(item.language))
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
  return (ranked[0]?.language as Locale | undefined) ?? defaultLocale
}

export function resolveLocale(cookie: string | undefined, header?: string | null): Locale {
  return isLocale(cookie) ? cookie : preferredLocale(header)
}

// Topics are stored in English. Names a community adds itself are shown as written.
export function topicName(topic: string, t: Dictionary) {
  return topic === 'All'
    ? t.common.all
    : Object.hasOwn(t.topics, topic)
      ? t.topics[topic as keyof Dictionary['topics']]
      : topic
}
