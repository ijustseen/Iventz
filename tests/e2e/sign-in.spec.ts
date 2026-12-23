import { expect, test } from '@playwright/test'
import { dialog, openAsGuest, openTab, profileButton, signInAsDemo } from './helpers'

test('guest is asked to sign in before opening the calendar', async ({ page }) => {
  await openAsGuest(page)
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Calendar' })
    .click()
  await expect(dialog(page).getByRole('heading', { name: 'Sign in to Iventz' })).toBeVisible()
  await dialog(page).getByRole('button', { name: 'Continue browsing' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('Sign in to view your plans and deadlines.')).toBeVisible()
})

test('demo account signs in, survives a reload and signs out', async ({ page }) => {
  await signInAsDemo(page)
  await openTab(page, 'Calendar')
  await expect(page.getByRole('heading', { name: 'My calendar' })).toBeVisible()

  await page.reload()
  await expect(profileButton(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'My calendar' })).toBeVisible()

  await profileButton(page).click()
  await expect(page.getByRole('heading', { name: 'Alex', level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true }),
  ).toBeVisible()
  await expect(page).toHaveURL('/')
})
