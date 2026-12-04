import { expect, test } from '@playwright/test'
import { gotoShowroom } from './helpers'

test.use({ launchOptions: { args: ['--disable-webgl'] } })

test('without WebGL, static recovery keeps navigation and gallery cases accessible', async ({ page }) => {
  await gotoShowroom(page)
  await expect(page.locator('header nav a[href="#gallery"]')).toBeVisible()
  await page.getByRole('button', { name: 'Disable 3D and continue', exact: true }).click()
  await expect(page.locator('[data-graphics-runtime-fallback]')).toBeVisible()
  await expect(page.locator('[data-scene-canvas] canvas')).toHaveCount(0)
  await page.locator('header nav a[href="#gallery"]').click()
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
})
