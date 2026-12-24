import { expect, test, type Page } from '@playwright/test'
import { dialog, openAsGuest, openTab, signInAsDemo, profileButton } from './helpers'

const main = (page: Page) => page.getByRole('main')
const settings = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Settings' })
const section = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true })
const button = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true })

test('settings use a device theme and save feed order only after consent', async ({ page }) => {
  await openAsGuest(page)
  await settings(page).click()
  await expect(page).toHaveURL('/settings')
  await expect(page).toHaveTitle('Settings · Iventz')
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
  const root = page.locator('html')
  await expect(button(page, 'System')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Dark').click()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await button(page, 'System').click()
  await expect(root).toHaveAttribute('data-theme', 'system')
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain('iventz_theme')
  await button(page, 'Cookie settings').click()
  await dialog(page).getByRole('checkbox', { name: 'Remember feed order' }).check()
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  await button(page, 'Latest').click()
  await expect(button(page, 'Latest')).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Back to feed' }).click()
  await expect(button(page, 'Latest')).toHaveAttribute('aria-pressed', 'true')
  await settings(page).click()
  await section(page, 'Privacy & data').click()
  await button(page, 'Cookie settings').click()
  await dialog(page).getByRole('button', { name: 'Essential only' }).click()
  await expect(main(page).locator('.settings-consent')).toContainText('Off')
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain('iventz_feed')
})

test('members can edit their profile and sign out from account settings', async ({ page }) => {
  await signInAsDemo(page)
  await profileButton(page).click()
  await section(page, 'Settings').click()
  await expect(page).toHaveURL('/settings?section=account')
  await button(page, 'Edit profile').click()
  await dialog(page).getByLabel('Public name').fill('Taylor')
  await dialog(page).getByRole('button', { name: 'AI', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Save changes' }).click()
  await expect(dialog(page)).toBeHidden()
  await page.reload()
  await expect(main(page).getByText('Taylor')).toBeVisible()
  await expect(main(page).locator('.profile-topics')).toHaveText('AI')
  await button(page, 'Sign out').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await expect(main(page).getByText('Taylor')).toHaveCount(0)
})

test('mobile settings are localized and stay within the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await openAsGuest(page)
  await settings(page).click()
  await button(page, 'Deutsch').click()
  await expect(page).toHaveTitle('Einstellungen · Iventz')
  await expect(main(page).getByRole('heading', { name: 'Erscheinungsbild' })).toBeVisible()
  for (const name of ['Darstellung', 'Konto', 'Datenschutz & Daten']) {
    await section(page, name).click()
    await expect(section(page, name)).toHaveAttribute('aria-current', 'page')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
})

test('feed, search, detail and share show the same art for a post', async ({ page }) => {
  await openAsGuest(page)
  const posters = page.locator('.feature .cover svg')
  const pictures = await posters.evaluateAll((nodes) => nodes.map((el) => el.innerHTML))
  expect(pictures.length).toBeGreaterThan(1)
  expect(new Set(pictures).size).toBe(pictures.length)
  const lab = page.locator('a.feature[href*="computer-vision-lab"]').first()
  const url = await lab.getAttribute('href')
  const art = await lab.locator('.cover svg').innerHTML()
  await openTab(page, 'Search')
  expect(
    await page.locator('a.result-open[href*="computer-vision-lab"] .cover svg').first().innerHTML(),
  ).toBe(art)
  await openAsGuest(page, url!)
  expect(await page.locator('.feature .cover svg').first().innerHTML()).toBe(art)
  await page.locator('.share-post').first().click()
  expect(await page.locator('.share-preview .cover svg').innerHTML()).toBe(art)
})

test('privacy settings update consent live and keep GA4 off the settings page', async ({
  page,
}) => {
  const scripts: string[] = []
  await page.route(
    /(googletagmanager\.com\/gtag\/js|\/_vercel\/(insights|speed-insights)\/)/,
    (route) => {
      scripts.push(route.request().url())
      return route.fulfill({ contentType: 'application/javascript', body: '' })
    },
  )
  await openAsGuest(page)
  await settings(page).click()
  await section(page, 'Privacy & data').click()
  const provider = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
    ? 'Google Analytics'
    : 'Anonymous statistics'
  const status = main(page).locator('.settings-consent div').filter({ hasText: provider })
  await expect(status).toContainText('Off')
  await button(page, 'Cookie settings').click()
  await dialog(page).getByRole('checkbox', { name: provider }).check()
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  await expect(status).toContainText('On')
  if (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) expect(scripts).toEqual([])
  await button(page, 'Cookie settings').click()
  await dialog(page).getByRole('button', { name: 'Essential only' }).click()
  await expect(status).toContainText('Off')
})
