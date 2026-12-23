import { expect, test } from '@playwright/test'
import {
  agenda,
  calendarFilter,
  going,
  openTab,
  sampleDay,
  save,
  showMonth,
  signInAsDemo,
  toast,
} from './helpers'

const hackathon = 'AI Builders Hackathon'

test('empty calendar leads back to search', async ({ page }) => {
  await signInAsDemo(page)
  await openTab(page, 'Calendar')
  await expect(agenda(page).getByText('No plans for these dates')).toBeVisible()
  await agenda(page).getByRole('button', { name: 'Find an event' }).click()
  await expect(page.getByRole('heading', { name: 'Search events' })).toBeVisible()
})

test('Going adds the event day and its application deadline', async ({ page }) => {
  const deadline = sampleDay(2)
  const event = sampleDay(34)
  await signInAsDemo(page)
  await going(page, hackathon).click()
  await expect(toast(page)).toHaveText('Added to your calendar')
  await openTab(page, 'Calendar')

  await showMonth(page, deadline)
  const due = agenda(page).getByRole('button', { name: `${deadline.short} · 23:59 · Apply by` })
  await expect(due).toContainText(hackathon)
  await calendarFilter(page, 'Plans').click()
  await expect(due).toBeHidden()
  await calendarFilter(page, 'Deadlines').click()
  await expect(due).toBeVisible()
  await calendarFilter(page, 'All').click()

  await page.getByRole('button', { name: 'Today' }).click()
  await showMonth(page, event)
  const plan = agenda(page).getByRole('button', { name: `${event.short} · 09:00 · Going` })
  await expect(plan).toContainText(hackathon)

  await page.locator('.calendar .days').getByRole('button', { name: event.long }).click()
  await expect(agenda(page).getByRole('heading', { level: 3 })).toHaveText(event.long)
  await expect(plan).toBeVisible()
  await agenda(page).getByRole('button', { name: 'Full month' }).click()
  await expect(agenda(page).getByRole('heading', { level: 3 })).toHaveText('This month')

  await plan.click()
  await expect(page.getByRole('heading', { name: hackathon, level: 1 })).toBeVisible()
  await expect(going(page, hackathon)).toHaveAttribute('aria-pressed', 'true')
})

test('saved events appear only under Saved', async ({ page }) => {
  const day = sampleDay(4)
  await signInAsDemo(page)
  await save(page, 'Pitch & Pizza').click()
  await expect(toast(page)).toHaveText('Event saved')
  await openTab(page, 'Calendar')
  await showMonth(page, day)
  const saved = agenda(page).getByRole('button', { name: `${day.short} · 18:30 · Saved` })
  await expect(agenda(page).getByText('No plans for these dates')).toBeVisible()
  await calendarFilter(page, 'Saved').click()
  await expect(saved).toContainText('Pitch & Pizza')
})

test('overlapping plans are flagged', async ({ page }) => {
  const day = sampleDay(2)
  await signInAsDemo(page)
  await going(page, 'Computer Vision Lab').click()
  await expect(toast(page)).toHaveText('Added to your calendar')
  await going(page, 'Open Source Night').click()
  await expect(toast(page)).toHaveText('Added · Overlaps another event')

  await page.goto('/?view=calendar')
  await showMonth(page, day)
  await calendarFilter(page, 'Plans').click()
  const plans = agenda(page).getByRole('button', { name: `${day.short} ·` })
  await expect(plans).toHaveCount(2)
  await expect(plans.filter({ hasText: 'Overlaps another event' })).toHaveCount(2)
})
