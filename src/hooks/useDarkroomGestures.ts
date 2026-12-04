import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type { ExhibitMeta } from '../store/gallery/catalog'
import type {
  GalleryPointerState,
  OrbitCameraState,
} from '../components/gallery/gallerySceneTypes'

export type InteractionMode = 'interact' | 'orbit' | 'pan'
interface DragState {
  pointerId: number
  x: number
  y: number
  mode: 'none' | 'force' | 'optical' | 'orbit' | 'pan'
}
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

export function useDarkroomGestures({
  exhibit,
  pointer,
  orbit,
  drag,
  interactionMode,
}: {
  exhibit: RefObject<ExhibitMeta | null>
  pointer: RefObject<GalleryPointerState>
  orbit: RefObject<OrbitCameraState>
  drag: RefObject<DragState>
  interactionMode: InteractionMode
}) {
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef({ distance: 0, x: 0, y: 0 })
  const pointers = touches.current
  const tap = useRef<{ id: number; x: number; y: number } | null>(null)
  const clickEligible = useRef(false)
  const id = exhibit.current?.id
  useEffect(
    () => () => {
      pointers.clear()
      tap.current = null
      clickEligible.current = false
      pointer.current.dragging = false
      pointer.current.forceActive = false
      drag.current.mode = 'none'
    },
    [id, pointers, pointer, drag],
  )
  const updatePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const u = clamp(
      ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
      -1,
      1,
    )
    const v = clamp(
      1 - ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2,
      -1,
      1,
    )
    Object.assign(pointer.current, { u, v, active: true })
    event.currentTarget.style.setProperty('--gallery-pointer-x', `${(u + 1) * 50}%`)
    event.currentTarget.style.setProperty('--gallery-pointer-y', `${(1 - v) * 50}%`)
  }
  const measurePinch = () => {
    const [a, b] = [...pointers.values()]
    return a && b
      ? {
          distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
        }
      : null
  }
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('button,input,a')) return
    if (event.button !== 0 && event.button !== 2) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    clickEligible.current = false
    tap.current =
      event.button === 0 && !event.altKey && interactionMode === 'interact'
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : null
    const multi = measurePinch()
    if (multi) {
      tap.current = null
      pinch.current = multi
      pointer.current.forceActive = false
      return
    }
    const special =
      exhibit.current?.id === 'ray-bounce-maze'
        ? 'optical'
        : exhibit.current?.id === 'particle-morph'
          ? 'force'
          : 'orbit'
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      mode:
        event.button === 2 || interactionMode === 'pan'
          ? 'pan'
          : event.altKey || interactionMode === 'orbit'
            ? 'orbit'
            : special,
    }
    pointer.current.dragging = true
    pointer.current.forceActive = drag.current.mode === 'force'
    event.currentTarget.dataset.dragging = 'true'
    event.currentTarget.dataset.galleryDragMode = drag.current.mode
    updatePointer(event)
  }
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      tap.current &&
      Math.hypot(event.clientX - tap.current.x, event.clientY - tap.current.y) > 6
    )
      tap.current = null
    updatePointer(event)
    if (pointers.has(event.pointerId))
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const multi = measurePinch()
    if (multi) {
      orbit.current.distance = clamp(
        (orbit.current.distance * pinch.current.distance) / multi.distance,
        2.3,
        8.4,
      )
      orbit.current.panX -= (multi.x - pinch.current.x) * orbit.current.distance * 0.0018
      orbit.current.panY += (multi.y - pinch.current.y) * orbit.current.distance * 0.0018
      pinch.current = multi
      event.currentTarget.dataset.cameraDistance = orbit.current.distance.toFixed(3)
      return
    }
    const current = drag.current
    if (current.pointerId !== event.pointerId || current.mode === 'none') return
    const dx = event.clientX - current.x,
      dy = event.clientY - current.y
    current.x = event.clientX
    current.y = event.clientY
    if (current.mode === 'orbit') {
      orbit.current.yaw -= dx * 0.005
      orbit.current.pitch = clamp(orbit.current.pitch - dy * 0.0045, -1.05, 1.05)
    }
    if (current.mode === 'pan') {
      orbit.current.panX -= dx * orbit.current.distance * 0.0018
      orbit.current.panY += dy * orbit.current.distance * 0.0018
    }
    event.currentTarget.dataset.cameraYaw = orbit.current.yaw.toFixed(4)
    event.currentTarget.dataset.cameraPanX = orbit.current.panX.toFixed(4)
  }
  const releasePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.type === 'pointerup') {
      const activate = tap.current?.id === event.pointerId && pointers.size === 1
      clickEligible.current = activate
      if (
        activate &&
        ['plasma-reactor', 'neural-pulse-sandbox', 'gpu-compute-matrix'].includes(
          exhibit.current?.id ?? '',
        )
      )
        pointer.current.impulse += 1
    }
    if (event.type === 'pointercancel') clickEligible.current = false
    tap.current = null
    pointers.delete(event.pointerId)
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    if (pointers.size === 1) {
      const [remaining] = pointers.entries()
      if (remaining)
        drag.current = {
          pointerId: remaining[0],
          x: remaining[1].x,
          y: remaining[1].y,
          mode: 'orbit',
        }
    } else drag.current.mode = 'none'
    pointer.current.dragging = pointers.size > 0
    pointer.current.forceActive = false
    event.currentTarget.dataset.dragging = String(pointer.current.dragging)
    event.currentTarget.dataset.galleryDragMode = drag.current.mode
  }
  const handlePointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      releasePointer(event)
      pointer.current.active = false
    }
  }
  return {
    consumeClick: () => {
      const eligible = clickEligible.current
      clickEligible.current = false
      return eligible
    },
    handlePointerDown,
    handlePointerMove,
    releasePointer,
    handlePointerLeave,
  }
}
