import { fileURLToPath } from 'node:url'
import { chromium, expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, gotoShowroom, openPrismDarkroom } from './helpers'

declare global {
  interface Window {
    resizeTestVisualViewport: (height: number, top?: number) => void
  }
}

function disableGraphics() {
  sessionStorage.setItem(
    'node01:graphics-runtime-disabled',
    JSON.stringify({ disabled: true, reason: 'manual' }),
  )
}

async function expectWithinVisibleViewport(target: Locator) {
  const inspect = () => target.evaluate((element) => {
    const viewport = window.visualViewport
    const top = viewport?.offsetTop ?? 0
    const bottom = top + (viewport?.height ?? window.innerHeight)
    const bounds = element.getBoundingClientRect()
    const center = document.elementFromPoint(
      bounds.left + bounds.width / 2,
      bounds.top + bounds.height / 2,
    )
    return {
      visible: bounds.top >= top - 1 && bounds.bottom <= bottom + 1 &&
        (center === element || element.contains(center)),
      bounds: { top: bounds.top, bottom: bounds.bottom },
      viewport: { top, bottom },
      hitTarget: center?.tagName,
      focused: document.activeElement === element,
      scroller: (() => {
        const scroller = element.closest<HTMLElement>('[data-lenis-prevent]')
        if (!scroller) return null
        const region = scroller.getBoundingClientRect()
        return { top: region.top, bottom: region.bottom, scroll: scroller.scrollTop }
      })(),
    }
  })
  let reading: Awaited<ReturnType<typeof inspect>> | undefined
  try {
    await expect.poll(async () => {
      reading = await inspect()
      return reading.visible
    }).toBe(true)
  } catch (error) {
    await test.info().attach('Viewport hit test', {
      body: JSON.stringify(reading, null, 2),
      contentType: 'application/json',
    })
    throw error
  }
}

async function verifyCommandTargets(page: Page) {
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'Search commands', exact: true })
  await expect(search).toBeFocused()
  await search.fill('contact')
  await expectWithinVisibleViewport(search)
  await expectWithinVisibleViewport(page.locator('[data-command-id="section-contact"]'))
  await expectWithinVisibleViewport(page.getByRole('dialog').getByRole('button', { name: 'Close command palette' }))
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-command-palette]')).toHaveCount(0)
}

test('menu, search, and case controls reflow at 200% and 400% native browser zoom', async ({ baseURL }, testInfo) => {
  test.setTimeout(90_000)
  const extension = fileURLToPath(new URL('./fixtures/reflow-extension', import.meta.url))
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    viewport: { width: 1280, height: 1024 },
    reducedMotion: 'reduce',
    args: [
      '--window-size=1280,1024',
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  })
  try {
    await context.addInitScript(disableGraphics)
    const page = context.pages()[0] ?? await context.newPage()
    if (!baseURL) throw new Error('Missing preview URL')
    await page.goto(baseURL)
    await expect(page.locator('h1')).toBeVisible()
    const zoomWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker')
    const widthAt100 = await page.evaluate(() => window.innerWidth)
    const samples = []
    for (const zoom of [2, 4]) {
      const applied = await zoomWorker.evaluate((factor) => {
        const fixture = globalThis as typeof globalThis & {
          setShowroomTabZoom: (value: number) => Promise<number>
        }
        return fixture.setShowroomTabZoom(factor)
      }, zoom)
      expect(applied).toBeCloseTo(zoom, 3)
      await expect.poll(() => page.evaluate(() => window.innerWidth))
        .toBeLessThanOrEqual(Math.ceil(widthAt100 / zoom) + 1)
      await expectNoHorizontalOverflow(page)

      const menu = page.locator('button[aria-controls="mobile-navigation"]')
      await expectWithinVisibleViewport(menu)
      await menu.click()
      const contact = page.locator('#mobile-navigation a[href="#contact"]')
      await contact.scrollIntoViewIfNeeded()
      await expectWithinVisibleViewport(contact)
      await contact.click()
      await expect(page).toHaveURL(/#contact$/)
      await expect(page.locator('#mobile-navigation')).toBeHidden()
      await verifyCommandTargets(page)

      await menu.click()
      await page.locator('#mobile-navigation a[href="#gallery"]').click()
      await expect(page.locator('#mobile-navigation')).toBeHidden()
      await page.locator('[data-open-case-study="prism-caustics"]').click()
      await expectWithinVisibleViewport(page.getByRole('button', { name: 'Close panel' }))
      const reader = page.getByRole('dialog').locator('[data-lenis-prevent]')
      await expect.poll(() => reader.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBeGreaterThan(0)
      await page.keyboard.press('Escape')
      samples.push(await page.evaluate((factor) => ({
        zoom: factor,
        width: window.innerWidth,
        height: window.innerHeight,
      }), zoom))
    }
    await testInfo.attach('Native browser zoom viewports', {
      body: JSON.stringify(samples, null, 2),
      contentType: 'application/json',
    })
  } finally {
    await context.close()
  }
})

test('visible viewport changes keep the command panel and darkroom input usable', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), {
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
    })
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
    window.resizeTestVisualViewport = (height, top = 0) => {
      viewport.height = height
      viewport.offsetTop = top
      viewport.dispatchEvent(new Event('resize'))
      viewport.dispatchEvent(new Event('scroll'))
    }
  })
  await gotoShowroom(page)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('combobox', { name: 'Search commands', exact: true })
  await expect(search).toBeFocused()
  await page.evaluate(() => window.resizeTestVisualViewport(260, 34))
  await search.fill('contact')
  await expectWithinVisibleViewport(search)
  await expectWithinVisibleViewport(page.locator('[data-command-id="section-contact"]'))
  await expectWithinVisibleViewport(page.getByRole('dialog').getByRole('button', { name: 'Close command palette' }))
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.resizeTestVisualViewport(window.innerHeight))

  const { dialog } = await openPrismDarkroom(page)
  const index = page.locator('[data-param-number="ior"]')
  await index.scrollIntoViewIfNeeded()
  await index.focus()
  await page.evaluate(() => window.resizeTestVisualViewport(310, 18))
  await expectWithinVisibleViewport(index)
  await expectWithinVisibleViewport(dialog.getByRole('button', { name: 'Close optical darkroom' }))
  await index.fill('2.55')
  await index.press('Enter')
  await expect(page.locator('[data-darkroom-param="ior"]')).toHaveValue('2.55')
  await page.evaluate(() => window.resizeTestVisualViewport(window.innerHeight))
  await expectWithinVisibleViewport(dialog.getByRole('button', { name: 'Close optical darkroom' }))
})

test.describe('Windows visual baselines', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(process.platform !== 'win32', 'Baselines captured with Windows fonts')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(disableGraphics)
  })

  test('desktop command search', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoShowroom(page)
    await page.keyboard.press('Control+k')
    await page.getByRole('combobox', { name: 'Search commands', exact: true }).fill('contact')
    await expect(page.locator('[data-command-id="section-contact"]')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveScreenshot('desktop-command.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    })
  })

  test('mobile case reading', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('./#gallery')
    await page.locator('[data-open-case-study="prism-caustics"]').click()
    await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
    // Browser language dictionaries may finish loading during the screenshot run.
    await page.addStyleTag({ content: '[data-exhibit-case-study] p { hyphens: manual; }' })
    await expect(page.getByRole('dialog').locator('> div')).toHaveScreenshot('mobile-case.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.002,
    })
  })
})
