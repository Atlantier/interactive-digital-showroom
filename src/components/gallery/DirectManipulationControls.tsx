import { useEffect, useState, type RefObject } from 'react'
import { useI18n } from '../../i18n/useI18n'
import { DirectionalControls } from '../ui/DirectionalControls'
import type { GalleryPointerState } from './gallerySceneTypes'

export function DirectManipulationControls({
  pointerRef,
  particle = false,
}: {
  pointerRef: RefObject<GalleryPointerState>
  particle?: boolean
}) {
  const { t } = useI18n()
  const copy = t.gallery.darkroom
  const [gravity, setGravity] = useState(false)
  useEffect(
    () => () => {
      pointerRef.current.manualForceActive = false
    },
    [pointerRef],
  )
  const move = (dx: number, dy: number) => {
    const pointer = pointerRef.current
    pointer.u = Math.max(-1, Math.min(1, pointer.u + dx / 240))
    pointer.v = Math.max(-1, Math.min(1, pointer.v - dy / 240))
    pointer.active = true
  }
  return (
    <div className="mt-4 border border-white/10 p-3" data-direct-manipulation-controls>
      <DirectionalControls
        label={particle ? copy.gravityCenter : copy.crystalOrientation}
        onMove={move}
      />
      {particle ? (
        <button
          type="button"
          aria-pressed={gravity}
          onClick={() => {
            const next = !gravity
            setGravity(next)
            pointerRef.current.manualForceActive = next
            pointerRef.current.active = true
          }}
          className="mt-3 min-h-11 w-full border border-signal/35 bg-signal/5 px-3 text-sm text-frost"
        >
          {gravity ? copy.releaseGravity : copy.activateGravity}
        </button>
      ) : null}
    </div>
  )
}
