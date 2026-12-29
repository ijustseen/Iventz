import { expect, test, type Page } from '@playwright/test'
import { dialog, openAsGuest, signInAsDemo, save, profileButton, toast } from './helpers'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
const view = (page: Page, title: string) =>
  page
    .locator('article.post')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) })

test('owner previews and updates a post with the same link identity', async ({ page }) => {
  await signInAsDemo(page, '/?view=profile')
  await expect(page.getByRole('link', { name: /Moderation/ })).toHaveCount(0)
  const lab = view(page, 'Robotics Open Lab')
  await lab.getByRole('button', { name: 'Edit post' }).click()
  await dialog(page).getByLabel('Your note').fill('Meet in front of the main entrance.')
  await dialog(page).getByLabel('Venue').fill('JKU Lab 2')
  await click(page, 'Review changes')
  await expect(dialog(page).locator('ins')).toHaveText([
    'Meet in front of the main entrance.',
    'JKU Lab 2',
  ])
  await click(page, 'Back')
  await expect(dialog(page).getByLabel('Venue')).toHaveValue('JKU Lab 2')
  await click(page, 'Review changes')
  await click(page, 'Publish changes')
  await expect(lab).toContainText('Meet in front of the main entrance.')
  await expect(lab).toContainText('Edited')
  await page.reload()
  await expect(lab).toContainText('JKU Lab 2')
})

test('only authors can delete, with explicit confirmation and persistent cleanup', async ({
  page,
}) => {
  const title = 'Robotics Open Lab'
  await page.setViewportSize({ width: 320, height: 780 })
  await openAsGuest(page)
  await expect(button(page, 'Delete post')).toHaveCount(0)
  await signInAsDemo(page)
  await expect(button(page, 'Delete post')).toHaveCount(1)
  await expect(
    view(page, 'Computer Vision Lab').getByRole('button', { name: 'Delete post' }),
  ).toHaveCount(0)
  const post = view(page, title)
  await save(post, title).click()
  await expect(save(post, title)).toHaveAttribute('aria-pressed', 'true')
  await post.getByRole('button', { name: 'Delete post' }).click()
  await expect(dialog(page)).toContainText(title)
  await expect(dialog(page)).toContainText('all dates')
  await click(page, 'Cancel')
  await expect(post).toBeVisible()
  await profileButton(page).click()
  await post.getByRole('button', { name: 'Delete post' }).click()
  await expect(dialog(page)).toBeVisible()
  expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog(page).getByRole('button', { name: 'Delete post' }).click()
  await expect(toast(page)).toContainText('Post deleted')
  await expect(page.getByRole('heading', { name: 'Share your first event' })).toBeVisible()
  await click(page, 'Saved')
  await expect(page.getByRole('heading', { name: 'No saved events yet' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'No saved events yet' })).toBeVisible()
  await page.getByRole('button', { name: 'Feed', exact: true }).click()
  await expect(post).toHaveCount(0)
  await expect(view(page, 'Computer Vision Lab')).toBeVisible()
})

test('deleting from a shared post URL returns to a working feed', async ({ page }) => {
  await signInAsDemo(page)
  const post = view(page, 'Robotics Open Lab')
  const href = await post.locator('a.feature').getAttribute('href')
  await page.goto(href!)
  await post.getByRole('button', { name: 'Delete post' }).click()
  await dialog(page).getByRole('button', { name: 'Delete post' }).click()
  await expect(page).toHaveURL('/')
  await expect(profileButton(page)).toBeVisible()
  await expect(view(page, 'Computer Vision Lab')).toBeVisible()
  await expect(post).toHaveCount(0)
})

test('members can suggest corrections without replacing the public original', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await openAsGuest(page)
  const lab = view(page, 'Computer Vision Lab')
  await lab.getByRole('button', { name: 'Suggest an edit' }).click()
  await click(page, 'Try demo account')
  await expect(profileButton(page)).toBeVisible()
  await lab.getByRole('button', { name: 'Suggest an edit' }).click()
  await expect(dialog(page).getByLabel('Your note')).toHaveCount(0)
  await dialog(page).getByLabel('Venue').fill('Lecture Hall 3')
  await dialog(page).getByLabel('How did you verify this?').fill('The club confirmed the room.')
  expect(await dialog(page).evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
  await click(page, 'Review changes')
  await click(page, 'Send suggestion')
  await expect(toast(page)).toContainText('Suggestion saved in this demo only')
  await expect(lab).not.toContainText('Lecture Hall 3')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('deadline reminders persist read state, link to the right session and disappear on unsave', async ({
  page,
}) => {
  await signInAsDemo(page)
  await save(page, 'Computer Vision Lab').click()
  await expect(page.locator('.bell-count')).toHaveText('1')
  await click(page, 'Notifications')
  await expect(dialog(page)).toContainText('Deadline approaching')
  await click(page, 'Mark all as read')
  await expect(page.locator('.bell-count')).toHaveCount(0)
  await page.reload()
  await click(page, 'Notifications')
  await expect(dialog(page)).toContainText('Computer Vision Lab')
  await expect(button(page, 'Mark all as read')).toHaveCount(0)
  await dialog(page)
    .getByRole('link', { name: /Computer Vision Lab/ })
    .click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Computer Vision Lab')
  await save(page, 'Computer Vision Lab').click()
  await click(page, 'Notifications')
  await expect(dialog(page)).toContainText('You’re all caught up')
})

test('avatar and cover can be removed independently, including the default landscape', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 780 })
  await signInAsDemo(page, '/?view=profile')
  await click(page, 'Edit profile')
  for (const label of ['Add profile photo', 'Add cover']) {
    const file = page.waitForEvent('filechooser')
    await click(page, label)
    await (
      await file
    ).setFiles({
      name: 'small.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64',
      ),
    })
    await click(page, 'Use photo')
  }
  await click(page, 'Save changes')
  const header = page.locator('.profile-header')
  await expect(header.locator('img')).toHaveCount(2)
  await click(page, 'Edit profile')
  await click(page, 'Remove avatar')
  await click(page, 'Save changes')
  await expect(header.locator('img')).toHaveCount(1)
  await click(page, 'Edit profile')
  await click(page, 'Remove cover')
  await click(page, 'Save changes')
  await expect(header.locator('.profile-banner')).toHaveCount(0)
  await page.reload()
  await expect(header).toBeVisible()
  await expect(header.locator('.profile-banner')).toHaveCount(0)
  await click(page, 'Edit profile')
  await click(page, 'Use default cover')
  await click(page, 'Save changes')
  await expect(header.locator('svg.profile-banner')).toBeVisible()
})

test('the main domain never shows moderation data to guests or demo accounts', async ({ page }) => {
  for (const signedIn of [false, true]) {
    if (signedIn) await signInAsDemo(page)
    const response = await page.goto('/admin')
    expect(response?.status()).toBe(200)
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/)
    await expect(page.getByText('Moderation is unavailable in preview mode.')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Moderation sections' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Suggested edits' })).toHaveCount(0)
    await expect(page.locator('.report-card, .review-card')).toHaveCount(0)
    await expect(page.getByText('Back to events')).toHaveAttribute('href', '/')
  }
})
