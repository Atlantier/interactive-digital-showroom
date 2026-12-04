import { useEffect } from 'react'
import {
  getSectionIdFromHash,
  navigateToSection,
} from '../../utils/sectionNavigation'
import { useSmoothScroll } from './SmoothScroll'

export function SectionHistoryController() {
  const lenis = useSmoothScroll()

  useEffect(() => {
    if (!lenis) return

    let scheduledFrame = 0
    const syncFromLocation = (event?: Event) => {
      window.cancelAnimationFrame(scheduledFrame)
      const { hash } = window.location
      const sectionId = getSectionIdFromHash(hash) ?? (!hash && event ? 'home' : null)
      if (!sectionId) return

      scheduledFrame = window.requestAnimationFrame(() => {
        navigateToSection(sectionId, {
          history: 'none',
          lenis,
        })
      })
    }

    syncFromLocation()
    window.addEventListener('popstate', syncFromLocation)
    window.addEventListener('hashchange', syncFromLocation)
    return () => {
      window.cancelAnimationFrame(scheduledFrame)
      window.removeEventListener('popstate', syncFromLocation)
      window.removeEventListener('hashchange', syncFromLocation)
    }
  }, [lenis])

  return null
}
