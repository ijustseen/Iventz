import { expect, test, type Page } from '@playwright/test'
import {
  agenda,
  dialog,
  going,
  openAsGuest,
  openTab,
  results,
  sampleDay,
  showMonth,
  signInAsDemo,
} from './helpers'

const location = (page: Page) => page.getByRole('combobox', { name: 'Location' })
const feed = (page: Page) => page.getByRole('region', { name: 'Community events' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('a guest can filter the feed, return from a detail and change location in search', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await openAsGuest(page)
  await expect(location(page)).toHaveValue('All')
  await location(page).selectOption('Vienna')
  await expect(feed(page).getByRole('article')).toHaveCount(1)
  await expect(feed(page)).toContainText('AI Builders Hackathon')
  await feed(page).locator('a.feature').click()
  await page.locator('button.back').click()
  await expect(location(page)).toHaveValue('Vienna')
  await openTab(page, 'Search')
  await expect(results(page).getByRole('article')).toHaveCount(1)
  await location(page).selectOption('Online')
  await expect(results(page)).toContainText('Open Source Night')
  await openTab(page, 'Feed')
  await expect(location(page)).toHaveValue('Online')
  await page.reload()
  await expect(feed(page).getByRole('article')).toHaveCount(1)
  await expect(feed(page)).toContainText('Open Source Night')
  await location(page).selectOption('All')
  await expect(feed(page).getByRole('article')).toHaveCount(6)
  await page.goBack()
  await expect(location(page)).toHaveValue('Online')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('empty cities can be cleared and public city lists have an escape route', async ({ page }) => {
  await openAsGuest(page, '/?city=Paris')
  await expect(feed(page)).toContainText('No events found')
  await button(page, 'Clear filters').click()
  await expect(location(page)).toHaveValue('All')
  await page.locator('a[href="/events/in/linz"]').click()
  await expect(location(page)).toHaveValue('Linz')
  await expect(results(page).getByRole('article')).toHaveCount(4)
  await location(page).selectOption('Vienna')
  await expect(results(page).getByRole('article')).toHaveCount(1)
  await button(page, 'Clear filters').click()
  await expect(results(page).getByRole('article')).toHaveCount(6)
})

test('interests, ranking explanations and the snapshot of plans are private and reversible', async ({
  page,
}) => {
  await signInAsDemo(page)
  await button(page, 'Choose interests').click()
  await expect(dialog(page).getByRole('button', { name: 'Tech', exact: true })).toHaveCount(0)
  await button(page, 'Music').click()
  await button(page, 'Save changes').click()
  const first = feed(page).getByRole('article').first()
  await expect(first).toContainText('Matches your interest in Music')
  await expect(first).toContainText('Sound Garden')
  await going(first, 'Sound Garden').click()
  await expect(going(first, 'Sound Garden')).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toContainText('Sound Garden')
  await button(page, 'Latest').click()
  await expect(first).toContainText('AI Builders Hackathon')
  await expect(page.locator('.feed-reason')).toHaveCount(0)
  await button(page, 'For you').click()
  await expect(first).not.toContainText('Sound Garden')
  await first.locator('a.feature').click()
  await expect(page.locator('button.back')).toBeVisible()
  await expect(page.locator('.feed-reason')).toHaveCount(0)
  await page.locator('button.back').click()
  await button(page, 'Tune feed').click()
  await button(page, 'Clear all interests').click()
  await button(page, 'Save changes').click()
  await expect(button(page, 'Discover')).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toContainText('Computer Vision Lab')
  await expect(page.locator('.feed-reason')).toHaveCount(0)
  await location(page).selectOption('Vienna')
  await openTab(page, 'Calendar')
  await showMonth(page, sampleDay(6))
  await expect(agenda(page)).toContainText('Sound Garden')
})
