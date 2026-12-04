import { useEffect, useState } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { useAppStore } from '../../store/useAppStore'

export function AdaptivePerformanceMonitor() {
  const performanceTier = useAppStore((state) => state.performanceTier)
  const qualityMode = useAppStore((state) => state.qualityMode)
  const applyPerformanceDowngrade = useAppStore(
    (state) => state.applyPerformanceDowngrade,
  )

  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 1500)
    return () => window.clearTimeout(timer)
  }, [])
  if (performanceTier !== 'high' || qualityMode !== 'auto' || !settled) return null

  return (
    <PerformanceMonitor
      ms={500}
      iterations={4}
      threshold={0.99}
      bounds={() => [45, 60]}
      onDecline={applyPerformanceDowngrade}
    />
  )
}
