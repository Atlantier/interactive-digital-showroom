import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { MODAL_LEVEL, useModalLayer } from '../../hooks/useModalLayer'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useScrollLock } from '../../hooks/useScrollLock'
import { useBackgroundInert } from '../../hooks/useBackgroundInert'
import { useSmoothScroll } from '../layout/SmoothScroll'
import { useI18n } from '../../i18n/useI18n'
import { isComposingKey } from '../../utils/recovery'

export function OverlayDialog({
  title,
  titleId,
  children,
  onClose,
  level = MODAL_LEVEL.panel,
  getReturnFocus,
}: {
  title: string
  titleId: string
  children: ReactNode
  onClose: () => void
  level?: number
  getReturnFocus?: () => HTMLElement | null
}) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const top = useModalLayer(true, level)
  const lenis = useSmoothScroll()
  const { t } = useI18n()
  useFocusTrap(ref, true, { enabled: top, initialFocusRef: closeRef, getReturnFocus })
  useScrollLock(true, lenis)
  useBackgroundInert(true)
  useEffect(() => {
    if (!top) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isComposingKey(event)) return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [top, onClose])
  return createPortal(
    <div
      ref={ref}
      data-localized-portal
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      inert={!top ? true : undefined}
      aria-hidden={!top ? true : undefined}
      style={{ zIndex: level }}
      className="showroom-viewport-overlay grid grid-rows-[minmax(0,1fr)] place-items-center bg-black/75 p-3 sm:p-6"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-full w-full max-w-2xl flex-col border border-signal/25 bg-[#050a0f] shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 py-2">
          <h2 id={titleId} className="text-lg text-frost">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.common.closePanel}
            className="grid size-11 shrink-0 place-items-center"
          >
            <X size={18} />
          </button>
        </div>
        <div
          className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6"
          data-lenis-prevent
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
