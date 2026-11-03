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
