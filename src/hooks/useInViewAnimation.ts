import type { GraphicsOwner } from '../utils/graphicsContexts'
import { useGraphicsContextLoss } from './useGraphicsRuntime'
import { usePageVisibility } from './usePageVisibility'
import { useGalleryUiStore } from '../store/gallery/hooks'
import { useEffect, useState, type RefObject } from 'react'

interface UseInViewAnimationOptions {
  rootMargin?: string
  threshold?: number
  enabled?: boolean
  foreground?: boolean
  graphicsOwner?: GraphicsOwner
}

export function useInViewAnimation<T extends HTMLElement>(
  ref: RefObject<T | null>,
  {
    rootMargin = '0px',
    threshold = 0.01,
    enabled = true,
    foreground = false,
    graphicsOwner,
  }: UseInViewAnimationOptions = {},
) {
  const contextLoss = useGraphicsContextLoss(graphicsOwner)
  const pageVisible = usePageVisibility()
  const covered = useGalleryUiStore(
    (state) => state.activeExhibitId !== null || state.activeCaseStudyId !== null,
  )
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (!enabled) {
      setInView(false)
      return
    }
    const element = ref.current
    if (!element) return

    element.dataset.inViewAnimation = 'false'
    const observer = new IntersectionObserver(
      ([entry]) => {
        const nextInView = entry.isIntersecting
        element.dataset.inViewAnimation = String(nextInView)
        setInView((current) => (current === nextInView ? current : nextInView))
      },
      {
        threshold,
        rootMargin,
      },
    )

    observer.observe(element)
    return () => {
      observer.disconnect()
      delete element.dataset.inViewAnimation
    }
  }, [enabled, ref, rootMargin, threshold])

  return inView && pageVisible && contextLoss === 0 && (foreground || !covered)
}
