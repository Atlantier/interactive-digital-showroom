import { useGalleryStore } from '../store/useGalleryStore'
import { stopAudioPlayback } from './audioPlayback'
const GRAPHICS_RUNTIME_STORAGE_KEY = 'node01:graphics-runtime-disabled'

type GraphicsFallbackReason = 'render-error' | 'context-loss' | 'manual'

interface GraphicsRuntimeSnapshot {
  disabled: boolean
  reason: GraphicsFallbackReason | null
}

const DEFAULT_SNAPSHOT: GraphicsRuntimeSnapshot = {
  disabled: false,
  reason: null,
}

let snapshot = readInitialGraphicsRuntime()
const listeners = new Set<() => void>()

function getSessionStorage() {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function parseGraphicsRuntimeSnapshot(
  value: string | null,
): GraphicsRuntimeSnapshot {
  if (!value) return DEFAULT_SNAPSHOT

  try {
    const parsed = JSON.parse(value) as {
      disabled?: unknown
      reason?: unknown
    }
    if (parsed.disabled !== true) return DEFAULT_SNAPSHOT
    const reason: GraphicsFallbackReason =
      parsed.reason === 'render-error' ||
      parsed.reason === 'context-loss' ||
      parsed.reason === 'manual'
        ? parsed.reason
        : 'manual'
    return { disabled: true, reason }
  } catch {
    return DEFAULT_SNAPSHOT
  }
}

function readGraphicsRuntimeSnapshot(): GraphicsRuntimeSnapshot {
  try {
    return parseGraphicsRuntimeSnapshot(
      getSessionStorage()?.getItem(GRAPHICS_RUNTIME_STORAGE_KEY) ?? null,
    )
  } catch {
    return DEFAULT_SNAPSHOT
  }
}

function readInitialGraphicsRuntime(): GraphicsRuntimeSnapshot {
  const stored = readGraphicsRuntimeSnapshot()
  if (stored.disabled || typeof document === 'undefined') return stored

  const probe = document.createElement('canvas')
  probe.width = 1
  probe.height = 1
  try {
    const context = probe.getContext('webgl2', { antialias: false })
    if (!context) return { disabled: true, reason: 'render-error' }
    context.getExtension('WEBGL_lose_context')?.loseContext()
    return stored
  } catch {
    return { disabled: true, reason: 'render-error' }
  }
}

function emit() {
  listeners.forEach((listener) => {
    listener()
  })
}

export function getGraphicsRuntimeSnapshot() {
  return snapshot
}

export function subscribeGraphicsRuntime(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function disable3D(reason: GraphicsFallbackReason = 'manual') {
  const storage = getSessionStorage()
  let persisted = false

  try {
    storage?.setItem(
      GRAPHICS_RUNTIME_STORAGE_KEY,
      JSON.stringify({ disabled: true, reason }),
    )
    persisted = storage !== null
  } catch {
    persisted = false
  }

  const gallery = useGalleryStore.getState()
  gallery.stopOpticalTour()
  gallery.setActiveExhibitId(null)
  stopAudioPlayback()
  snapshot = { disabled: true, reason }
  emit()
  return persisted
}

export function enable3D() {
  try {
    getSessionStorage()?.removeItem(GRAPHICS_RUNTIME_STORAGE_KEY)
  } catch {
    // The in-memory state still restores 3D for the current document.
  }
  snapshot = DEFAULT_SNAPSHOT
  emit()
}
