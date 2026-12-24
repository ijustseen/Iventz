import { expect, test, type Page } from '@playwright/test'
import { dialog, openAsGuest, openTab } from './helpers'

const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
test.skip(!id, 'Run with NEXT_PUBLIC_GA_MEASUREMENT_ID=G-TEST000001')

function commands(page: Page) {
  return page.evaluate(() =>
    ((window as Window & { dataLayer?: IArguments[] }).dataLayer ?? []).map((args) =>
      Array.from(args),
    ),
  )
}
async function views(page: Page) {
  return (await commands(page)).filter(([kind, name]) => kind === 'event' && name === 'page_view')
}

test('GA4 requires its own opt-in, sanitises SPA views and stops on withdrawal', async ({
  page,
  baseURL,
}) => {
  const scripts: string[] = []
  await page.route('https://www.googletagmanager.com/**', (route) => {
    scripts.push(route.request().url())
    return route.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await page.context().addCookies([
    {
      name: 'iventz_choice',
      value: 'v2.preferences.1.' + (Math.floor(Date.now() / 1000) + 3600),
      url: baseURL!,
    },
  ])
  await openAsGuest(page, '/?utm_source=private')
  const notice = page.locator('.cookie-notice')
  await expect(notice).toContainText('Google Analytics')
  await notice.getByRole('button', { name: 'Essential only' }).click()
  await openTab(page, 'Search')
  const settings = page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings' })
  await settings.click()
  const statistics = dialog(page).getByRole('checkbox', { name: 'Google Analytics' })
  await expect(statistics).not.toBeChecked()
  await statistics.check()
  expect(scripts).toEqual([])
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  await expect.poll(() => views(page)).toHaveLength(1)
  expect(scripts).toEqual(['https://www.googletagmanager.com/gtag/js?id=' + id])
  const queue = await commands(page)
  expect(queue[0]).toEqual([
    'consent',
    'default',
    {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    },
  ])
  expect(queue[2]).toEqual([
    'config',
    id,
    expect.objectContaining({
      send_page_view: false,
      cookie_update: false,
      allow_google_signals: false,
    }),
  ])
  expect((await views(page))[0][2]).toMatchObject({ page_location: baseURL + '/?view=search' })
  await openTab(page, 'Feed')
  await expect.poll(() => views(page)).toHaveLength(2)
  expect(JSON.stringify(await commands(page))).not.toContain('private')
  const names = ['_ga', '_ga_' + id!.slice(2)]
  await page.context().addCookies(names.map((name) => ({ name, value: 'fake', url: baseURL! })))
  await settings.click()
  await expect(statistics).toBeChecked()
  await dialog(page).getByRole('button', { name: 'Essential only' }).click()
  expect((await page.context().cookies()).filter((c) => names.includes(c.name))).toHaveLength(0)
  await openTab(page, 'Search')
  expect(await views(page)).toHaveLength(2)
  await page.reload()
  await expect(settings).toBeVisible()
  expect(scripts).toHaveLength(1)
})

test('a delayed Google script cannot start measurement after withdrawal', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('https://www.googletagmanager.com/**', async (route) => {
    await pending
    await route.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await openAsGuest(page)
  const requested = page.waitForRequest('https://www.googletagmanager.com/**')
  await page.getByRole('button', { name: 'Allow all' }).click()
  await requested
  // The real tag must see the opt-out from automatic views as soon as it executes.
  expect((await commands(page))[2]).toEqual([
    'config',
    id,
    expect.objectContaining({ send_page_view: false }),
  ])
  expect(await views(page)).toEqual([])
  await page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings' }).click()
  await dialog(page).getByRole('button', { name: 'Essential only' }).click()
  const finished = page.waitForResponse('https://www.googletagmanager.com/**')
  release()
  await finished
  await openTab(page, 'Search')
  expect(await commands(page)).toEqual([])
  await page.getByRole('contentinfo').getByRole('button', { name: 'Cookie settings' }).click()
  await dialog(page).getByRole('checkbox', { name: 'Google Analytics' }).check()
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  await expect.poll(() => views(page)).toHaveLength(1)
  expect((await commands(page))[2][0]).toBe('config')
})
