import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { gotoShowroom } from '../helpers'

interface BrowserProfile {
  firstTextMs: number | null
  firstHeroDrawMs: number | null
  openedAt: Record<string, number>
  readyMs: Record<string, number>
  darkroomDrawFrames: number
  audio: { started: number; ended: number }
  setVisible: (visible: boolean) => void
}

declare global {
  interface Window {
    showroomProfile: BrowserProfile
  }
}

const ids = [
  'prism-caustics',
  'laser-scan-hologram',
  'particle-morph',
  'plasma-reactor',
  'ray-bounce-maze',
  'audio-spectrum-stage',
  'neural-pulse-sandbox',
  'gpu-compute-matrix',
] as const

async function prepareProbe(page: Page) {
  await page.addInitScript(() => {
    let visible = true
    const profile: BrowserProfile = {
      firstTextMs: null,
      firstHeroDrawMs: null,
      openedAt: {},
      readyMs: {},
      darkroomDrawFrames: 0,
      audio: { started: 0, ended: 0 },
      setVisible(next) {
        visible = next
        document.dispatchEvent(new Event('visibilitychange'))
      },
    }
    window.showroomProfile = profile
    Object.defineProperty(document, 'visibilityState', { get: () => visible ? 'visible' : 'hidden' })
    Object.defineProperty(document, 'hidden', { get: () => !visible })

    const sampleText = () => {
      const heading = document.querySelector<HTMLElement>('h1')
      if (heading?.textContent?.trim() && heading.getBoundingClientRect().height > 0 &&
          Number(window.getComputedStyle(heading).opacity) > 0) {
        profile.firstTextMs = performance.now()
        return
      }
      requestAnimationFrame(sampleText)
    }
    requestAnimationFrame(sampleText)

    const prototype = WebGL2RenderingContext.prototype
    let lastDarkroomFrame: CSSNumberish | null = null
    for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const original = Reflect.get(prototype, method)
      if (typeof original !== 'function') continue
      Object.defineProperty(prototype, method, {
        configurable: true,
        value: function (this: WebGL2RenderingContext, ...args: unknown[]) {
          const result: unknown = Reflect.apply(original, this, args)
          if (profile.firstHeroDrawMs === null && this.canvas instanceof HTMLCanvasElement &&
              this.canvas.closest('[data-scene-canvas]')) {
            profile.firstHeroDrawMs = performance.now()
          }
          if (this.canvas instanceof HTMLCanvasElement && this.canvas.closest('[data-gallery-shared-canvas]')) {
            const frame = document.timeline.currentTime
            if (frame !== lastDarkroomFrame) {
              lastDarkroomFrame = frame
              profile.darkroomDrawFrames += 1
            }
          }
          return result
        },
      })
    }

    document.addEventListener('click', (event) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const id = target.closest<HTMLElement>('[data-enter-darkroom]')?.dataset.enterDarkroom
      if (id) profile.openedAt[id] = performance.now()
    }, true)

    new MutationObserver((changes) => {
      for (const { target } of changes) {
        if (!(target instanceof HTMLElement)) continue
        const id = target.dataset.exhibitFrameReady
        if (id && profile.openedAt[id] !== undefined) {
          profile.readyMs[id] = performance.now() - profile.openedAt[id]
        }
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-exhibit-frame-ready'],
    })

    const instrumented = new WeakSet<AudioScheduledSourceNode>()
    for (const type of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
      const start = Reflect.get(type, 'start')
      Object.defineProperty(type, 'start', {
        configurable: true,
        value: function (this: AudioScheduledSourceNode, ...args: unknown[]) {
          if (!instrumented.has(this)) {
            profile.audio.started += 1
            instrumented.add(this)
            this.addEventListener('ended', () => { profile.audio.ended += 1 }, { once: true })
          }
          return Reflect.apply(start, this, args)
        },
      })
    }
  })
}

async function framePacing(page: Page) {
  return page.evaluate(async () => {
    const intervals: number[] = []
    await new Promise<void>((resolve) => {
      let start = 0
      let previous = 0
      const sample = (now: number) => {
        if (start === 0) start = now
        if (previous !== 0) intervals.push(now - previous)
        previous = now
        if (now - start >= 900) resolve()
        else requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    intervals.sort((a, b) => a - b)
    return {
      frames: intervals.length,
      p50Ms: intervals[Math.floor(intervals.length * 0.5)],
      p95Ms: intervals[Math.floor(intervals.length * 0.95)],
    }
  })
}

async function rendererSample(page: Page, host: string) {
  return page.locator(`${host} canvas`).evaluate((element) => {
    const canvas = element as HTMLCanvasElement
    const gl = canvas.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: info ? String(gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null,
      contexts: Number(document.documentElement.dataset.webglContextCount ?? 0),
      geometries: canvas.dataset.renderGeometries ? Number(canvas.dataset.renderGeometries) : null,
      textures: canvas.dataset.renderTextures ? Number(canvas.dataset.renderTextures) : null,
    }
  })
}

async function showGallery(page: Page) {
  await page.locator('header nav a[href="#gallery"]').click()
  await expect(page.locator('[data-gallery-section]')).toBeVisible()
}

async function openExhibit(page: Page, id: string) {
  await page.locator(`[data-enter-darkroom="${id}"]`).click({ timeout: 35_000 })
  await expect(page.locator('[data-gallery-shared-canvas]'))
    .toHaveAttribute('data-exhibit-frame-ready', id, { timeout: 35_000 })
}

async function closeExhibit(page: Page) {
  await page.getByRole('button', { name: 'Close optical darkroom', exact: true }).click()
  await expect(page.locator('[data-gallery-shared-canvas] canvas')).toHaveCount(0)
}

async function snapshotResources(page: Page) {
  return page.evaluate(() => ({
    contexts: Number(document.documentElement.dataset.webglContextCount ?? 0),
    darkroomCanvases: document.querySelectorAll('[data-gallery-shared-canvas] canvas').length,
    audio: { ...window.showroomProfile.audio },
  }))
}

async function retainedResources(page: Page, cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage')
  const [resources, heap, dom] = await Promise.all([
    snapshotResources(page),
    cdp.send('Runtime.getHeapUsage'),
    cdp.send('Memory.getDOMCounters'),
  ])
  return { ...resources, heap, dom }
}

async function sampleExhibitResources(page: Page) {
  const host = '[data-gallery-shared-canvas]'
  await expect(page.locator(`${host} canvas`)).toHaveAttribute('data-render-geometries', /^\d+$/)
  return rendererSample(page, host)
}

test('profiles cold entry, first usable exhibit, and pacing across the eight exhibits', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }))
  await prepareProbe(page)
  await gotoShowroom(page)
  await expect.poll(() => page.evaluate(() => window.showroomProfile.firstHeroDrawMs ?? 0), { timeout: 20_000 })
    .toBeGreaterThan(0)
  const heroPacing = await framePacing(page)
  const hero = await rendererSample(page, '[data-scene-canvas]')
  const expectedRenderer = process.env.SHOWROOM_PERF_EXPECT_RENDERER
  if (expectedRenderer) expect(hero.renderer).toContain(expectedRenderer)
  const cold = await page.evaluate(() => ({
    firstTextMs: window.showroomProfile.firstTextMs,
    firstHeroDrawMs: window.showroomProfile.firstHeroDrawMs,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
  }))
  expect(cold.firstTextMs).not.toBeNull()
  expect(cold.firstTextMs ?? Infinity).toBeLessThan(5_000)
  expect(cold.firstHeroDrawMs ?? Infinity).toBeLessThan(12_000)
  const samples = []
  await page.locator('header nav a[href="#architecture"]').click()
  const architecture = page.locator('[data-architecture-sticky]')
  await expect(architecture.locator('canvas')).toBeAttached({ timeout: 20_000 })
  const architecturePacing = await framePacing(page)
  const architectureResources = await rendererSample(page, '[data-architecture-sticky]')
  await showGallery(page)
  for (const id of ids) {
    await openExhibit(page, id)
    const readyMs = await page.evaluate((exhibit) => window.showroomProfile.readyMs[exhibit], id)
    expect(readyMs).toBeGreaterThanOrEqual(0)
    expect(readyMs).toBeLessThan(25_000)
    const pacing = await framePacing(page)
    const resources = await rendererSample(page, '[data-gallery-shared-canvas]')
    samples.push({ id, readyMs, pacing, resources })
    if (id === 'prism-caustics') {
      await page.locator('[data-param-number="ior"]').fill('2.55')
      await page.locator('[data-param-number="ior"]').press('Enter')
      await expect(page.locator('[data-darkroom-param="ior"]')).toHaveValue('2.55')
    }
    await closeExhibit(page)
  }
  await testInfo.attach('Showroom graphics profile', {
    body: JSON.stringify({ cold, hero, heroPacing, architecturePacing, architectureResources, samples }, null, 2),
    contentType: 'application/json',
  })
})

test('records reduced-motion drawing cadence across all eight exhibits', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }))
  await prepareProbe(page)
  await gotoShowroom(page)
  await showGallery(page)
  const canvas = page.locator('[data-gallery-shared-canvas]')
  const countFrames = () => page.evaluate(async () => {
    // Let motion preference changes settle before the idle sample.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 300))
    const started = window.showroomProfile.darkroomDrawFrames
    await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
    return window.showroomProfile.darkroomDrawFrames - started
  })
  const samples = []
  for (const id of ids) {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openExhibit(page, id)
    await expect(canvas).toHaveAttribute('data-gallery-frameloop', 'always')
    const normal = await countFrames()
    expect(normal, id).toBeGreaterThan(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(canvas).toHaveAttribute('data-gallery-frameloop', 'demand')
    const reduced = await countFrames()
    expect(reduced, id).toBeGreaterThan(0)
    expect(reduced, id).toBeLessThanOrEqual(22)
    if (id === 'audio-spectrum-stage') {
      const controls = page.locator('[data-darkroom-inspector] [data-audio-stage-controls]')
      await controls.locator('[data-audio-stage-play]').click()
      await expect(controls).toHaveAttribute('data-audio-stage-playing', 'true')
      await expect.poll(async () => (await snapshotResources(page)).audio.started).toBeGreaterThan(0)
    }
    samples.push({ id, normal, reduced })
    await closeExhibit(page)
  }
  await testInfo.attach('Darkroom drawing cadence', {
    body: JSON.stringify({ sampleMs: 900, samples }, null, 2),
    contentType: 'application/json',
  })
})

test('cycles exhibits and audio across extended sessions with page suspension', async ({ page }, testInfo) => {
  const durationSeconds = Number(process.env.SHOWROOM_LONG_RUN_SECONDS ?? 0)
  test.skip(!Number.isFinite(durationSeconds) || durationSeconds <= 0, 'Set SHOWROOM_LONG_RUN_SECONDS for the soak run')
  test.setTimeout((durationSeconds + 180) * 1_000)
  await page.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }))
  await prepareProbe(page)
  await gotoShowroom(page)
  const expectedRenderer = process.env.SHOWROOM_PERF_EXPECT_RENDERER
  await expect(page.locator('[data-scene-canvas] canvas')).toBeAttached()
  if (expectedRenderer) expect((await rendererSample(page, '[data-scene-canvas]')).renderer).toContain(expectedRenderer)
  await showGallery(page)
  for (const id of ids) {
    await openExhibit(page, id)
    await closeExhibit(page)
  }
  const cdp = await page.context().newCDPSession(page)
  const startedAt = Date.now()
  const baseline = await retainedResources(page, cdp)
  const checkpoints = [{ elapsedSeconds: 0, exhibits: {}, ...baseline }]
  let cycles = 0
  try {
    do {
      const exhibits: Record<string, Awaited<ReturnType<typeof sampleExhibitResources>>> = {}
      for (const id of ids) {
        await openExhibit(page, id)
        exhibits[id] = await sampleExhibitResources(page)
        if (id === 'audio-spectrum-stage') {
          const controls = page.locator('[data-darkroom-inspector] [data-audio-stage-controls]')
          const startedBefore = (await snapshotResources(page)).audio.started
          await controls.locator('[data-audio-stage-play]').click()
          await expect(controls).toHaveAttribute('data-audio-stage-playing', 'true')
          await expect.poll(async () => (await snapshotResources(page)).audio.started).toBeGreaterThan(startedBefore)
          await page.evaluate(() => window.showroomProfile.setVisible(false))
          await expect(controls).toHaveAttribute('data-audio-stage-playing', 'false')
          await cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
          await new Promise((resolve) => setTimeout(resolve, 750))
          await cdp.send('Page.setWebLifecycleState', { state: 'active' })
          await page.evaluate(() => window.showroomProfile.setVisible(true))
          await expect(controls).toHaveAttribute('data-audio-stage-playing', 'false')
          await expect.poll(async () => {
            const { audio } = await snapshotResources(page)
            return audio.started - audio.ended
          }).toBe(0)
        }
        await closeExhibit(page)
      }
      const current = await retainedResources(page, cdp)
      expect(current.contexts).toBeLessThanOrEqual(baseline.contexts)
      expect(current.darkroomCanvases).toBe(0)
      cycles += 1
      checkpoints.push({ elapsedSeconds: (Date.now() - startedAt) / 1_000, exhibits, ...current })
      console.info(`Soak cycle ${cycles}, ${checkpoints.at(-1)?.elapsedSeconds.toFixed(1)} s, ${current.contexts} contexts, ${current.dom.jsEventListeners} listeners after GC`)
    } while (Date.now() - startedAt < durationSeconds * 1_000)
  } finally {
    await cdp.detach()
    await testInfo.attach('Showroom resource soak', {
      body: JSON.stringify({ durationSeconds, cycles, checkpoints }, null, 2),
      contentType: 'application/json',
    })
  }
})
