import { expect, test } from '@playwright/test'
import { openAsGuest, openTab, results } from './helpers'

test('shared date links preserve the topic and load the full search when leaving', async ({
  page,
}) => {
  await openAsGuest(page)
  const lab = page.locator('a.feature[href*="computer-vision-lab"]')
  const first = await lab.getAttribute('href')
  await openAsGuest(page, first + '?from=topic%2Fai')
  const dates = page.locator('.session-links a')
  await expect(dates).toHaveCount(2)
  await dates.nth(1).click()
  await expect(dates.nth(1)).toHaveAttribute('aria-current', 'page')
  await page.locator('button.back').click()
  await expect(page).toHaveURL(/\/events\/topic\/ai$/)
  await expect(results(page)).toContainText('AI Builders Hackathon')
  await openAsGuest(page, first!)
  await openTab(page, 'Search')
  await expect(results(page)).toContainText('Pitch & Pizza')
})
