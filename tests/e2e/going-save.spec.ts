import { expect, test } from '@playwright/test'
import {
  dialog,
  going,
  openAsGuest,
  openTab,
  profileButton,
  results,
  save,
  signInAsDemo,
  toast,
} from './helpers'

const hackathon = 'AI Builders Hackathon'

test('guest must sign in to mark Going or Save', async ({ page }) => {
  await openAsGuest(page)
  await going(page, hackathon).click()
  await expect(dialog(page).getByRole('heading', { name: 'Sign in to Iventz' })).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await save(page, hackathon).click()
  await expect(dialog(page).getByRole('heading', { name: 'Sign in to Iventz' })).toBeVisible()
  await expect(going(page, hackathon)).toHaveAttribute('aria-pressed', 'false')
})

test('Going and Save toggle, persist and can be undone', async ({ page }) => {
  await signInAsDemo(page)
  await openTab(page, 'Search')
  await page.getByRole('button', { name: 'Closing soon' }).click()
  const list = results(page)
  await expect(list.getByRole('article')).toHaveCount(2)

  await save(list, hackathon).click()
  await expect(toast(page)).toHaveText('Event saved')
  await expect(save(list, hackathon)).toHaveAttribute('aria-pressed', 'true')

  await going(list, hackathon).click()
  await expect(toast(page)).toHaveText('Added to your calendar')
  await expect(going(list, hackathon)).toHaveAttribute('aria-pressed', 'true')
  await expect(going(list, 'Computer Vision Lab')).toHaveAttribute('aria-pressed', 'false')

  await page.reload()
  await expect(profileButton(page)).toBeVisible()
  await expect(going(page, hackathon)).toHaveAttribute('aria-pressed', 'true')
  await expect(save(page, hackathon)).toHaveAttribute('aria-pressed', 'true')

  await going(page, hackathon).click()
  await expect(toast(page)).toHaveText('Removed from your plans')
  await expect(going(page, hackathon)).toHaveAttribute('aria-pressed', 'false')
  await save(page, hackathon).click()
  await expect(toast(page)).toHaveText('Removed from saved events')
  await expect(save(page, hackathon)).toHaveAttribute('aria-pressed', 'false')
})

test('saved events are listed in the profile', async ({ page }) => {
  await signInAsDemo(page)
  await save(page, 'Pitch & Pizza').click()
  await expect(toast(page)).toHaveText('Event saved')
  await page.goto('/?view=profile&section=saved')
  await expect(page.getByRole('heading', { name: 'Pitch & Pizza' })).toBeVisible()
})
