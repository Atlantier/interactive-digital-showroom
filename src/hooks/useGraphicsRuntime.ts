import { useSyncExternalStore } from 'react'
import {
  getGraphicsRuntimeSnapshot,
  subscribeGraphicsRuntime,
} from '../utils/graphicsRuntime'

export function useGraphicsRuntime() {
  return useSyncExternalStore(
    subscribeGraphicsRuntime,
    getGraphicsRuntimeSnapshot,
    getGraphicsRuntimeSnapshot,
  )
}
