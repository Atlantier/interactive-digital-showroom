import { expect, test } from '@playwright/test'
import { gotoShowroom, trackRuntimeErrors } from './helpers'

test.use({ launchOptions: { args: ['--disable-webgl'] } })

test('without WebGL, startup enters static mode with navigation and cases accessible', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await gotoShowroom(page)
  await expect(page.locator('header nav a[href="#gallery"]')).toBeVisible()
  await expect(page.locator('[data-graphics-runtime-fallback]')).toBeVisible()
  await expect(page.locator('[data-section-error-fallback]')).toHaveCount(0)
  await expect(page.locator('[data-scene-canvas] canvas')).toHaveCount(0)
  await page.locator('header nav a[href="#gallery"]').click()
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
  await errors.assertClean()
})
