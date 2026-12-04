import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Eye, EyeOff, ScanEye, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackgroundInert } from '../../hooks/useBackgroundInert'
import type { InteractionMode } from '../../hooks/useDarkroomGestures'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { MODAL_LEVEL, useModalLayer } from '../../hooks/useModalLayer'
import { useScrollLock } from '../../hooks/useScrollLock'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useGalleryStore } from '../../store/useGalleryStore'
import { isComposingKey } from '../../utils/recovery'
import { useSmoothScroll } from '../layout/SmoothScroll'
import { Tooltip } from '../ui/Tooltip'
import { DarkroomParameterPanel, type DarkroomTab } from './DarkroomParameterPanel'
import { DarkroomSceneStage } from './DarkroomSceneStage'
import { createGalleryPointerState } from './gallerySceneTypes'

function isInteractiveTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="tab"], [data-parameter-editor]',
      ),
    )
  )
}

export function DarkroomInspectorModal() {
  const { t } = useI18n()
  const [mobileTab, setMobileTab] = useState<DarkroomTab>('scene')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('interact')
  const activeExhibit = useGalleryStore(
    (state) =>
      state.exhibits.find((exhibit) => exhibit.id === state.activeExhibitId) ?? null,
  )
  const isTourActive = useGalleryStore((state) => state.isTourActive)
  const opticalTourPaused = useGalleryStore((state) => state.opticalTourPaused)
  const cinemaCleanView = useGalleryStore((state) => state.cinemaCleanView)
  const setCinemaCleanView = useGalleryStore((state) => state.setCinemaCleanView)
  const toggleCinemaCleanView = useGalleryStore((state) => state.toggleCinemaCleanView)
  const setActiveExhibitId = useGalleryStore((state) => state.setActiveExhibitId)
  const startOpticalTour = useGalleryStore((state) => state.startOpticalTour)
  const stopOpticalTour = useGalleryStore((state) => state.stopOpticalTour)
  const setOpticalTourPaused = useGalleryStore((state) => state.setOpticalTourPaused)
  const pauseForManualInput = () => {
    if (isTourActive) setOpticalTourPaused(true)
  }
  const toggleOpticalTourPaused = useGalleryStore(
    (state) => state.toggleOpticalTourPaused,
  )
  const setOpticalTourIndex = useGalleryStore((state) => state.setOpticalTourIndex)
  const stepActiveExhibit = useGalleryStore((state) => state.stepActiveExhibit)
  const dialogRef = useRef<HTMLDivElement>(null)
  const openerId = useRef(activeExhibit?.id)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const cleanExitButtonRef = useRef<HTMLButtonElement>(null)
  const pointerRef = useRef(createGalleryPointerState())
  const open = activeExhibit !== null
  const lenis = useSmoothScroll()
  const playSound = useInterfaceSound()
  const reducedMotion = useReducedMotion()
  const isTopLayer = useModalLayer(open, MODAL_LEVEL.darkroom)
  useFocusTrap(dialogRef, open, {
    enabled: isTopLayer,
    initialFocusRef: cinemaCleanView ? cleanExitButtonRef : closeButtonRef,
    getReturnFocus: () => document.querySelector<HTMLButtonElement>(
      `[data-enter-darkroom="${openerId.current}"]`,
    ),
  })
  useScrollLock(open, lenis)
  useBackgroundInert(open)
  const exhibitIndex = useGalleryStore((state) =>
    Math.max(
      0,
      state.exhibits.findIndex((exhibit) => exhibit.id === state.activeExhibitId),
    ),
  )
  const totalExhibits = useGalleryStore((state) => state.exhibits.length)

  const close = useCallback(() => {
    playSound('navigate')
    stopOpticalTour()
    setActiveExhibitId(null)
  }, [playSound, setActiveExhibitId, stopOpticalTour])

  const navigateExhibit = useCallback(
    (direction: 1 | -1) => {
      playSound('navigate')
      const galleryState = useGalleryStore.getState()
      if (galleryState.isTourActive) {
        const currentIndex = Math.max(
          0,
          galleryState.exhibits.findIndex(
            (exhibit) => exhibit.id === galleryState.activeExhibitId,
          ),
        )
        setOpticalTourIndex(
          (currentIndex + direction + galleryState.exhibits.length) %
            galleryState.exhibits.length,
        )
        return
      }
      stepActiveExhibit(direction)
    },
    [playSound, setOpticalTourIndex, stepActiveExhibit],
  )

  useEffect(() => {
    if (!open || !isTopLayer) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isComposingKey(event)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (cinemaCleanView) {
          setCinemaCleanView(false)
        } else {
          close()
        }
        return
      }
      if (
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isInteractiveTarget(event.target)
      ) {
        return
      }
      if (!event.shiftKey && event.key.toLocaleLowerCase() === 'h') {
        event.preventDefault()
        toggleCinemaCleanView()
        return
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        navigateExhibit(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    cinemaCleanView,
    close,
    isTopLayer,
    navigateExhibit,
    open,
    setCinemaCleanView,
    toggleCinemaCleanView,
  ])

  const renderModal = () => {
    if (!activeExhibit) return null
    const exhibitCopy = t.gallery.exhibits[activeExhibit.id]

    return (
      <motion.div
        ref={dialogRef}
        data-darkroom-inspector
        data-localized-portal
        role="dialog"
        aria-modal="true"
        aria-labelledby="darkroom-title"
        aria-hidden={!isTopLayer ? true : undefined}
        inert={!isTopLayer ? true : undefined}
        tabIndex={-1}
        data-darkroom-clean-view={cinemaCleanView ? 'true' : 'false'}
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24 }}
        style={{ zIndex: MODAL_LEVEL.darkroom }}
        className={cn(
          'showroom-viewport-overlay',
          cinemaCleanView
            ? 'bg-[#010204] backdrop-blur-none'
            : 'bg-[#010204]/96 backdrop-blur-2xl',
        )}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        <div
          aria-hidden="true"
          className={cn(
            'darkroom-grid pointer-events-none absolute inset-0 opacity-55',
            cinemaCleanView && 'hidden',
          )}
        />
        <p className="sr-only" aria-live="polite">
          {cinemaCleanView ? t.gallery.darkroom.cinemaCleanHint : ''}
        </p>
        {cinemaCleanView ? (
          <button
            ref={cleanExitButtonRef}
            type="button"
            data-darkroom-clean-exit
            aria-label={t.gallery.darkroom.cinemaCleanExit}
            title={t.gallery.darkroom.cinemaCleanExit}
            onClick={() => {
              setCinemaCleanView(false)
              playSound('toggle')
            }}
            className="absolute right-3 top-3 z-30 grid size-11 touch-manipulation place-items-center border border-white/[0.06] bg-black/25 text-white/25 opacity-40 backdrop-blur-md transition-[opacity,border-color,color] hover:border-white/20 hover:text-white/85 hover:opacity-100 focus-visible:border-white/30 focus-visible:text-white focus-visible:opacity-100 sm:right-4 sm:top-4"
          >
            <EyeOff size={13} strokeWidth={1.55} />
          </button>
        ) : null}
        {cinemaCleanView ? (
          <h2 id="darkroom-title" className="sr-only">
            {exhibitCopy.name}
          </h2>
        ) : null}
        <div
          data-darkroom-tab={mobileTab}
          data-panel-collapsed={sidebarCollapsed}
          data-clean={cinemaCleanView}
          className={cn(
            'darkroom-layout relative grid h-full',
            cinemaCleanView
              ? 'grid-cols-1 grid-rows-1'
              : 'grid-rows-[auto_minmax(280px,48svh)_minmax(0,1fr)] pb-[calc(76px+env(safe-area-inset-bottom))] lg:grid-cols-[minmax(0,1fr)_370px] lg:grid-rows-[72px_minmax(0,1fr)] sm:pb-[calc(92px+env(safe-area-inset-bottom))]',
          )}
        >
          {!cinemaCleanView ? (
            <div className="col-span-full flex min-w-0 flex-col items-stretch gap-2 border-b border-white/[0.08] bg-black/28 px-4 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <motion.span
                  layoutId={`exhibit-symbol-${activeExhibit.id}`}
                  className="grid size-8 shrink-0 place-items-center border border-[var(--vfx-secondary)]/28 bg-[var(--vfx-secondary)]/[0.055] text-[var(--vfx-secondary)]"
                >
                  <ScanEye size={15} strokeWidth={1.55} />
                </motion.span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-[12px] text-[var(--vfx-secondary)]">
                    <span>{t.gallery.darkroom.eyebrow}</span>
                    <span className="h-2 w-px bg-white/12" />
                    <span>
                      {String(exhibitIndex + 1).padStart(2, '0')} /{' '}
                      {String(totalExhibits).padStart(2, '0')}
                    </span>
                  </div>
                  <motion.h2
                    id="darkroom-title"
                    layoutId={`exhibit-title-${activeExhibit.id}`}
                    className="mt-1 text-base leading-tight text-frost sm:text-lg"
                  >
                    {exhibitCopy.name}
                    <span className="ml-2 hidden font-mono text-[12px] font-normal text-[var(--text-tertiary)] sm:inline">
                      {exhibitCopy.designation}
                    </span>
                  </motion.h2>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-1.5">
                <Tooltip label={t.gallery.darkroom.previous}>
                  <button
                    type="button"
                    aria-label={t.gallery.darkroom.previous}
                    title={t.gallery.darkroom.previous}
                    onClick={() => navigateExhibit(-1)}
                    className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-frost"
                  >
                    <ArrowLeft size={13} strokeWidth={1.6} />
                  </button>
                </Tooltip>
                <Tooltip label={t.gallery.darkroom.next}>
                  <button
                    type="button"
                    aria-label={t.gallery.darkroom.next}
                    title={t.gallery.darkroom.next}
                    onClick={() => navigateExhibit(1)}
                    className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-frost"
                  >
                    <ArrowRight size={13} strokeWidth={1.6} />
                  </button>
                </Tooltip>
                <Tooltip
                  label={
                    isTourActive
                      ? opticalTourPaused
                        ? t.gallery.tourDirector.resume
                        : t.gallery.tourDirector.pause
                      : t.gallery.tourDirector.launch
                  }
                >
                  <button
                    type="button"
                    data-darkroom-tour-toggle
                    aria-label={
                      isTourActive
                        ? opticalTourPaused
                          ? t.gallery.tourDirector.resume
                          : t.gallery.tourDirector.pause
                        : t.gallery.tourDirector.launch
                    }
                    aria-pressed={isTourActive}
                    onClick={() => {
                      if (isTourActive) {
                        toggleOpticalTourPaused()
                      } else {
                        startOpticalTour('darkroom', Boolean(reducedMotion))
                      }
                      playSound('toggle')
                    }}
                    className={
                      isTourActive
                        ? 'grid size-8 place-items-center border border-[var(--vfx-secondary)]/45 bg-[var(--vfx-secondary)]/10 text-[var(--vfx-secondary)]'
                        : 'grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-frost'
                    }
                  >
                    <Sparkles size={13} strokeWidth={1.6} />
                  </button>
                </Tooltip>
                <Tooltip label={t.gallery.darkroom.cinemaClean}>
                  <button
                    type="button"
                    data-darkroom-clean-toggle
                    aria-label={t.gallery.darkroom.cinemaClean}
                    title={t.gallery.darkroom.cinemaClean}
                    onClick={() => {
                      toggleCinemaCleanView()
                      playSound('toggle')
                    }}
                    className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-[var(--vfx-secondary)]/45 hover:text-[var(--vfx-secondary)]"
                  >
                    <Eye size={13} strokeWidth={1.6} />
                  </button>
                </Tooltip>
                <Tooltip label={t.gallery.darkroom.close}>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    aria-label={t.gallery.darkroom.close}
                    title={t.gallery.darkroom.close}
                    onClick={close}
                    className="ml-1 grid size-9 place-items-center border border-white/12 text-[var(--text-secondary)] transition-colors hover:border-white/30 hover:text-frost"
                  >
                    <X size={15} strokeWidth={1.6} />
                  </button>
                </Tooltip>
              </div>
            </div>
          ) : null}

          {!cinemaCleanView ? (
            <nav
              className="darkroom-tabs col-span-full grid grid-cols-3 gap-1 border-b border-white/10 bg-[#04080b] px-2 lg:hidden"
              role="tablist"
              aria-label={t.gallery.darkroom.panelTabs}
            >
              {(['scene', 'parameters', 'case'] as const).map((tab, index, tabs) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  data-darkroom-tab-button={tab}
                  id={`darkroom-tab-${tab}`}
                  aria-selected={mobileTab === tab}
                  aria-controls={
                    tab === 'scene' ? 'darkroom-scene-panel' : 'darkroom-sidebar'
                  }
                  tabIndex={mobileTab === tab ? 0 : -1}
                  onClick={() => setMobileTab(tab)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                      event.preventDefault()
                      event.stopPropagation()
                      const next =
                        tabs[(index + (event.key === 'ArrowRight' ? 1 : 2)) % 3]
                      setMobileTab(next)
                      event.currentTarget.parentElement
                        ?.querySelector<HTMLButtonElement>(
                          `[data-darkroom-tab-button="${next}"]`,
                        )
                        ?.focus()
                    }
                  }}
                  className="min-h-11 border-b-2 border-transparent px-2 text-sm aria-selected:border-signal aria-selected:text-frost text-mist"
                >
                  {t.gallery.darkroom.tabs[tab]}
                </button>
              ))}
            </nav>
          ) : null}
          <DarkroomSceneStage
            activeExhibit={activeExhibit}
            cinemaCleanView={cinemaCleanView}
            interactionMode={interactionMode}
            onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
            pauseForManualInput={pauseForManualInput}
            pointerRef={pointerRef}
            setInteractionMode={setInteractionMode}
            sidebarCollapsed={sidebarCollapsed}
          />

          {!cinemaCleanView ? (
            <DarkroomParameterPanel
              activeExhibit={activeExhibit}
              exhibitIndex={exhibitIndex}
              interactionMode={interactionMode}
              mobileTab={mobileTab}
              pauseForManualInput={pauseForManualInput}
              pointerRef={pointerRef}
            />
          ) : null}
        </div>
      </motion.div>
    )
  }
  const modal = renderModal()

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>{open ? modal : null}</AnimatePresence>,
    document.body,
  )
}
