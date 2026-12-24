import { expect, test } from '@playwright/test'
import { dialog, openAsGuest } from './helpers'

const footer = (page: import('@playwright/test').Page) => page.getByRole('contentinfo')

test('switching to German translates the interface and is remembered', async ({ page }) => {
  await openAsGuest(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  // The language cookie is written only after an explicit choice.
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain('iventz_lang')

  await footer(page).getByRole('button', { name: 'Deutsch' }).click()
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' })
  await expect(nav.getByRole('button', { name: 'Kalender' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page).toHaveTitle('Events in Linz und ganz Österreich | Iventz')
  await expect(footer(page).getByRole('link', { name: 'Datenschutzerklärung' })).toBeVisible()
  // Event titles and notes stay in their original language.
  await expect(page.getByRole('heading', { name: 'Computer Vision Lab' })).toBeVisible()
  await expect(page).toHaveURL('/')

  await nav.getByRole('button', { name: 'Kalender' }).click()
  await expect(dialog(page).getByRole('heading', { name: 'Bei Iventz anmelden' })).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Demo-Konto ausprobieren' }).click()
  await expect(page.getByRole('heading', { name: 'Mein Kalender' })).toBeVisible()
  const month = new Date().toLocaleDateString('de-AT', {
    timeZone: 'Europe/Vienna',
    month: 'long',
    year: 'numeric',
  })
  await expect(page.locator('.datebar').getByRole('heading', { level: 2 })).toHaveText(month)

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mein Kalender' })).toBeVisible()
  const cookie = (await page.context().cookies()).find((c) => c.name === 'iventz_lang')
  expect(cookie?.value).toBe('de')

  await page.goto('/privacy')
  await expect(page.getByRole('heading', { name: 'Datenschutzerklärung', level: 1 })).toBeVisible()
  await expect(page.getByText('derzeit nur auf Englisch verfügbar')).toBeVisible()

  await footer(page).getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test.describe('German browser', () => {
  test.use({ locale: 'de-AT' })

  test('a German browser gets German without storing a cookie', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'Anmelden', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Neueste' })).toBeVisible()
    expect((await page.context().cookies()).map((c) => c.name)).not.toContain('iventz_lang')
    // Canonical links do not depend on the language.
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1)
  })
})

test('a missing event page follows a language switch', async ({ page }) => {
  await page.goto('/events/no-such-event')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await footer(page).getByRole('button', { name: 'Deutsch' }).click()
  await expect(page.getByRole('heading', { name: 'Seite nicht gefunden' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Zurück zu Iventz' })).toBeVisible()
})

test('a page visited before the switch gets its title in the new language', async ({ page }) => {
  await openAsGuest(page)
  await footer(page).getByRole('link', { name: 'Privacy Policy' }).click()
  await expect(page).toHaveTitle(/^Privacy Policy/)
  await page.goBack()
  await footer(page).getByRole('button', { name: 'Deutsch' }).click()
  await footer(page).getByRole('link', { name: 'Datenschutzerklärung' }).click()
  await expect(page.getByRole('heading', { name: 'Datenschutzerklärung', level: 1 })).toBeVisible()
  await expect(page).toHaveTitle(/^Datenschutzerklärung/)
})

test('switching on an event opened from the feed keeps the event open', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('heading', { name: 'Computer Vision Lab' }).click()
  await expect(page).toHaveURL(/\/events\//)
  const url = page.url()
  await footer(page).getByRole('button', { name: 'Deutsch' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page).toHaveURL(url)
  await expect(page).toHaveTitle(/Computer Vision Lab/)
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Wiener Zeit/)
})
