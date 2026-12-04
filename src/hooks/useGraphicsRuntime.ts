import { useSyncExternalStore } from 'react'
import {
  getGraphicsRuntimeSnapshot,
  subscribeGraphicsRuntime,
} from '../utils/graphicsRuntime'
import { getContextLoss, subscribeContexts, type GraphicsOwner } from '../utils/graphicsContexts'

export function useGraphicsContextLoss(owner: GraphicsOwner | undefined) {
  return useSyncExternalStore(
    subscribeContexts,
    () => owner ? getContextLoss(owner) : 0,
    () => 0,
  )
}

export function useGraphicsRuntime() {
  return useSyncExternalStore(
    subscribeGraphicsRuntime,
    getGraphicsRuntimeSnapshot,
    getGraphicsRuntimeSnapshot,
  )
}
