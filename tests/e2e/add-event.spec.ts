import { expect, test } from '@playwright/test'
import { dialog, openAsGuest, signInAsDemo } from './helpers'

const link = 'https://example.org/events/e2e-meetup'
const addEvent = 'Add event'

test('guest must sign in to add an event', async ({ page }) => {
  await openAsGuest(page)
  await page.getByRole('button', { name: addEvent }).click()
  await expect(dialog(page).getByRole('heading', { name: 'Sign in to Iventz' })).toBeVisible()
})

test('demo account saves a submission by link', async ({ page }) => {
  await signInAsDemo(page)
  await page.getByRole('button', { name: addEvent }).click()
  await expect(dialog(page).getByRole('heading', { name: 'Add an event by link' })).toBeVisible()

  const input = dialog(page).getByLabel('Event link')
  const submit = dialog(page).getByRole('button', { name: 'Save demo submission' })
  await input.fill('http://localhost/private')
  await expect(dialog(page).getByText('Use a public HTTPS link')).toBeVisible()
  await expect(submit).toBeDisabled()

  await input.fill(link)
  await dialog(page).getByLabel('Why share this event?').fill('Anyone want to join me?')
  await submit.click()
  await expect(dialog(page).getByRole('heading', { name: 'In review' })).toBeVisible()
  await expect(
    dialog(page).getByText('Saved in this browser only. The demo does not publish events.'),
  ).toBeVisible()

  await dialog(page).getByRole('button', { name: 'Back to submissions' }).click()
  const submission = dialog(page).getByRole('button', { name: link })
  await expect(submission).toContainText('In review')

  // The same link is not submitted twice.
  await input.fill(link)
  await expect(dialog(page).getByRole('button', { name: /View submission/ })).toBeVisible()
  await expect(submit).toBeHidden()

  await page.reload()
  await page.getByRole('button', { name: addEvent }).click()
  await expect(dialog(page).getByRole('button', { name: link })).toBeVisible()
})
