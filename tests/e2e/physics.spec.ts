import { expect, test } from '@playwright/test'
import { gotoShowroom, trackRuntimeErrors } from './helpers'

test('losing badge pointer capture releases the drag and page scrolling', async ({
  page,
}) => {
  const errors = trackRuntimeErrors(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#sandbox"]').click()
  const stage = page.locator('[data-verlet-stage]')
  const badge = page.locator('[data-verlet-badge]').first()
  await stage.scrollIntoViewIfNeeded()
  await expect(stage).toHaveAttribute('data-in-view-animation', 'true')
  await badge.hover()
  const bounds = await badge.boundingBox()
  if (!bounds) throw new Error('Missing badge bounds')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await expect(badge).toHaveAttribute('data-dragging', 'true')
  await page.mouse.move(
    bounds.x + bounds.width / 2 + 45,
    bounds.y + bounds.height / 2 + 20,
    { steps: 4 },
  )
  const released = await stage.evaluate((element) => {
    for (let id = 1; id < 32; id += 1)
      if (element.hasPointerCapture(id)) {
        element.releasePointerCapture(id)
        return true
      }
    return false
  })
  expect(released).toBe(true)
  await page.mouse.move(
    bounds.x + bounds.width / 2 + 46,
    bounds.y + bounds.height / 2 + 20,
  )
  await expect(badge).toHaveAttribute('data-dragging', 'false')
  await page.mouse.up()
  await expect(page.locator('html')).not.toHaveAttribute('data-sandbox-dragging', 'true')
  const before = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 250)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
  await errors.assertClean()
})

test('a second touch cannot replace an active badge drag and cancellation clears it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoShowroom(page)
  await page.evaluate(() => document.getElementById('sandbox')?.scrollIntoView())
  const badges = page.locator('[data-verlet-badge]')
  await page.locator('[data-verlet-stage]').scrollIntoViewIfNeeded()
  await expect(badges.first()).toBeVisible()
  const first = await badges.nth(0).boundingBox(),
    second = await badges.nth(1).boundingBox()
  if (!first || !second) throw new Error('Missing badge bounds')
  const a = {
    id: 1,
    x: Math.round(first.x + first.width / 2),
    y: Math.round(first.y + first.height / 2),
  }
  const b = {
    id: 2,
    x: Math.round(second.x + second.width / 2),
    y: Math.round(second.y + second.height / 2),
  }
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] })
  await expect(badges.nth(0)).toHaveAttribute('data-dragging', 'true')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a, b] })
  await expect(badges.nth(0)).toHaveAttribute('data-dragging', 'true')
  await expect(badges.nth(1)).toHaveAttribute('data-dragging', 'false')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  await expect(badges.nth(0)).toHaveAttribute('data-dragging', 'false')
  await expect(page.locator('html')).not.toHaveAttribute('data-sandbox-dragging', 'true')

  const stage = page.locator('[data-verlet-stage]')
  await page.evaluate(() => document.getElementById('home')?.scrollIntoView({ behavior: 'instant' }))
  await expect(stage).toHaveAttribute('data-in-view-animation', 'false')
  await stage.scrollIntoViewIfNeeded()
  await expect(stage).toHaveAttribute('data-in-view-animation', 'true')
  const resumedBadge = await badges.first().boundingBox()
  if (!resumedBadge) throw new Error('Missing resumed badge bounds')
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{
      id: 3,
      x: resumedBadge.x + resumedBadge.width / 2,
      y: resumedBadge.y + resumedBadge.height / 2,
    }],
  })
  await expect(badges.first()).toHaveAttribute('data-dragging', 'true')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(badges.first()).toHaveAttribute('data-dragging', 'false')
  await cdp.detach()
})
