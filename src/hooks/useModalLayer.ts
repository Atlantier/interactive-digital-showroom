import { useLayoutEffect, useState, useSyncExternalStore } from 'react'

export const MODAL_LEVEL = {
  navigation: 50,
  darkroom: 110,
  panel: 180,
  command: 190,
  recovery: 230,
} as const

const layerStack: { level: number }[] = []
const listeners = new Set<() => void>()

function notifyLayers() {
  listeners.forEach((listener) => {
    listener()
  })
}

export function hasHigherModalLayer(level: number) {
  return getTopModalLevel() > level
}

function getTopModalLevel() {
  return layerStack.at(-1)?.level ?? 0
}

function subscribeLayers(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useTopModalLevel() {
  return useSyncExternalStore(subscribeLayers, getTopModalLevel, () => 0)
}

export function useModalLayer(active: boolean, level: number) {
  const [isTopLayer, setIsTopLayer] = useState(false)

  useLayoutEffect(() => {
    if (!active) return
    const layer = { level }

    const updateTopState = () => {
      setIsTopLayer(layerStack.at(-1) === layer)
    }

    layerStack.push(layer)
    layerStack.sort((first, second) => first.level - second.level)
    listeners.add(updateTopState)
    notifyLayers()

    return () => {
      listeners.delete(updateTopState)
      const index = layerStack.indexOf(layer)
      if (index >= 0) layerStack.splice(index, 1)
      setIsTopLayer(false)
      notifyLayers()
    }
  }, [active, level])

  return active && isTopLayer
}
