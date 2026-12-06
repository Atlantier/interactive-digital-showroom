import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'framer-motion'
import {
  ArrowRight,
  Atom,
  AudioWaveform,
  ChevronDown,
  CircleDotDashed,
  Clapperboard,
  Cpu,
  GitFork,
  Network,
  Orbit,
  Pause,
  Play,
  ScanLine,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { createPortal } from 'react-dom'
import {
  formatTranslation,
  useI18n,
} from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useGalleryUiStore } from '../../store/gallery/hooks'
import { useAppStore } from '../../store/useAppStore'
import {
  GALLERY_EXHIBITS,
  OPTICAL_TOUR_CLIMAX_MS,
  OPTICAL_TOUR_STEP_MS,
  type GalleryExhibitId,
} from '../../store/useGalleryStore'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { usePageVisibility } from '../../hooks/usePageVisibility'
import { isScrollLocked } from '../../hooks/useScrollLock'
import { useSmoothScroll } from '../layout/SmoothScroll'
import { subscribeFrame } from '../../utils/frameScheduler'

const DOCK_ICONS: Record<GalleryExhibitId, LucideIcon> = {
  'prism-caustics': Sparkles,
  'laser-scan-hologram': ScanLine,
  'particle-morph': Orbit,
  'plasma-reactor': Atom,
  'ray-bounce-maze': GitFork,
  'audio-spectrum-stage': AudioWaveform,
  'neural-pulse-sandbox': Network,
  'gpu-compute-matrix': Cpu,
}

const DOCK_COLORS = [
  '#74f7e5',
  '#61b7ff',
  '#ff9e58',
  '#ffcf6e',
  '#7bffb2',
  '#a78bfa',
  '#56d8ff',
  '#ffd86b',
] as const

export function OpticalTourDirector({ galleryReady }: { galleryReady: boolean }) {
  const { t } = useI18n()
  const reducedMotion = useReducedMotion()
  const lenis = useSmoothScroll()
  const playSound = useInterfaceSound()
  const commandPaletteOpen = useAppStore(
    (state) => state.commandPaletteOpen,
  )
  const mobileNavigationOpen = useAppStore((state) => state.mobileNavigationOpen)
  const caseStudyOpen = useGalleryUiStore((state) => state.activeCaseStudyId !== null)
  const pageVisible = usePageVisibility()
  const activeExhibitId = useGalleryUiStore(
    (state) => state.activeExhibitId,
  )
  const darkroomReadyId = useGalleryUiStore((state) => state.darkroomReadyExhibitId)
  const darkroomVisible = useGalleryUiStore((state) => state.darkroomSceneVisible)
  const isTourActive = useGalleryUiStore(
    (state) => state.isTourActive,
  )
  const opticalTourIndex = useGalleryUiStore(
    (state) => state.opticalTourIndex,
  )
  const opticalTourPaused = useGalleryUiStore(
    (state) => state.opticalTourPaused,
  )
  const opticalTourMode = useGalleryUiStore(
    (state) => state.opticalTourMode,
  )
  const opticalTourClimaxExhibitId = useGalleryUiStore(
    (state) => state.opticalTourClimaxExhibitId,
  )
  const cinemaCleanView = useGalleryUiStore(
    (state) => state.cinemaCleanView,
  )
  const setActiveExhibitId = useGalleryUiStore(
    (state) => state.setActiveExhibitId,
  )
  const setOpticalTourIndex = useGalleryUiStore(
    (state) => state.setOpticalTourIndex,
  )
  const advanceOpticalTour = useGalleryUiStore(
    (state) => state.advanceOpticalTour,
  )
  const stopOpticalTour = useGalleryUiStore(
    (state) => state.stopOpticalTour,
  )
  const toggleOpticalTourPaused = useGalleryUiStore(
    (state) => state.toggleOpticalTourPaused,
  )
  const triggerOpticalTourClimax = useGalleryUiStore(
    (state) => state.triggerOpticalTourClimax,
  )
  const [galleryInView, setGalleryInView] = useState(false)
  const [viewportExhibitIndex, setViewportExhibitIndex] =
    useState(0)
  const [visibleChapter, setVisibleChapter] = useState<number | null>(null)
  const [dockExpanded, setDockExpanded] = useState(false)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')
  const progressRef = useRef<HTMLSpanElement>(null)
  const clockRef = useRef<HTMLSpanElement>(null)
  const elapsedRef = useRef(0)
  const lastStepRef = useRef(-1)
  const climaxFiredRef = useRef(false)
  const lastAnnouncedIndexRef = useRef<number | null>(null)
  const tourWasActiveRef = useRef(false)
  const currentExhibit = GALLERY_EXHIBITS[opticalTourIndex]
  const overlayOpen = commandPaletteOpen || mobileNavigationOpen || caseStudyOpen
  const chapterReady = opticalTourMode === 'darkroom'
    ? darkroomVisible && darkroomReadyId === currentExhibit.id
    : galleryReady && visibleChapter === opticalTourIndex
  const currentExhibitName =
    t.gallery.exhibits[currentExhibit.id].name
  const activeExhibitIndex = activeExhibitId
    ? GALLERY_EXHIBITS.findIndex(
        (exhibit) => exhibit.id === activeExhibitId,
      )
    : -1
  const dockExhibitIndex =
    activeExhibitIndex >= 0
      ? activeExhibitIndex
      : isTourActive
        ? opticalTourIndex
        : viewportExhibitIndex
  const dockExhibit =
    GALLERY_EXHIBITS[dockExhibitIndex] ?? GALLERY_EXHIBITS[0]
  const dockVisible =
    (galleryInView || activeExhibitId !== null) &&
    !commandPaletteOpen &&
    !cinemaCleanView
  const directorCopy = t.gallery.tourDirector

  useEffect(() => {
    if (!isTourActive) {
      if (tourWasActiveRef.current) {
        setLiveAnnouncement(directorCopy.announcementEnded)
      }
      tourWasActiveRef.current = false
      lastAnnouncedIndexRef.current = null
      return
    }

    tourWasActiveRef.current = true
    if (!chapterReady || lastAnnouncedIndexRef.current === opticalTourIndex) {
      return
    }

    lastAnnouncedIndexRef.current = opticalTourIndex
    setLiveAnnouncement(
      formatTranslation(directorCopy.announcementChapter, {
        current: opticalTourIndex + 1,
        total: GALLERY_EXHIBITS.length,
        exhibit: currentExhibitName,
      }),
    )
  }, [
    chapterReady,
    currentExhibitName,
    directorCopy.announcementChapter,
    directorCopy.announcementEnded,
    isTourActive,
    opticalTourIndex,
  ])

  useEffect(() => {
    if (
      !isTourActive ||
      opticalTourClimaxExhibitId !== currentExhibit.id
    ) {
      return
    }
    setLiveAnnouncement(
      formatTranslation(directorCopy.announcementClimax, {
        exhibit: currentExhibitName,
      }),
    )
  }, [
    currentExhibit.id,
    currentExhibitName,
    directorCopy.announcementClimax,
    isTourActive,
    opticalTourClimaxExhibitId,
  ])

  useEffect(() => {
    const media = window.matchMedia('(min-width: 640px) and (min-height: 601px)')
    const syncExpanded = () => setDockExpanded(media.matches)
    syncExpanded()
    media.addEventListener('change', syncExpanded)
    return () => media.removeEventListener('change', syncExpanded)
  }, [])

  useEffect(() => {
    const section = document.getElementById('gallery')
    if (!section) return
    const observer = new IntersectionObserver(
      ([entry]) => setGalleryInView(entry.isIntersecting),
      {
        threshold: [0, 0.02, 0.08, 0.2],
        rootMargin: '80px 0px',
      },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
      if (!galleryReady) return
      const pedestals = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-exhibit-pedestal]',
        ),
      )
      const ratios = new Map<number, number>()
      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!(entry.target instanceof HTMLElement)) continue
            ratios.set(
              Number(entry.target.dataset.exhibitIndex ?? 0),
              entry.isIntersecting
                ? entry.intersectionRatio
                : 0,
            )
          }
          let nearestIndex = 0
          let nearestRatio = 0
          for (const [index, ratio] of ratios) {
            if (ratio <= nearestRatio) continue
            nearestIndex = index
            nearestRatio = ratio
          }
          if (nearestRatio > 0) {
            setViewportExhibitIndex(nearestIndex)
          }
        },
        {
          threshold: [0, 0.08, 0.18, 0.32, 0.5, 0.72, 1],
          rootMargin: '-18% 0px -18% 0px',
        },
      )
      pedestals.forEach((pedestal) => {
        intersectionObserver.observe(pedestal)
      })
      return () => intersectionObserver.disconnect()
  }, [galleryReady])

  const scrollToExhibit = useCallback(
    (index: number) => {
      const exhibit = GALLERY_EXHIBITS[index]
      if (!exhibit || isScrollLocked()) return
      const element =
        document.querySelector<HTMLElement>(
        `[data-exhibit-pedestal][data-exhibit-index="${index}"]`,
        ) ?? document.getElementById('gallery')
      if (!element) return
      if (lenis) {
        lenis.scrollTo(element, {
          offset: -112,
          duration: reducedMotion ? 0 : 1.2,
        })
        return
      }
      element.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
      })
    },
    [lenis, reducedMotion],
  )

  useEffect(() => {
    if (!isTourActive || opticalTourMode !== 'gallery' || overlayOpen) return
    const frame = window.requestAnimationFrame(() => {
      scrollToExhibit(opticalTourIndex)
    })
    const pedestal = galleryReady
      ? document.querySelector(`[data-exhibit-pedestal][data-exhibit-index="${opticalTourIndex}"]`)
      : null
    const observer = pedestal
      ? new IntersectionObserver((entries) => {
          // Layout and scrolling can queue several transitions for this exhibit.
          const entry = entries.at(-1)
          if (!entry) return
          setVisibleChapter(entry.intersectionRatio >= 0.08 ? opticalTourIndex : null)
        }, { threshold: [0, 0.08], rootMargin: '-76px 0px 0px' })
      : null
    if (pedestal) observer?.observe(pedestal)
    return () => {
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
      setVisibleChapter(null)
    }
  }, [
    galleryReady,
    isTourActive,
    opticalTourIndex,
    opticalTourMode,
    overlayOpen,
    scrollToExhibit,
  ])

  useEffect(() => {
    if (!isTourActive) {
      lastStepRef.current = -1
      return
    }
    if (lastStepRef.current !== opticalTourIndex) {
      elapsedRef.current = 0
      climaxFiredRef.current = false
    }
    let shownTenth = -1
    const updateProgress = () => {
      if (progressRef.current) {
        const progress = elapsedRef.current / OPTICAL_TOUR_STEP_MS
        progressRef.current.style.transform = `scaleX(${progress.toFixed(4)})`
      }
      const tenth = Math.floor(elapsedRef.current / 100)
      if (clockRef.current && tenth !== shownTenth) {
        shownTenth = tenth
        clockRef.current.textContent = `${(tenth / 10).toFixed(1)} / 6.0`
      }
    }
    updateProgress()
    if (!chapterReady || opticalTourPaused || overlayOpen || !pageVisible) {
      return
    }
    lastStepRef.current = opticalTourIndex
    let lastTick = performance.now()
    const unsubscribe = subscribeFrame((now) => {
      const delta = Math.max(0, Math.min(250, now - lastTick))
      lastTick = now
      elapsedRef.current = Math.min(
        OPTICAL_TOUR_STEP_MS,
        elapsedRef.current + delta,
      )
      updateProgress()
      if (
        !climaxFiredRef.current &&
        elapsedRef.current >= OPTICAL_TOUR_CLIMAX_MS
      ) {
        climaxFiredRef.current = true
        triggerOpticalTourClimax(currentExhibit.id)
      }
      if (elapsedRef.current >= OPTICAL_TOUR_STEP_MS) {
        unsubscribe()
        advanceOpticalTour()
      }
    })
    return unsubscribe
  }, [
    advanceOpticalTour,
    chapterReady,
    cinemaCleanView,
    currentExhibit.id,
    isTourActive,
    opticalTourIndex,
    opticalTourPaused,
    overlayOpen,
    pageVisible,
    triggerOpticalTourClimax,
  ])

  const jumpToExhibit = (index: number) => {
    playSound('navigate')
    setViewportExhibitIndex(index)
    if (isTourActive) {
      setOpticalTourIndex(index)
      if (opticalTourMode === 'gallery') scrollToExhibit(index)
      return
    }
    if (activeExhibitId !== null) {
      setActiveExhibitId(GALLERY_EXHIBITS[index].id)
      return
    }
    scrollToExhibit(index)
  }

  const toggleTourPaused = () => {
    playSound('toggle')
    const nextPaused = !opticalTourPaused
    setLiveAnnouncement(
      formatTranslation(
        nextPaused
          ? directorCopy.announcementPaused
          : directorCopy.announcementResumed,
        {
          current: opticalTourIndex + 1,
          total: GALLERY_EXHIBITS.length,
          exhibit: currentExhibitName,
        },
      ),
    )
    toggleOpticalTourPaused()
  }

  const skipExhibit = () => {
    playSound('navigate')
    advanceOpticalTour()
  }

  const exitTour = () => {
    playSound('navigate')
    setLiveAnnouncement(directorCopy.announcementEnded)
    stopOpticalTour()
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      <div
        data-optical-tour-announcer
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>
      <AnimatePresence>
        {isTourActive && !commandPaletteOpen && !cinemaCleanView ? (
          <motion.div
            data-optical-tour-hud
            role="region"
            aria-label={directorCopy.live}
            data-optical-tour-active="true"
            data-optical-tour-index={opticalTourIndex}
            data-optical-tour-ready={chapterReady ? 'true' : 'false'}
            data-optical-tour-paused={
              opticalTourPaused ? 'true' : 'false'
            }
            data-optical-tour-mode={opticalTourMode ?? 'gallery'}
            data-optical-tour-climax-exhibit={
              opticalTourClimaxExhibitId ?? ''
            }
            data-optical-tour-climax-fired={
              opticalTourClimaxExhibitId === currentExhibit.id
                ? 'true'
                : 'false'
            }
            data-optical-tour-step-ms={OPTICAL_TOUR_STEP_MS}
            data-optical-tour-climax-ms={OPTICAL_TOUR_CLIMAX_MS}
            initial={
              reducedMotion
                ? false
                : { opacity: 0, y: -16, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.987 }}
            transition={{
              duration: 0.32,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed left-1/2 top-[74px] z-[145] w-[min(880px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden border border-[var(--vfx-secondary)]/28 bg-[#03080c]/98 shadow-[0_24px_72px_rgba(0,0,0,0.62)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-3 py-2 sm:px-4">
              <span className="flex items-center gap-2 font-mono text-[11px] text-[var(--vfx-secondary)]">
                <Clapperboard size={10} strokeWidth={1.7} />
                {directorCopy.live}
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                {formatTranslation(directorCopy.chapter, {
                  current: String(opticalTourIndex + 1).padStart(
                    2,
                    '0',
                  ),
                  total: String(GALLERY_EXHIBITS.length).padStart(
                    2,
                    '0',
                  ),
                })}
              </span>
            </div>
            <div className="grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-4">
              <div className="min-w-0">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[11px] text-[var(--vfx-tertiary)]">
                    E-
                    {String(opticalTourIndex + 1).padStart(2, '0')}
                  </span>
                  <p
                    aria-live="polite"
                    className="truncate text-[15px] text-frost/92 sm:text-lg"
                  >
                    {t.gallery.exhibits[currentExhibit.id].name}
                  </p>
                </div>
                <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)]">
                  <span>{chapterReady ? directorCopy.autoClimax : directorCopy.waitingForChapter}</span>
                  <span className="size-1 bg-[#ffd36a] shadow-[0_0_8px_#ffd36a]" />
                  <span className="truncate">
                    {currentExhibit.formula}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="mr-1 hidden min-w-16 text-right font-mono text-[11px] text-[var(--text-secondary)] sm:inline">
                  <span ref={clockRef}>0.0 / 6.0</span>
                </span>
                <button
                  type="button"
                  data-optical-tour-pause
                  aria-pressed={opticalTourPaused}
                  aria-label={
                    opticalTourPaused
                      ? directorCopy.resume
                      : directorCopy.pause
                  }
                  title={
                    opticalTourPaused
                      ? directorCopy.resume
                      : directorCopy.pause
                  }
                  onClick={toggleTourPaused}
                  className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-[var(--vfx-secondary)]/45 hover:text-frost"
                >
                  {opticalTourPaused ? (
                    <Play size={12} strokeWidth={1.7} />
                  ) : (
                    <Pause size={12} strokeWidth={1.7} />
                  )}
                </button>
                <button
                  type="button"
                  data-optical-tour-skip
                  aria-label={directorCopy.skip}
                  title={directorCopy.skip}
                  onClick={skipExhibit}
                  className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-[var(--vfx-secondary)]/45 hover:text-frost"
                >
                  <ArrowRight size={13} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  data-optical-tour-exit
                  aria-label={directorCopy.exit}
                  title={directorCopy.exit}
                  onClick={exitTour}
                  className="grid size-8 place-items-center border border-white/10 text-[var(--text-secondary)] transition-colors hover:border-[#ff8f66]/40 hover:text-[#ffb490]"
                >
                  <X size={13} strokeWidth={1.7} />
                </button>
              </div>
            </div>
            <div className="h-px overflow-hidden bg-white/[0.055]">
              <span
                ref={progressRef}
                className="block h-full origin-left bg-gradient-to-r from-[var(--vfx-secondary)] via-[#73fff1] to-[#ffd36a] shadow-[0_0_12px_var(--vfx-secondary)]"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {dockVisible ? (
          <motion.nav
            data-gallery-quick-dock
            data-gallery-quick-active-index={dockExhibitIndex}
            data-gallery-quick-expanded={
              dockExpanded ? 'true' : 'false'
            }
            data-gallery-quick-visible="true"
            aria-label={directorCopy.quickDock}
            initial={
              reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.985 }}
            transition={{
              duration: 0.28,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-[150] w-[min(430px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[14px] border border-white/[0.12] bg-[#05090d]/96 shadow-[0_22px_70px_rgba(0,0,0,0.64),inset_0_1px_0_rgba(255,255,255,0.055)] sm:bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:w-[min(760px,calc(100vw-24px))] sm:rounded-[18px]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/[0.065] px-3 py-2 sm:px-4">
              <button
                type="button"
                data-gallery-quick-toggle
                aria-expanded={dockExpanded}
                aria-controls="gallery-quick-dock-content"
                onClick={() => setDockExpanded((current) => !current)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <CircleDotDashed
                  size={12}
                  strokeWidth={1.7}
                  className="shrink-0 text-[var(--vfx-secondary)]"
                />
                <span className="truncate text-[12px] text-[var(--text-primary)]">
                  {t.gallery.exhibits[dockExhibit.id].name}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {String(dockExhibitIndex + 1).padStart(2, '0')} /
                  {String(GALLERY_EXHIBITS.length).padStart(2, '0')}
                </span>
                <span className="sr-only">{directorCopy.quickDock}</span>
                <ChevronDown
                  data-dock-chevron
                  size={16}
                  strokeWidth={1.7}
                  className={cn(
                    'ml-auto shrink-0 text-[var(--text-secondary)] transition-transform sm:hidden',
                    dockExpanded && 'rotate-180',
                  )}
                />
              </button>
              <div className="hidden min-w-0 items-center gap-2 font-mono text-[11px] text-[var(--text-secondary)] sm:flex">
                <span className="hidden shrink-0 text-[var(--text-tertiary)] sm:inline">
                  {directorCopy.coreFormula}
                </span>
                <code className="max-w-[46vw] truncate text-[var(--vfx-secondary)]">
                  {dockExhibit.formula}
                </code>
              </div>
            </div>
            <div
              id="gallery-quick-dock-content"
              className={cn(
                'grid grid-cols-4 items-center gap-2 px-3 py-3 sm:flex sm:items-end sm:justify-center sm:gap-1.5 sm:px-3 sm:py-2',
                !dockExpanded && 'hidden sm:flex',
              )}
            >
              {GALLERY_EXHIBITS.map((exhibit, index) => {
                const Icon = DOCK_ICONS[exhibit.id]
                const active = index === dockExhibitIndex
                return (
                  <button
                    key={exhibit.id}
                    type="button"
                    data-gallery-quick-item={index}
                    data-gallery-quick-exhibit={exhibit.id}
                    aria-label={`${String(index + 1).padStart(
                      2,
                      '0',
                    )} ${t.gallery.exhibits[exhibit.id].name}`}
                    aria-current={active ? 'true' : undefined}
                    title={`${String(index + 1).padStart(2, '0')} ${t.gallery.exhibits[exhibit.id].name}`}
                    onClick={() => jumpToExhibit(index)}
                    style={
                      {
                        '--dock-color': DOCK_COLORS[index],
                      } as CSSProperties
                    }
                    className={cn(
                      'group/dock relative grid h-11 w-11 shrink-0 place-items-center rounded-[8px] border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-9 sm:w-9',
                      active
                        ? '-translate-y-1 scale-105 border-[var(--dock-color)]/45 bg-[var(--dock-color)]/[0.1] text-[var(--dock-color)] shadow-[0_8px_24px_color-mix(in_srgb,var(--dock-color)_22%,transparent)]'
                        : 'border-white/[0.08] bg-white/[0.03] text-[var(--text-secondary)] hover:-translate-y-0.5 hover:border-white/20 hover:text-frost',
                    )}
                  >
                    <Icon
                      size={14}
                      strokeWidth={active ? 1.85 : 1.55}
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 right-0.5 font-mono text-[9px] text-[var(--text-tertiary)]"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </button>
                )
              })}
            </div>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </>,
    document.body,
  )
}
