import { expect, test, type Page } from '@playwright/test'
import { gotoShowroom } from './helpers'

async function holdAsset(page: Page, path: RegExp) {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(path, async (route) => {
    await gate
    await route.continue()
  })
  return release
}

const loadingDialogs = [
  {
    kind: 'darkroom',
    module: /\/DarkroomInspectorModal(?:-[\w-]+)?\.(?:tsx|js)(?:\?|$)/,
    trigger: '[data-enter-darkroom="prism-caustics"]',
    content: '[data-darkroom-inspector]',
  },
  {
    kind: 'case',
    module: /\/CaseStudyDialog(?:-[\w-]+)?\.(?:tsx|js)(?:\?|$)/,
    trigger: '[data-open-case-study="prism-caustics"]',
    content: '[data-case-study-section="objective"]',
  },
] as const

for (const dialog of loadingDialogs) {
  test(`can cancel the ${dialog.kind} while its module is loading`, async ({ page }) => {
    test.setTimeout(90_000)
    const release = await holdAsset(page, dialog.module)
    try {
      await gotoShowroom(page)
      await page.locator('header nav a[href="#gallery"]').click()
      const trigger = page.locator(dialog.trigger)
      await trigger.click()
      await expect(page.locator(`[data-showroom-loading="${dialog.kind}"]`)).toBeVisible()
      await expect(page.getByRole('button', { name: 'Close panel', exact: true })).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
      const response = page.waitForResponse(dialog.module)
      release()
      expect((await response).ok()).toBe(true)
      await expect(page.locator(dialog.content)).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await trigger.click()
      await expect(page.locator(dialog.content)).toBeVisible({ timeout: 15_000 })
    } finally {
      release()
    }
  })
}

test('gallery tour starts counting only when the first exhibit is visible', async ({ page }) => {
  test.setTimeout(90_000)
  const release = await holdAsset(page, /\/GallerySection(?:-[\w-]+)?\.(?:tsx|js)(?:\?|$)/)
  try {
    await gotoShowroom(page)
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox').fill('light show')
    await page.locator('[data-command-id="tour-light-show"]').click()
    const hud = page.locator('[data-optical-tour-hud]')
    await expect(hud).toHaveAttribute('data-optical-tour-ready', 'false')
    await expect(hud).toContainText('Waiting for this exhibit')
    await expect(page.locator('[data-deferred-section="gallery"]')).toHaveAttribute('data-deferred-ready', 'false')
    await page.waitForTimeout(700)
    await expect(hud).toContainText('0.0 / 6.0')
    await expect(hud).toHaveAttribute('data-optical-tour-index', '0')
    const announcer = page.locator('[data-optical-tour-announcer]')
    await expect(announcer).not.toContainText('Light show chapter')

    release()
    await expect(hud).toHaveAttribute('data-optical-tour-ready', 'true', { timeout: 25_000 })
    await expect(announcer).toContainText('Light show chapter 1 of 8')
  } finally {
    release()
  }
})

test('gallery tour uses the latest visibility entry for a chapter', async ({ page }) => {
  await page.addInitScript(() => {
    const NativeObserver = window.IntersectionObserver
    window.IntersectionObserver = class extends NativeObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        let deliveredBatch = false
        super((entries, observer) => {
          const visible = entries.at(-1)
          if (
            !deliveredBatch && options?.rootMargin === '-76px 0px 0px' &&
            visible?.target.matches('[data-exhibit-pedestal]') &&
            visible.intersectionRatio >= 0.08
          ) {
            deliveredBatch = true
            const earlier: IntersectionObserverEntry = {
              target: visible.target,
              time: visible.time - 1,
              boundingClientRect: visible.boundingClientRect,
              rootBounds: visible.rootBounds,
              isIntersecting: false,
              intersectionRect: new DOMRect(),
              intersectionRatio: 0,
            }
            callback([earlier, ...entries], observer)
            return
          }
          callback(entries, observer)
        }, options)
      }
    }
  })

  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  await page.locator('[data-gallery-tour-toggle]').click()
  await expect(page.locator('[data-optical-tour-hud]')).toHaveAttribute('data-optical-tour-ready', 'true')
  await expect(page.locator('[data-optical-tour-announcer]')).toContainText('Light show chapter 1 of 8')
})

test('darkroom tour waits for the exhibit to draw its first frame', async ({ page }) => {
  test.setTimeout(90_000)
  const release = await holdAsset(page, /\/PrismCausticsExhibit(?:-[\w-]+)?\.(?:tsx|js)(?:\?|$)/)
  try {
    await gotoShowroom(page)
    await page.locator('header nav a[href="#gallery"]').click()
    await page.locator('[data-enter-darkroom="prism-caustics"]').click()
    const viewport = page.locator('[data-darkroom-viewport]')
    await expect(viewport).toHaveAttribute('aria-busy', 'true', { timeout: 15_000 })
    await page.locator('[data-darkroom-tour-toggle]').click()
    const hud = page.locator('[data-optical-tour-hud]')
    await expect(hud).toHaveAttribute('data-optical-tour-ready', 'false')
    await page.waitForTimeout(700)
    await expect(hud).toContainText('0.0 / 6.0')

    release()
    await expect(viewport).toHaveAttribute('data-darkroom-scene-ready', 'true', { timeout: 25_000 })
    await expect(hud).toHaveAttribute('data-optical-tour-ready', 'true')
  } finally {
    release()
  }
})
