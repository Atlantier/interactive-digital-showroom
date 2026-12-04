import { expect, test, type Page } from '@playwright/test'
import { gotoShowroom, openPrismDarkroom, sceneReadyTimeout } from './helpers'

declare global {
  interface Window {
    renderProbe: { hero: number; architecture: number; darkroom: number }
  }
}

async function instrumentDrawCalls(page: Page) {
  await page.addInitScript(() => {
    // Browsers omit randomUUID on an HTTP LAN origin.
    Object.defineProperty(crypto, 'randomUUID', { value: undefined })
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 })
    const probe = window
    probe.renderProbe = { hero: 0, architecture: 0, darkroom: 0 }
    for (const prototype of [
      WebGLRenderingContext.prototype,
      WebGL2RenderingContext.prototype,
    ]) {
      for (const name of [
        'drawArrays',
        'drawElements',
        'drawArraysInstanced',
        'drawElementsInstanced',
      ]) {
        const original = Reflect.get(prototype, name) as
          | ((...args: unknown[]) => unknown)
          | undefined
        if (typeof original !== 'function') continue
        Object.defineProperty(prototype, name, {
          configurable: true,
          writable: true,
          value: function (
            this: WebGLRenderingContext | WebGL2RenderingContext,
            ...args: unknown[]
          ) {
            if (this.canvas instanceof HTMLCanvasElement) {
              if (this.canvas.closest('[data-scene-canvas]')) probe.renderProbe.hero += 1
              if (this.canvas.closest('[data-architecture-sticky]')) probe.renderProbe.architecture += 1
              if (this.canvas.closest('[data-gallery-shared-canvas]'))
                probe.renderProbe.darkroom += 1
            }
            return Reflect.apply(original, this, args)
          },
        })
      }
    }
  })
}

test('an active darkroom renders while the covered hero issues no draw calls', async ({
  page,
}) => {
  await instrumentDrawCalls(page)
  await gotoShowroom(page)
  await expect.poll(() => page.evaluate(() => window.renderProbe.hero)).toBeGreaterThan(0)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="prism-caustics"]')
  await expect(trigger).toBeAttached()
  await page.locator('header nav a[href="#home"]').click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5)
  await trigger.evaluate((button) => (button as HTMLButtonElement).click())
  await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute(
    'data-exhibit-ready',
    'prism-caustics',
    { timeout: sceneReadyTimeout },
  )
  await expect(page.locator('[data-scene-canvas]')).not.toHaveAttribute(
    'data-frameloop',
    'always',
  )
  await page.evaluate(() => {
    window.renderProbe = { hero: 0, architecture: 0, darkroom: 0 }
  })
  await expect
    .poll(() => page.evaluate(() => window.renderProbe.darkroom))
    .toBeGreaterThan(0)
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.renderProbe.hero)).toBe(0)
})

test('reduced motion stops idle draws and redraws the hero and architecture on input', async ({ page }) => {
  test.setTimeout(sceneReadyTimeout + 50_000)
  await instrumentDrawCalls(page)
  await gotoShowroom(page)
  const hero = page.locator('[data-scene-canvas]')
  await expect(hero).toHaveAttribute('data-frameloop', 'always')
  const readHero = () => page.evaluate(() => window.renderProbe.hero)
  await expect.poll(readHero).toBeGreaterThan(0)
  const initial = await readHero()
  await page.waitForTimeout(750)
  const normalHeroDraws = (await readHero()) - initial
  expect(normalHeroDraws).toBeGreaterThan(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  const exercise = async (owner: 'hero' | 'architecture', host: string) => {
    await expect(page.locator(host)).toHaveAttribute('data-frameloop', 'demand')
    const read = () => page.evaluate((key) => window.renderProbe[key], owner)
    await expect.poll(read).toBeGreaterThan(0)
    await page.waitForTimeout(750)
    const settled = await read()
    await page.waitForTimeout(750)
    const idleDraws = (await read()) - settled
    expect(idleDraws, `${owner} drew while idle`).toBe(0)
    await page.mouse.move(300, 430)
    await expect.poll(read).toBeGreaterThan(settled)
    const pointerDraws = (await read()) - settled
    await page.mouse.move(480, 450)
    return { idleDraws, pointerDraws }
  }

  const heroDraws = await exercise('hero', '[data-scene-canvas]')
  await page.locator('header nav a[href="#architecture"]').click()
  const architectureDraws = await exercise('architecture', '[data-architecture-sticky]')
  const { dialog } = await openPrismDarkroom(page)
  await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute('data-gallery-frameloop', 'demand')
  await expect.poll(() => page.evaluate(() => window.renderProbe.darkroom)).toBeGreaterThan(0)
  await dialog.getByRole('button', { name: 'Close optical darkroom' }).click()
  await expect(dialog).toHaveCount(0)
  await page.locator('header nav a[href="#architecture"]').click()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('[data-architecture-sticky]')).toHaveAttribute('data-frameloop', 'always')
  await test.info().attach('WebGL draw calls', {
    body: JSON.stringify({ sampleMs: 750, normalHeroDraws, heroDraws, architectureDraws }, null, 2),
    contentType: 'application/json',
  })
})
