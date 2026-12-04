import { useLayoutEffect, useRef, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'details > summary:first-of-type',
  '[contenteditable="true"]',
  '[tabindex]',
].join(',')

function canReceiveFocus(element: HTMLElement) {
  if (
    !element.isConnected ||
    element.matches(':disabled') ||
    element.closest('[inert], [hidden], [aria-hidden="true"]')
  ) return false

  let details = element.parentElement?.closest('details:not([open])')
  while (details) {
    if (!details.querySelector(':scope > summary')?.contains(element)) return false
    details = details.parentElement?.closest('details:not([open])')
  }

  return element.getClientRects().length > 0 &&
    window.getComputedStyle(element).visibility === 'visible'
}

function tabbableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    .filter((element) => element.tabIndex >= 0 && canReceiveFocus(element))
}

interface FocusTrapOptions {
  enabled?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  getReturnFocus?: () => HTMLElement | null
}

export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  { enabled = true, initialFocusRef, getReturnFocus }: FocusTrapOptions = {},
) {
  const lastFocus = useRef<HTMLElement | null>(null)
  const returnFocus = useRef(getReturnFocus)
  returnFocus.current = getReturnFocus

  useLayoutEffect(() => {
    if (!active) return
    const previous = document.activeElement
    const container = containerRef.current
    lastFocus.current = null

    return () => {
      window.requestAnimationFrame(() => {
        const current = document.activeElement
        if (current !== document.body && !container?.contains(current)) return
        const target = previous instanceof HTMLElement &&
          previous !== document.body &&
          canReceiveFocus(previous)
          ? previous
          : returnFocus.current?.()
        if (target && canReceiveFocus(target)) target.focus({ preventScroll: true })
      })
    }
  }, [active, containerRef])

  useLayoutEffect(() => {
    if (!active || !enabled) return
    const container = containerRef.current
    if (!container) return

    const focusInitial = () => {
      if (!canReceiveFocus(container) || container.contains(document.activeElement)) return
      const previous = lastFocus.current
      const preferred = initialFocusRef?.current
      const target = [previous, preferred].find(
        (element): element is HTMLElement =>
          !!element && container.contains(element) && canReceiveFocus(element),
      ) ?? tabbableElements(container)[0] ?? container
      target.focus({ preventScroll: true })
    }

    const rememberFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && container.contains(event.target)) {
        lastFocus.current = event.target
      }
    }

    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented || !canReceiveFocus(container)) return
      const tabbable = tabbableElements(container)
      const first = tabbable[0]
      const last = tabbable.at(-1)
      const current = document.activeElement
      if (!container.contains(current) || !first ||
          (event.shiftKey ? current === first : current === last)) {
        event.preventDefault()
        const target = (event.shiftKey ? last : first) ?? container
        target.focus()
      }
    }

    container.addEventListener('focusin', rememberFocus)
    document.addEventListener('keydown', handleTab, true)
    focusInitial()
    const frame = window.requestAnimationFrame(focusInitial)

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleTab, true)
      container.removeEventListener('focusin', rememberFocus)
    }
  }, [active, containerRef, enabled, initialFocusRef])
}
