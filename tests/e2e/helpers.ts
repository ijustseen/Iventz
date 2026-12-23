import { expect, type Locator, type Page } from '@playwright/test'

// The header shows this button only after hydration, so earlier clicks are never lost.
const signInButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: 'Sign in', exact: true })
export const profileButton = (page: Page) =>
  page.getByRole('banner').getByRole('button', { name: 'Your profile' })
export const dialog = (page: Page) => page.getByRole('dialog')
export const toast = (page: Page) => page.locator('.toast')

export async function openAsGuest(page: Page, path = '/') {
  await page.goto(path)
  await expect(signInButton(page)).toBeVisible()
}

export async function signInAsDemo(page: Page, path = '/') {
  await openAsGuest(page, path)
  await signInButton(page).click()
  await dialog(page).getByRole('button', { name: 'Try demo account' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(profileButton(page)).toBeVisible()
}

export async function openTab(page: Page, name: 'Feed' | 'Search' | 'Calendar') {
  const tab = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-current', 'page')
}

export const results = (page: Page) => page.getByRole('region', { name: 'Search results' })
export const going = (scope: Page | Locator, title: string) =>
  scope.getByRole('button', { name: 'Going to ' + title })
export const save = (scope: Page | Locator, title: string) =>
  scope.getByRole('button', { name: 'Save ' + title })

// Sample events are scheduled relative to the current day in Vienna.
export function sampleDay(offset: number) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date())
  const start = new Date(today + 'T00:00:00Z')
  const date = new Date(start.getTime() + offset * 86400000)
  const format = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en-GB', { timeZone: 'UTC', ...options })
  return {
    short: format({ day: 'numeric', month: 'short' }),
    long: format({ weekday: 'short', day: 'numeric', month: 'short' }),
    month: format({ month: 'long', year: 'numeric' }),
    monthsAhead:
      (date.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      date.getUTCMonth() -
      start.getUTCMonth(),
  }
}

const monthHeading = (page: Page) => page.locator('.datebar').getByRole('heading', { level: 2 })

export async function showMonth(page: Page, day: ReturnType<typeof sampleDay>) {
  await expect(monthHeading(page)).toHaveText(sampleDay(0).month)
  for (let i = 0; i < day.monthsAhead; i++)
    await page.getByRole('button', { name: 'Next month' }).click()
  await expect(monthHeading(page)).toHaveText(day.month)
}

export const agenda = (page: Page) => page.locator('.calendar .rail')
export const calendarFilter = (page: Page, name: 'All' | 'Plans' | 'Deadlines' | 'Saved') =>
  page.locator('.calendar > .chips').getByRole('button', { name, exact: true })
