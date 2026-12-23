import { cookies, headers } from 'next/headers'
import { dictionaries, localeCookie, resolveLocale } from '.'

export async function requestLocale() {
  const [jar, list] = await Promise.all([cookies(), headers()])
  return resolveLocale(jar.get(localeCookie)?.value, list.get('accept-language'))
}

export async function requestDictionary() {
  const locale = await requestLocale()
  return { locale, t: dictionaries[locale] }
}
