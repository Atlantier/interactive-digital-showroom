import { expect, test } from '@playwright/test'
import { gotoShowroom, openPrismDarkroom, sceneReadyTimeout, trackRuntimeErrors } from './helpers'

declare global {
  interface Window {
    darkroomCanvasReferences: WeakRef<HTMLCanvasElement>[]
    audioProbe: {
      release: () => void
      visible: (visible: boolean) => void
      pending: boolean
      resumed: boolean
      voices: number
    }
  }
}

test('composition Enter does not execute a command', async ({ page }) => {
  await gotoShowroom(page)
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox')
  await expect(input).toBeFocused()
  await input.fill('contact')
  await expect(page.getByRole('option').first()).toContainText('Contact')
  await input.evaluate((element) =>
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        isComposing: true,
        keyCode: 229,
      }),
    ),
  )
  await expect(input).toBeVisible()
  await expect(page).not.toHaveURL(/#contact$/)
})

test('section commands close the darkroom before navigating', async ({ page }) => {
  const errors = trackRuntimeErrors(page)
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox')
  await expect(input).toBeFocused()
  await input.fill('contact')
  await page.getByRole('option').filter({ hasText: 'Go to: Contact' }).click()
  await expect(page.locator('[data-darkroom-inspector]')).toHaveCount(0)
  await expect(page).toHaveURL(/#contact$/)
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
  await errors.assertClean()
})

test('short-screen navigation has a scrollable reachable end', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await gotoShowroom(page)
  const controls = page.locator(
    'header button[aria-controls="mobile-navigation"], header button[data-language-option], header button[aria-label="Open command palette"]',
  )
  await expect(controls).toHaveCount(4)
  for (const control of await controls.all()) {
    const target = await control.boundingBox()
    expect(target?.width).toBeGreaterThanOrEqual(44)
    expect(target?.height).toBeGreaterThanOrEqual(44)
  }
  const audioToggle = page.getByRole('button', { name: /interface audio/ })
  await expect(audioToggle).toHaveCount(0)
  await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click()
  await expect(audioToggle).toBeVisible()
  const nav = page.locator('#mobile-navigation')
  await expect(nav).toBeVisible()
  const bounds = await nav.boundingBox()
  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(569)
  await expect(nav).toHaveCSS('overflow-y', 'auto')
  await nav.getByRole('button').last().scrollIntoViewIfNeeded()
  await expect(nav.getByRole('button').last()).toBeInViewport()
})

test('case studies remain readable in static mode', async ({ page }) => {
  const modules: string[] = []
  page.on('request', (request) => {
    if (
      /(?:PrismCaustics|LaserScanHologram|ParticleMorph|PlasmaReactor|RayBounceMaze|AudioSpectrumStage|NeuralPulseSandbox|GpuComputeMatrix)Exhibit[.-]/.test(
        request.url(),
      )
    )
      modules.push(request.url())
  })
  await page.addInitScript(() => {
    sessionStorage.setItem(
      'node01:graphics-runtime-disabled',
      JSON.stringify({ disabled: true, reason: 'manual' }),
    )
  })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  await page.locator('[data-enter-darkroom="prism-caustics"]').focus()
  const trigger = page.locator('[data-open-case-study="prism-caustics"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
  expect(modules).toEqual([])
  await expect(page.locator('[data-gallery-shared-canvas] canvas')).toHaveCount(0)
  const caseClose = page.getByRole('button', { name: 'Close panel', exact: true })
  await expect(caseClose).toBeFocused()
  const summary = page.locator('[data-exhibit-case-study="prism-caustics"] > summary')
  await page.keyboard.press('Tab')
  await expect(summary).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-case-study-section="objective"]')).toBeHidden()
  await page.keyboard.press('Space')
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(caseClose).toBeFocused()
  await page.keyboard.press('Control+k')
  const input = page.getByRole('combobox', { name: 'Search commands' })
  await expect(input).toBeFocused()
  expect(
    await input.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return document.elementFromPoint(x + width / 2, y + height / 2) === element
    }),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await expect(caseClose).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
})

test('static recovery leaves the short-screen menu and case links clickable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 250 })
  await page.addInitScript(() =>
    sessionStorage.setItem(
      'node01:graphics-runtime-disabled',
      JSON.stringify({ disabled: true, reason: 'manual' }),
    ),
  )
  await gotoShowroom(page)
  await expect(page.locator('[data-graphics-runtime-fallback]')).toBeVisible()
  await page.locator('button[aria-controls="mobile-navigation"]').click()
  await page.locator('#mobile-navigation a[href="#gallery"]').click()
  await expect(page).toHaveURL(/#gallery$/)
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
})

test('an interrupted lazy section leaves navigation available and can reload', async ({
  page,
}) => {
  let blocked = true
  await page.route(
    /(?:GallerySection[-.].*\.js|\/src\/components\/gallery\/GallerySection\.tsx)(?:\?.*)?$/,
    async (route) => {
      if (blocked) await route.abort()
      else await route.continue()
    },
  )
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  await expect(page.locator('[data-section-error-fallback]')).toBeVisible()
  await expect(page.locator('header')).toBeVisible()
  blocked = false
  await page.locator('[data-section-error-retry]').click()
  await expect(page.locator('[data-exhibit-pedestal]')).toHaveCount(8, {
    timeout: 20_000,
  })
  await expect(page.locator('[data-section-error-fallback]')).toHaveCount(0)
})

test('audio playback is idle after closing and reopening its exhibit', async ({
  page,
}) => {
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="audio-spectrum-stage"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const controls = page.locator('[data-darkroom-inspector] [data-audio-stage-controls]')
  await page.locator('[data-darkroom-inspector] [data-audio-stage-play]').click()
  await expect(controls).toHaveAttribute('data-audio-stage-playing', 'true')
  await page.getByRole('button', { name: 'Close optical darkroom', exact: true }).click()
  await expect(page.locator('[data-darkroom-inspector]')).toHaveCount(0)
  await trigger.click()
  await expect(controls).toHaveAttribute('data-audio-stage-playing', 'false')
})

test('parameter number input clamps values and has a single-value reset', async ({
  page,
}) => {
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  const input = page.locator('[data-param-number="ior"]')
  await input.fill('999')
  await input.press('Enter')
  await expect(page.locator('[data-darkroom-param="ior"]')).toHaveValue('2.8')
  await page.locator('[data-reset-param="ior"]').click()
  await expect(page.locator('[data-darkroom-param="ior"]')).toHaveValue('2.4')
  await expect(page.locator('[data-spectral-wavelength-bar]')).toHaveCount(0)
})

test('storage denial does not block static recovery or case reading', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Storage denied', 'SecurityError')
      },
    })
  })
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  await page
    .locator('[data-gallery-shared-canvas] canvas')
    .evaluate((canvas) =>
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })),
    )
  const disable = page.locator('[data-webgl-context-disable]')
  await expect(page.getByRole('button', { name: 'Close panel', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(disable).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-graphics-runtime-fallback]')).toBeVisible()
  await expect(page.locator('canvas[data-engine]')).toHaveCount(0)
  const trigger = page.locator('[data-open-case-study="prism-caustics"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
})

test('closing the affected canvas clears its context warning and scroll lock', async ({
  page,
}) => {
  await gotoShowroom(page)
  const { trigger } = await openPrismDarkroom(page)
  await page
    .locator('[data-gallery-shared-canvas] canvas')
    .evaluate((canvas) =>
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })),
    )
  await expect(page.locator('[data-webgl-context-recovery]')).toBeVisible()
  const disable = page.locator('[data-webgl-context-disable]')
  await expect(page.getByRole('button', { name: 'Close panel', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(disable).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(page.locator('[data-command-palette]')).toHaveCount(0)
  await expect(disable).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-darkroom-inspector]')).toHaveCount(0)
  await expect(page.locator('[data-webgl-context-recovery]')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-webgl-context-status', 'idle')
  await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden')
  await expect(trigger).toBeFocused()
})

test('a background graphics loss leaves the healthy darkroom running', async ({ page }) => {
  await gotoShowroom(page)
  const { dialog } = await openPrismDarkroom(page)
  await page.locator('[data-scene-canvas] canvas').evaluate((canvas) => {
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
  })
  await expect(page.locator('html')).toHaveAttribute('data-webgl-context-status', 'lost')
  const notice = page.locator('[data-webgl-context-recovery]')
  await expect(notice).toHaveCount(0)
  await expect(dialog).toBeVisible()
  await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute('data-gallery-frameloop', 'always')

  await page.keyboard.press('Escape')
  await expect(notice).toHaveAttribute('data-webgl-context-owner', 'hero')
  await expect(page.getByRole('button', { name: 'Close panel', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(notice).toHaveCount(0)
  await expect(page.locator('[data-graphics-runtime-fallback]')).toHaveCount(0)
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
})

test('multiple graphics losses recover in order before deferred section navigation', async ({ page }) => {
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./#architecture')
  await expect(page.locator('[data-architecture-sticky] canvas')).toBeAttached({ timeout: 25_000 })
  await expect.poll(async () => Number(
    await page.locator('html').getAttribute('data-webgl-context-count'),
  ), { timeout: 25_000 }).toBeGreaterThanOrEqual(2)
  await openPrismDarkroom(page)
  for (const owner of ['[data-scene-canvas]', '[data-architecture-sticky]']) {
    await page.locator(`${owner} canvas`).evaluate((canvas) => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
  }
  const notice = page.locator('[data-webgl-context-recovery]')
  await expect(notice).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('contact')
  await page.locator('[data-command-id="section-contact"]').click()
  await expect(page).toHaveURL(/#contact$/)
  await expect(notice).toHaveAttribute('data-webgl-context-owner', 'architecture')
  await expect(page.locator('body')).toHaveCSS('overflow', 'hidden')
  await page.keyboard.press('Escape')
  await expect(notice).toHaveAttribute('data-webgl-context-owner', 'hero')
  await page.keyboard.press('Escape')
  await expect(notice).toHaveCount(0)
  await expect(page.locator('#contact')).toBeFocused()
  await expect(page.locator('#contact')).toBeInViewport()
})

test('mobile panels stay reachable and touch cancellation releases the camera', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  await page.locator('[data-darkroom-tab-button="scene"]').click()
  const stage = page.locator('[data-darkroom-viewport]')
  const before = await stage.getAttribute('data-camera-yaw')
  const bounds = await stage.boundingBox()
  if (!bounds) throw new Error('Missing scene bounds')
  const x = Math.round(bounds.x + bounds.width / 2),
    y = Math.round(bounds.y + bounds.height / 2)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 2,
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { id: 21, x: x - 30, y },
      { id: 22, x: x + 30, y },
    ],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { id: 21, x: x - 30, y },
      { id: 22, x: x + 80, y: y + 10 },
    ],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchCancel',
    touchPoints: [],
  })
  await cdp.detach()
  await expect(stage).toHaveAttribute('data-dragging', 'false')
  await expect(stage).toHaveAttribute('data-gallery-drag-mode', 'none')
  expect(Number(await stage.getAttribute('data-camera-distance'))).toBeLessThan(4.15)
  expect(await stage.getAttribute('data-camera-yaw')).toBe(before)
  await page.locator('[data-darkroom-tab-button="case"]').click()
  await expect(
    page.locator('[data-darkroom-case-panel] [data-case-study-section="outcome"]'),
  ).toBeVisible()
  await page.locator('[data-darkroom-tab-button="parameters"]').click()
  await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute(
    'data-gallery-frameloop',
    'paused',
  )
  await page.locator('[data-param-number="ior"]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-param-number="ior"]')).toBeInViewport()
})

test('all eight exhibits release their canvas between repeated sessions', async ({
  page,
}) => {
  test.setTimeout(sceneReadyTimeout * 9)
  const errors = trackRuntimeErrors(page)
  await page.addInitScript(() => { window.darkroomCanvasReferences = [] })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const ids = [
    'prism-caustics',
    'particle-morph',
    'laser-scan-hologram',
    'plasma-reactor',
    'ray-bounce-maze',
    'audio-spectrum-stage',
    'neural-pulse-sandbox',
    'gpu-compute-matrix',
  ]
  for (let pass = 0; pass < 2; pass += 1) {
    for (const id of ids) {
      const trigger = page.locator(`[data-enter-darkroom="${id}"]`)
      await trigger.scrollIntoViewIfNeeded()
      await trigger.click()
      await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute(
        'data-exhibit-ready',
        id,
        { timeout: sceneReadyTimeout },
      )
      const canvas = page.locator('[data-gallery-shared-canvas] canvas')
      await expect(canvas).toHaveCount(1)
      await canvas.evaluate((element) => {
        if (element instanceof HTMLCanvasElement)
          window.darkroomCanvasReferences.push(new WeakRef(element))
      })
      await page
        .getByRole('button', { name: 'Close optical darkroom', exact: true })
        .click()
      await expect(page.locator('[data-gallery-shared-canvas] canvas')).toHaveCount(0)
      await expect.poll(() => page.evaluate(() => {
        const registered = Number(document.documentElement.dataset.webglContextCount)
        // Scrolling to later exhibits can initialize the background architecture canvas.
        const background = document.querySelectorAll(
          '[data-scene-canvas] canvas[data-engine], [data-architecture-sticky] canvas[data-engine]',
        ).length
        return registered - background
      })).toBe(0)
    }
  }
  const cdp = await page.context().newCDPSession(page)
  try {
    await expect.poll(async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      return page.evaluate(() =>
        // The React context bridge can keep the latest Canvas until the next session.
        window.darkroomCanvasReferences.slice(0, -1)
          .filter((reference) => reference.deref() !== undefined).length,
      )
    }, { timeout: 15_000, message: 'Earlier darkroom canvases must be collectable' }).toBe(0)
  } finally {
    await cdp.detach()
  }
  await errors.assertClean()
})

test('ray maze elements can move and rotate with buttons', async ({ page }) => {
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="ray-bounce-maze"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const host = page.locator('[data-gallery-shared-canvas]')
  await expect(host).toHaveAttribute('data-exhibit-ready', 'ray-bounce-maze', {
    timeout: sceneReadyTimeout,
  })
  const pose = async () =>
    JSON.parse((await host.getAttribute('data-ray-bounce-elements')) ?? '[]') as Array<{
      x: number
      angle: number
    }>
  await expect.poll(async () => (await pose()).length).toBe(5)
  const initial = (await pose())[0]
  const controls = page.locator('[data-ray-maze-alternative-controls]')
  await controls.getByRole('button', { name: 'Emitter: Move right', exact: true }).click()
  await controls
    .getByRole('button', {
      name: 'Emitter: Rotate counterclockwise 5°',
      exact: true,
    })
    .click()
  await expect.poll(async () => (await pose())[0].x).toBeCloseTo(initial.x + 0.05, 3)
  await expect
    .poll(async () => (await pose())[0].angle)
    .toBeCloseTo(initial.angle + Math.PI / 36, 3)
})

test('an unavailable audio context never reports successful playback', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', {
      value: undefined,
      configurable: true,
    })
    Object.defineProperty(window, 'webkitAudioContext', {
      value: undefined,
      configurable: true,
    })
  })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="audio-spectrum-stage"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  await page.locator('[data-darkroom-inspector] [data-audio-stage-play]').click()
  const controls = page.locator('[data-darkroom-inspector] [data-audio-stage-controls]')
  await expect(controls).toHaveAttribute('data-audio-stage-phase', 'error')
  await expect(controls).toHaveAttribute('data-audio-stage-playing', 'false')
  await expect(page.locator('[data-notification="error"]')).toContainText(
    'Audio could not start',
  )
})

test('an exhibit module failure can be dismissed to read its DOM case', async ({
  page,
}) => {
  await page.route(
    /(?:PrismCausticsExhibit[-.].*\.js|\/src\/components\/gallery\/exhibits\/PrismCausticsExhibit\.tsx)(?:\?.*)?$/,
    (route) => route.abort(),
  )
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="prism-caustics"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  await expect(page.locator('[data-section-error-fallback]')).toBeVisible({
    timeout: 20_000,
  })
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-section-error-fallback]')).toHaveCount(0)
  await page.locator('[data-open-case-study="prism-caustics"]').click()
  await expect(page.locator('[data-case-study-section="objective"]')).toBeVisible()
})

test('quality changes reduce the real particle draw count and preserve button gravity', async ({
  page,
}) => {
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="particle-morph"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const host = page.locator('[data-gallery-shared-canvas]')
  await expect(host).toHaveAttribute('data-exhibit-ready', 'particle-morph', {
    timeout: sceneReadyTimeout,
  })
  const quality = page
    .locator('[data-darkroom-inspector]')
    .getByLabel('Graphics quality', { exact: true })
  await quality.selectOption('high')
  await expect(host).toHaveAttribute('data-particle-morph-draw-count', '20000')
  await quality.selectOption('medium')
  await expect(host).toHaveAttribute('data-particle-morph-draw-count', '10000')
  const controls = page.locator('[data-direct-manipulation-controls]')
  await controls.getByRole('button', { name: 'Activate gravity', exact: true }).click()
  await expect(host).toHaveAttribute('data-particle-force-state', 'accreting')
  await controls
    .getByRole('button', { name: 'Gravity center: Move right', exact: true })
    .click()
  await expect(
    controls.getByRole('button', { name: 'Release gravity', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await controls.getByRole('button', { name: 'Release gravity', exact: true }).click()
  await expect(host).not.toHaveAttribute('data-particle-force-state', 'accreting')
})

test('orbit dragging and capture loss do not activate hologram clicks', async ({
  page,
}) => {
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="laser-scan-hologram"]')
  await trigger.scrollIntoViewIfNeeded()
  await trigger.click()
  const host = page.locator('[data-gallery-shared-canvas]')
  await expect(host).toHaveAttribute('data-exhibit-ready', 'laser-scan-hologram', {
    timeout: sceneReadyTimeout,
  })
  const pulse = await host.getAttribute('data-hologram-glitch-pulse')
  const stage = page.locator('[data-darkroom-viewport]')
  const bounds = await stage.boundingBox()
  if (!bounds) throw new Error('Missing scene bounds')
  const x = bounds.x + bounds.width * 0.7,
    y = bounds.y + bounds.height * 0.6
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 80, y - 30, { steps: 6 })
  await page.mouse.up()
  await expect(host).toHaveAttribute('data-hologram-glitch-pulse', pulse ?? '0')
  await expect(stage).toHaveAttribute('data-dragging', 'false')
  await page.mouse.click(x, y)
  await expect(host).toHaveAttribute(
    'data-hologram-glitch-pulse',
    String(Number(pulse) + 1),
  )
})

test('physical actions remain available with buttons and reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#kinetics"]').click()
  const controls = page.locator('[data-fabrik-alternative-controls]')
  await controls.scrollIntoViewIfNeeded()
  await controls
    .getByRole('button', {
      name: 'Move target without dragging: Move right',
      exact: true,
    })
    .click()
  await controls.getByRole('button', { name: 'Fire laser', exact: true }).click()
  await expect(page.locator('[data-fabrik-stage]')).toHaveAttribute(
    'data-scorch-count',
    '1',
  )
})

test('very short viewports preserve readable scrolling space for case panels', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 250 })
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  await page.locator('[data-darkroom-tab-button="case"]').click()
  const scroll = page.locator('[data-darkroom-sidebar-scroll]')
  const bounds = await scroll.boundingBox()
  expect(bounds?.height ?? 0).toBeGreaterThanOrEqual(72)
  await expect(page.locator('[data-gallery-quick-dock]')).toBeHidden()
  const stack = page.locator('[data-case-study-section="stack"] h3')
  await stack.scrollIntoViewIfNeeded()
  await expect(stack).toBeInViewport()
  await page.setViewportSize({ width: 844, height: 390 })
  const landscape = await scroll.boundingBox()
  expect(landscape?.height ?? 0).toBeGreaterThanOrEqual(180)
})

test('manual parameters pause the tour and recovery dismissal ends its session', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await gotoShowroom(page)
  await openPrismDarkroom(page)
  await page.locator('[data-darkroom-tour-toggle]').click()
  const gallery = page.locator('[data-gallery-section]')
  await expect(gallery).toHaveAttribute('data-gallery-tour-active', 'true')
  const input = page.locator('[data-param-number="ior"]')
  await input.focus()
  await input.fill('2.6')
  await input.press('Enter')
  await expect(gallery).toHaveAttribute('data-gallery-tour-paused', 'true')
  await page.waitForTimeout(6500)
  await expect(page.locator('[data-darkroom-viewport]')).toHaveAttribute(
    'data-darkroom-active-exhibit',
    'prism-caustics',
  )
  await expect(input).toHaveValue('2.60')
  await page.locator('[data-darkroom-tour-toggle]').click()
  await expect(gallery).toHaveAttribute('data-gallery-tour-paused', 'false')
  await page
    .locator('[data-gallery-shared-canvas] canvas')
    .evaluate((canvas) =>
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })),
    )
  await expect(page.locator('[data-webgl-context-recovery]')).toBeVisible()
  await expect(gallery).toHaveAttribute('data-gallery-tour-paused', 'true')
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-darkroom-inspector]')).toHaveCount(0)
  await expect(gallery).toHaveAttribute('data-gallery-tour-active', 'false')
})

test('a failed audio exhibit cancels playback even while its module is loading', async ({
  page,
}) => {
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.addInitScript(() => {
    const probe = window as Window & { activeTestVoices?: number }
    probe.activeTestVoices = 0
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const oscillator = create.call(this)
      const start = oscillator.start.bind(oscillator)
      oscillator.start = (...args: Parameters<OscillatorNode['start']>) => {
        probe.activeTestVoices = (probe.activeTestVoices ?? 0) + 1
        oscillator.addEventListener(
          'ended',
          () => {
            probe.activeTestVoices = (probe.activeTestVoices ?? 1) - 1
          },
          { once: true },
        )
        start(...args)
      }
      return oscillator
    }
  })
  await page.route(
    /(?:AudioSpectrumStageExhibit[-.].*\.js|\/src\/components\/gallery\/exhibits\/AudioSpectrumStageExhibit\.tsx)(?:\?.*)?$/,
    async (route) => {
      await gate
      await route.abort()
    },
  )
  try {
    await gotoShowroom(page)
    await page.locator('header nav a[href="#gallery"]').click()
    const trigger = page.locator('[data-enter-darkroom="audio-spectrum-stage"]')
    await trigger.scrollIntoViewIfNeeded()
    await trigger.click()
    await page.locator('[data-darkroom-inspector] [data-audio-stage-play]').click()
    await expect(
      page.locator('[data-darkroom-inspector] [data-audio-stage-controls]'),
    ).toHaveAttribute('data-audio-stage-playing', 'true')
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as Window & { activeTestVoices?: number }).activeTestVoices ?? 0,
        ),
      )
      .toBeGreaterThan(0)
  } finally {
    release()
  }
  await expect(page.locator('[data-section-error-fallback]')).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { activeTestVoices?: number }).activeTestVoices ?? 0,
      ),
    )
    .toBe(0)
})

test('hiding the page cancels an audio startup waiting for resume', async ({ page }) => {
  const read = async () => page.evaluate(() => {
    const { pending, resumed, voices } = window.audioProbe
    return { pending, resumed, voices }
  })
  await page.addInitScript(() => {
    let visible = true
    let holding = true
    let release = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const probe: Window['audioProbe'] = {
      release,
      visible(value) {
        visible = value
        document.dispatchEvent(new Event('visibilitychange'))
      },
      pending: false,
      resumed: false,
      voices: 0,
    }
    window.audioProbe = probe
    Object.defineProperty(document, 'hidden', { get: () => !visible })
    Object.defineProperty(document, 'visibilityState', { get: () => visible ? 'visible' : 'hidden' })
    const NativeAudioContext = window.AudioContext
    class DelayedAudioContext extends NativeAudioContext {
      override get state(): AudioContextState {
        return holding ? 'suspended' : super.state
      }
      override async resume() {
        probe.pending = true
        await gate
        holding = false
        await super.resume()
        probe.resumed = true
      }
      override createOscillator() {
        probe.voices += 1
        return super.createOscillator()
      }
    }
    Object.defineProperty(window, 'AudioContext', { value: DelayedAudioContext })
  })
  await gotoShowroom(page)
  await page.locator('header nav a[href="#gallery"]').click()
  const trigger = page.locator('[data-enter-darkroom="audio-spectrum-stage"]')
  await trigger.click()
  await expect(page.locator('[data-gallery-shared-canvas]')).toHaveAttribute(
    'data-exhibit-frame-ready', 'audio-spectrum-stage', { timeout: sceneReadyTimeout },
  )
  const controls = page.locator('[data-darkroom-inspector] [data-audio-stage-controls]')
  const play = controls.locator('[data-audio-stage-play]')
  await play.click()
  await expect(controls).toHaveAttribute('data-audio-stage-phase', 'starting')
  await expect.poll(async () => (await read()).pending).toBe(true)
  await page.evaluate(() => {
    const probe = window.audioProbe
    probe.visible(false)
    probe.release()
  })
  await expect(controls).toHaveAttribute('data-audio-stage-phase', 'idle')
  await expect.poll(async () => (await read()).resumed).toBe(true)
  await page.evaluate(() => window.audioProbe.visible(true))
  await expect(controls).toHaveAttribute('data-audio-stage-phase', 'idle')
  expect((await read()).voices).toBe(0)
  await play.click()
  await expect(controls).toHaveAttribute('data-audio-stage-phase', 'playing')
  await expect.poll(async () => (await read()).voices).toBeGreaterThan(0)
})
