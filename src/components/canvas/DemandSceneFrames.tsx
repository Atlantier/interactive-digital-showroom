import { useThree } from '@react-three/fiber'
import type { MotionValue } from 'framer-motion'
import { useEffect } from 'react'

const events = [
  'pointermove', 'pointerdown', 'pointerout',
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'wheel', 'resize', 'blur',
] as const

export function DemandSceneFrames({ enabled, progress, intervalMs }: {
  enabled: boolean
  progress?: MotionValue<number>
  intervalMs?: number
}) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    if (!enabled) return
    const requestFrame = () => invalidate()
    for (const event of events) window.addEventListener(event, requestFrame, { passive: true })
    const unsubscribe = progress?.on('change', requestFrame)
    const timer = intervalMs === undefined ? undefined : window.setInterval(requestFrame, intervalMs)
    requestFrame()
    return () => {
      for (const event of events) window.removeEventListener(event, requestFrame)
      if (timer !== undefined) window.clearInterval(timer)
      unsubscribe?.()
    }
  }, [enabled, invalidate, progress, intervalMs])

  return null
}
