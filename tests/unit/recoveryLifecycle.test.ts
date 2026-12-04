import { afterEach, describe, expect, it, vi } from 'vitest'
import { isComposingKey, isResourceLoadError, isGraphicsInitializationError } from '../../src/utils/recovery'
import {
  getContextLoss,
  getContextStatus,
  registerGraphicsContext,
} from '../../src/utils/graphicsContexts'
import { startAudioPlayback, stopAudioPlayback } from '../../src/utils/audioPlayback'
import { soundEngine } from '../../src/utils/soundEngine'
import { useGalleryStore } from '../../src/store/useGalleryStore'
import { useAppStore } from '../../src/store/useAppStore'
import { dismissNotification } from '../../src/utils/notifications'

afterEach(() => {
  stopAudioPlayback()
  dismissNotification()
  vi.restoreAllMocks()
})
describe('recovery and asynchronous lifecycles', () => {
  it('distinguishes a failed module from a render error', () => {
    expect(
      isResourceLoadError(new TypeError('Failed to fetch dynamically imported module')),
    ).toBe(true)
    expect(
      isResourceLoadError(new TypeError('error loading dynamically imported module')),
    ).toBe(true)
    expect(isResourceLoadError(new Error('Render failed'))).toBe(false)
  })
  it('identifies graphics initialization failures without blaming content rendering', () => {
    expect(isGraphicsInitializationError(new Error('Error creating WebGL context.'))).toBe(true)
    expect(isGraphicsInitializationError(new Error('Cannot read properties of null'))).toBe(false)
  })
  it('does not treat composition confirmation as an action key', () => {
    expect(isComposingKey({ isComposing: true })).toBe(true)
    expect(isComposingKey({ keyCode: 229 })).toBe(true)
    expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false)
  })
  it('clears a lost context when its canvas is removed', () => {
    const canvas = new EventTarget() as HTMLCanvasElement
    const unregister = registerGraphicsContext(canvas, 'hero')
    const event = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(getContextStatus()).toBe('lost')
    unregister()
    expect(getContextStatus()).toBe('idle')
  })
  it('reports a graphics context already lost when it registers', () => {
    const canvas = new EventTarget() as HTMLCanvasElement
    const unregister = registerGraphicsContext(canvas, 'architecture', true)
    expect(getContextStatus()).toBe('lost')
    unregister()
    expect(getContextStatus()).toBe('idle')
  })
  it('waits for every lost context before announcing restoration', () => {
    const a = new EventTarget() as HTMLCanvasElement,
      b = new EventTarget() as HTMLCanvasElement
    const cleanA = registerGraphicsContext(a, 'hero'),
      cleanB = registerGraphicsContext(b, 'darkroom')
    a.dispatchEvent(new Event('webglcontextlost'))
    expect(getContextLoss('hero')).toBeGreaterThan(0)
    expect(getContextLoss('darkroom')).toBe(0)
    b.dispatchEvent(new Event('webglcontextlost'))
    a.dispatchEvent(new Event('webglcontextrestored'))
    expect(getContextStatus()).toBe('lost')
    expect(getContextLoss('hero')).toBe(0)
    expect(getContextLoss('darkroom')).toBeGreaterThan(0)
    b.dispatchEvent(new Event('webglcontextrestored'))
    expect(getContextStatus()).toBe('restored')
    cleanA()
    cleanB()
  })
  it('keeps failed audio startup out of the playing state', async () => {
    vi.spyOn(soundEngine, 'startArpeggiator').mockResolvedValue(false)
    await startAudioPlayback()
    expect(useGalleryStore.getState().audioPlaybackState).toBe('error')
    expect(useGalleryStore.getState().audioStagePlaying).toBe(false)
  })
  it('ignores completion from a cancelled audio session', async () => {
    let finish: () => void = () => undefined
    let settings: unknown
    vi.spyOn(soundEngine, 'startArpeggiator').mockImplementation(
      (readSettings) =>
        new Promise<boolean>((resolve) => {
          finish = () => {
            settings = readSettings()
            resolve(settings !== null)
          }
        }),
    )
    const pending = startAudioPlayback()
    expect(useGalleryStore.getState().audioPlaybackState).toBe('starting')
    stopAudioPlayback()
    finish()
    await pending
    expect(settings).toBeNull()
    expect(useGalleryStore.getState().audioPlaybackState).toBe('idle')
    expect(useGalleryStore.getState().audioStagePlaying).toBe(false)
  })
  it('uses the current mute and tempo when audio finishes resuming', async () => {
    let finish: () => void = () => undefined
    let settings: unknown
    const gallery = useGalleryStore.getState()
    const app = useAppStore.getState()
    vi.spyOn(soundEngine, 'startArpeggiator').mockImplementation(
      (readSettings) =>
        new Promise<boolean>((resolve) => {
          finish = () => {
            settings = readSettings()
            resolve(settings !== null)
          }
        }),
    )
    try {
      app.setSoundEnabled(true)
      gallery.updateExhibitParam('audio-spectrum-stage', 'tempo', 92)
      const pending = startAudioPlayback()
      app.setSoundEnabled(false)
      gallery.updateExhibitParam('audio-spectrum-stage', 'tempo', 132)
      finish()
      await pending
      expect(settings).toEqual({ bpm: 132, muted: true })
      expect(useGalleryStore.getState().audioPlaybackState).toBe('playing')
    } finally {
      app.setSoundEnabled(app.soundEnabled)
      useGalleryStore.setState({ exhibits: gallery.exhibits })
    }
  })
  it('does not let an older audio completion stop a newer startup', async () => {
    const completions: Array<(value: boolean) => void> = []
    vi.spyOn(soundEngine, 'startArpeggiator').mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          completions.push(resolve)
        }),
    )
    const stop = vi.spyOn(soundEngine, 'stopArpeggiator')
    const first = startAudioPlayback()
    stopAudioPlayback()
    const second = startAudioPlayback()
    stop.mockClear()
    completions[0](true)
    await first
    expect(stop).not.toHaveBeenCalled()
    expect(useGalleryStore.getState().audioPlaybackState).toBe('starting')
    completions[1](true)
    await second
    expect(useGalleryStore.getState().audioPlaybackState).toBe('playing')
  })
})
