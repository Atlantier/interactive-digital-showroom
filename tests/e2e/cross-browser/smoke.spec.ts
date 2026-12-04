import { expect, test } from '@playwright/test'
import {
  expectNoHorizontalOverflow,
  gotoShowroom,
  trackRuntimeErrors,
} from '../helpers'

test('loads and opens the command palette', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await gotoShowroom(page)
  await expectNoHorizontalOverflow(page)

  await page.keyboard.press('Control+k')
  const palette = page.locator('[data-command-palette]')
  await expect(palette).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Search commands' }),
  ).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(palette).toHaveCount(0)
  await errors.assertClean()
})

test('keeps the mobile home page within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoShowroom(page)
  await expectNoHorizontalOverflow(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('can tab into overflowing terminal output and resume following it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./#works')
  const output = page.getByRole('region', { name: 'Terminal command output' })
  const follow = page.getByRole('button', { name: 'Follow latest terminal output' })
  const terminal = output.locator('..')
  const input = terminal.locator('input')
  for (let index = 0; index < 8; index += 1) {
    await input.fill('matrix')
    await input.press('Enter')
  }
  const distanceFromBottom = () => output.evaluate(
    (element) => element.scrollHeight - element.clientHeight - element.scrollTop,
  )
  await expect.poll(() => output.evaluate((element) => element.scrollHeight - element.clientHeight))
    .toBeGreaterThan(0)
  await expect.poll(distanceFromBottom).toBeLessThan(4)
  await follow.focus()
  await page.keyboard.press('Tab')
  await expect(output).toBeFocused()
  await expect(follow).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('PageUp')
  await expect.poll(distanceFromBottom).toBeGreaterThan(4)
  await follow.click()
  await expect(follow).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(distanceFromBottom).toBeLessThan(4)
})

test('publishes the built revision under the Pages path', async ({ page, request }) => {
  test.skip(process.env.SHOWROOM_E2E_PRODUCTION !== '1', 'Production artifact check')
  await gotoShowroom(page)
  expect(new URL(page.url()).pathname).toBe('/interactive-digital-showroom/')
  const response = await request.get('./version.json')
  expect(response.ok()).toBe(true)
  const revision = await response.json()
  expect(revision).toEqual({ commit: expect.stringMatching(/^[\da-f]{40}$/), dirty: expect.any(Boolean) })
  if (process.env.GITHUB_SHA) expect(revision).toEqual({ commit: process.env.GITHUB_SHA, dirty: false })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('shows the introduction and the project repository', async ({ page }) => {
    await gotoShowroom(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('NODE/01 · Personal Digital Showroom')
    await expect(page.getByRole('link', { name: /Project repository/ })).toBeVisible()
  })
})

test('static mode keeps cases and composition input usable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.addInitScript(() => sessionStorage.setItem('node01:graphics-runtime-disabled', JSON.stringify({ disabled: true, reason: 'manual' })))
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-open-case-study="prism-caustics"]')
  await trigger.scrollIntoViewIfNeeded(); await trigger.click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close panel', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-exhibit-case-study="prism-caustics"] > summary')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox')
  await input.fill('contact')
  await input.evaluate((element) => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, keyCode: 229 })))
  await expect(input).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-command-palette]')).toHaveCount(0)
})
