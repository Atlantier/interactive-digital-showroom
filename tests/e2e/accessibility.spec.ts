import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import {
  gotoShowroom,
  openPrismDarkroom,
} from './helpers'

async function expectNoAccessibilityViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations).toEqual([])
}

test.describe('@a11y accessibility gate', () => {
  test('home has no accessibility violations', async ({ page }) => {
    await gotoShowroom(page)
    await expectNoAccessibilityViolations(page)
  })

  test('gallery has no accessibility violations', async ({ page }) => {
    await gotoShowroom(page)
    await page.locator('header nav a[href="#gallery"]').click()
    await page.locator('[data-gallery-section]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(250)
    await expectNoAccessibilityViolations(page)
  })

  test('announced light show tour has no accessibility violations', async ({
    page,
  }) => {
    await gotoShowroom(page)
    await page.locator('header nav a[href="#gallery"]').click()
    await page.locator('[data-gallery-section]').scrollIntoViewIfNeeded()
    await page.locator('[data-gallery-tour-toggle]').click()
    await expect(
      page.locator('[data-optical-tour-announcer]'),
    ).toContainText('Light show chapter 1 of 8')
    await expectNoAccessibilityViolations(page)
  })

  test('static recovery mode has no accessibility violations', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem(
        'node01:graphics-runtime-disabled',
        JSON.stringify({
          disabled: true,
          reason: 'context-loss',
        }),
      )
    })
    await gotoShowroom(page)
    await expect(
      page.locator('[data-graphics-runtime-fallback]'),
    ).toBeVisible()
    await expectNoAccessibilityViolations(page)
  })

  test('darkroom and Cinema Clean View have no accessibility violations', async ({
    page,
  }) => {
    await gotoShowroom(page)
    const { dialog } = await openPrismDarkroom(page)
    const caseStudy = page.locator(
      '[data-exhibit-case-study="prism-caustics"]',
    )
    await caseStudy.locator('summary').click()
    await expect(
      caseStudy.locator('[data-case-study-section="outcome"]'),
    ).toBeVisible()
    await expectNoAccessibilityViolations(page)

    await page.keyboard.press('h')
    await expect(dialog).toHaveAttribute(
      'data-darkroom-clean-view',
      'true',
    )
    await expectNoAccessibilityViolations(page)
  })
})


test('@a11y static technical case dialog has no accessibility violations', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('node01:graphics-runtime-disabled', JSON.stringify({ disabled: true, reason: 'manual' })))
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-open-case-study="prism-caustics"]')
  await trigger.scrollIntoViewIfNeeded(); await trigger.click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
  await expectNoAccessibilityViolations(page)
})

test('@a11y mobile parameter and case panels have no accessibility violations', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await gotoShowroom(page); await openPrismDarkroom(page)
  await expectNoAccessibilityViolations(page)
  await page.locator('[data-darkroom-tab-button="case"]').click()
  await expect(page.locator('[data-darkroom-case-panel] [data-case-study-section="objective"]')).toBeVisible()
  await expectNoAccessibilityViolations(page)
})

test('@a11y graph recovery remains a keyboard accessible dialog', async ({ page }) => {
  await gotoShowroom(page); await openPrismDarkroom(page)
  await page.locator('[data-gallery-shared-canvas] canvas').evaluate((canvas) => canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })))
  const disable = page.locator('[data-webgl-context-disable]')
  await expect(disable).toBeVisible()
  await disable.focus(); await expect(disable).toBeFocused()
  await expectNoAccessibilityViolations(page)
})
