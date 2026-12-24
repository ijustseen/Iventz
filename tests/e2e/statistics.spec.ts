import { expect, test } from '@playwright/test'
import { dialog, openAsGuest } from './helpers'

test('statistics scripts require consent on this device and respect withdrawal', async ({
  page,
}) => {
  const scripts: string[] = []
  // No measurement code runs and no test traffic reaches an analytics provider.
  await page.route('**/_vercel/**', async (route) => {
    scripts.push(new URL(route.request().url()).pathname)
    await route.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await openAsGuest(page)
  await page.getByRole('button', { name: 'Essential only' }).click()
  await openAsGuest(page)
  expect(scripts).toEqual([])
  const settings = page.getByRole('button', { name: 'Cookie settings', exact: true })
  await settings.click()
  const statistics = dialog(page).getByRole('checkbox', { name: 'Anonymous statistics' })
  await expect(statistics).not.toBeChecked()
  await statistics.check()
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  const views = '/_vercel/insights/script.js'
  const speed = '/_vercel/speed-insights/script.js'
  await expect.poll(() => [...scripts]).toEqual([views])
  scripts.length = 0
  await openAsGuest(page)
  await expect.poll(() => [...scripts].sort()).toEqual([views, speed])
  await settings.click()
  await expect(statistics).toBeChecked()
  await statistics.uncheck()
  await dialog(page).getByRole('button', { name: 'Save choices' }).click()
  scripts.length = 0
  await openAsGuest(page)
  await settings.click()
  await expect(statistics).not.toBeChecked()
  expect(scripts).toEqual([])
})
