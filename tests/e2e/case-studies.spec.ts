import { expect, test } from '@playwright/test'
import {
  expectNoHorizontalOverflow,
  gotoShowroom,
  openPrismDarkroom,
  sceneReadyTimeout,
  trackRuntimeErrors,
} from './helpers'

test('opens a complete technical case file', async ({
  page,
}) => {
  test.setTimeout(sceneReadyTimeout + 45_000)
  const errors = trackRuntimeErrors(page)
  await gotoShowroom(page)
  await openPrismDarkroom(page)

  const caseStudy = page.locator(
    '[data-exhibit-case-study="prism-caustics"]',
  )
  await expect(caseStudy).toBeVisible()
  await caseStudy.locator('summary').click()
  await expect(caseStudy).toHaveAttribute('open', '')

  for (const section of [
    'objective',
    'system',
    'challenge',
    'outcome',
    'metrics',
    'stack',
  ]) {
    await expect(
      caseStudy.locator(
        `[data-case-study-section="${section}"]`,
      ),
    ).toBeVisible()
  }

  await expect(
    caseStudy.locator(
      '[data-case-study-section="metrics"] > div > div',
    ),
  ).toHaveCount(3)
  await expect(
    caseStudy.locator(
      '[data-case-study-section="stack"] > div > span',
    ),
  ).toHaveCount(4)

  await errors.assertClean()
})

test('keeps the case file readable on mobile', async ({ page }) => {
  test.setTimeout(90_000)
  const errors = trackRuntimeErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoShowroom(page)
  await openPrismDarkroom(page)

  const caseStudy = page.locator(
    '[data-exhibit-case-study="prism-caustics"]',
  )
  await caseStudy.scrollIntoViewIfNeeded()
  await caseStudy.locator('summary').click()
  await expect(
    caseStudy.locator('[data-case-study-section="objective"]'),
  ).toBeVisible()
  await expect(
    caseStudy.locator('[data-case-study-section="outcome"]'),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await errors.assertClean()
})

test('localizes case controls, parameter names and simulated readings', async ({ page }) => {
  test.setTimeout(sceneReadyTimeout + 45_000)
  await gotoShowroom(page)
  await page.locator('[data-language-option="zh"]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await page.locator('header nav a[href="#gallery"]').click()
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  const close = page.getByRole('button', { name: '关闭面板', exact: true })
  await expect(close).toBeVisible()
  await close.click()
  const { dialog } = await openPrismDarkroom(page)
  await expect(dialog.getByRole('button', { name: '重置基准折射率' })).toBeVisible()
  await expect(dialog.getByRole('slider', { name: '基准折射率', exact: true })).toBeVisible()
  await expect(dialog.getByText('模拟光子通量', { exact: true })).toBeVisible()
})
