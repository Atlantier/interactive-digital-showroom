import { useLayoutEffect } from 'react'

export function useVisibleViewport() {
  useLayoutEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport
    const heightProperty = '--showroom-viewport-height'
    const topProperty = '--showroom-viewport-top'
    const bottomProperty = '--showroom-viewport-bottom'
    let previous: [number, number, number] | undefined
    let revealFrame = 0

    const sync = () => {
      // Pinch zoom changes the visual viewport without reflowing the page.
      const fitVisualViewport = viewport && Math.abs(viewport.scale - 1) < 0.01
      const top = fitVisualViewport ? Math.max(0, Math.round(viewport.offsetTop)) : 0
      const height = Math.round(fitVisualViewport ? viewport.height : window.innerHeight)
      const bottom = Math.max(0, window.innerHeight - top - height)
      if (previous && previous[0] === height && previous[1] === top && previous[2] === bottom) return
      const shrank = previous !== undefined && previous[0] - height > 1
      previous = [height, top, bottom]
      root.style.setProperty(heightProperty, `${height}px`)
      root.style.setProperty(topProperty, `${top}px`)
      root.style.setProperty(bottomProperty, `${bottom}px`)
      root.toggleAttribute('data-short-viewport', height <= 400)

      const focused = document.activeElement
      if (shrank && focused instanceof HTMLInputElement && focused.closest('.showroom-viewport-overlay')) {
        window.cancelAnimationFrame(revealFrame)
        revealFrame = window.requestAnimationFrame(() => {
          // Let the resized overlay and its scroll regions lay out before revealing the input.
          revealFrame = window.requestAnimationFrame(() => {
            if (document.activeElement !== focused) return
            focused.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
          })
        })
      }
    }

    sync()
    window.addEventListener('resize', sync)
    viewport?.addEventListener('resize', sync)
    viewport?.addEventListener('scroll', sync)
    return () => {
      window.removeEventListener('resize', sync)
      viewport?.removeEventListener('resize', sync)
      viewport?.removeEventListener('scroll', sync)
      window.cancelAnimationFrame(revealFrame)
      root.style.removeProperty(heightProperty)
      root.style.removeProperty(topProperty)
      root.style.removeProperty(bottomProperty)
      root.removeAttribute('data-short-viewport')
    }
  }, [])
}
