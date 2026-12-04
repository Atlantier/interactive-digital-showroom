import { useSyncExternalStore } from 'react'
import { prefersReducedMotion, subscribeReducedMotion } from '../utils/motionPreferences'

export function useReducedMotionPreference() {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false)
}
