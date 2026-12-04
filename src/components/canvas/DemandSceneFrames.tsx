import { useThree } from '@react-three/fiber'
import type { MotionValue } from 'framer-motion'
import { useEffect } from 'react'

const events = [
  'pointermove', 'pointerdown', 'pointerout',
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'resize', 'blur',
] as const

export function DemandSceneFrames({ enabled, progress }: {
  enabled: boolean
  progress?: MotionValue<number>
}) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    if (!enabled) return
    const requestFrame = () => invalidate()
    for (const event of events) window.addEventListener(event, requestFrame, { passive: true })
    const unsubscribe = progress?.on('change', requestFrame)
    requestFrame()
    return () => {
      for (const event of events) window.removeEventListener(event, requestFrame)
      unsubscribe?.()
    }
  }, [enabled, invalidate, progress])

  return null
}
