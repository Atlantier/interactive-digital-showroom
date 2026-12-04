import { motion } from 'framer-motion'
import { preloadExhibit } from './exhibitRegistry'
import { ArrowUpRight, Crosshair, ScanLine } from 'lucide-react'
import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useInViewAnimation } from '../../hooks/useInViewAnimation'
import { useGraphicsRuntime } from '../../hooks/useGraphicsRuntime'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { formatTranslation, useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useExhibitParamsStore, useGalleryUiStore } from '../../store/gallery/hooks'
import { GALLERY_EXHIBITS } from '../../store/useGalleryStore'
import { HologramModelSelector } from './HologramModelSelector'
import { ParticleMorphSelector } from './ParticleMorphSelector'
import { PrismShapeSelector } from './PrismShapeSelector'
import { ReactorOverdriveButton } from './ReactorOverdriveButton'
import { RayBounceMazeControls } from './RayBounceMazeControls'
import { AudioStageModeSelector } from './AudioStageModeSelector'
import { AudioStagePlayButton } from './AudioStagePlayButton'
import { NeuralInferenceControls } from './NeuralInferenceControls'
import { GpuComputeModeControls } from './GpuComputeModeControls'

const ExhibitPreviewLoop = lazy(async () => {
  const module = await import('./ExhibitPreviewLoop')
  return { default: module.ExhibitPreviewLoop }
})

const PEDESTAL_LAYOUTS = [
  'xl:col-span-6 xl:min-h-[458px]',
  'xl:col-span-3 xl:min-h-[458px]',
  'xl:col-span-3 xl:min-h-[458px]',
  'xl:col-span-3 xl:min-h-[422px]',
  'xl:col-span-3 xl:min-h-[422px]',
  'xl:col-span-6 xl:min-h-[422px]',
  'xl:col-span-6 xl:min-h-[422px]',
  'xl:col-span-6 xl:min-h-[422px]',
] as const

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function normalizedParameter(value: number, min: number, max: number) {
  return clamp((value - min) / Math.max(0.0001, max - min), 0, 1)
}

export function ExhibitPedestal({
  exhibitId,
  index,
  tourCurrent,
}: {
  exhibitId: string
  index: number
  tourCurrent: boolean
}) {
  const { t } = useI18n()
  const graphicsRuntime = useGraphicsRuntime()
  const exhibit = useExhibitParamsStore(
    (state) =>
      state.exhibits.find((candidate) => candidate.id === exhibitId) ??
      GALLERY_EXHIBITS[index],
  )
  const stageRef = useRef<HTMLDivElement>(null)
  const inView = useInViewAnimation(stageRef, {
    rootMargin: '0px 0px -8% 0px',
    threshold: 0.04,
  })
  const modalOpen = useGalleryUiStore((state) => state.activeExhibitId !== null)
  const setActiveCaseStudyId = useGalleryUiStore((state) => state.setActiveCaseStudyId)
  const setActiveExhibitId = useGalleryUiStore((state) => state.setActiveExhibitId)
  const stopOpticalTour = useGalleryUiStore((state) => state.stopOpticalTour)
  const triggerHologramGlitch = useExhibitParamsStore(
    (state) => state.triggerHologramGlitch,
  )
  const tourClimaxExhibitId = useGalleryUiStore(
    (state) => state.opticalTourClimaxExhibitId,
  )
  const tourClimaxPulse = useGalleryUiStore((state) => state.opticalTourClimaxPulse)
  const playSound = useInterfaceSound()
  const exhibitCopy = t.gallery.exhibits[exhibit.id]
  const layoutClass = PEDESTAL_LAYOUTS[index] ?? PEDESTAL_LAYOUTS[7]
  const previewActive = inView && !modalOpen
  const climaxActive = tourCurrent && tourClimaxExhibitId === exhibit.id
  const featuredParameters = useMemo(
    () =>
      exhibit.controls.slice(0, 3).map((control) => ({
        ...control,
        value: exhibit.params[control.key] ?? control.min,
      })),
    [exhibit.controls, exhibit.params],
  )

  const updatePointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const u = clamp(
      ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1,
      -1,
      1,
    )
    const v = clamp(
      1 - ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2,
      -1,
      1,
    )
    event.currentTarget.dataset.galleryPointerU = u.toFixed(2)
    event.currentTarget.dataset.galleryPointerV = v.toFixed(2)
    event.currentTarget.style.setProperty(
      '--gallery-pointer-x',
      `${((u + 1) * 50).toFixed(2)}%`,
    )
    event.currentTarget.style.setProperty(
      '--gallery-pointer-y',
      `${((1 - v) * 50).toFixed(2)}%`,
    )
  }

  const openDarkroom = () => {
    if (graphicsRuntime.disabled) {
      document.getElementById('graphics-runtime-fallback')?.focus()
      return
    }
    playSound('navigate')
    stopOpticalTour()
    setActiveExhibitId(exhibit.id)
  }

  return (
    <article
      data-exhibit-pedestal
      data-exhibit-id={exhibit.id}
      data-exhibit-index={index}
      data-tour-current={tourCurrent ? 'true' : 'false'}
      data-gallery-in-view={inView ? 'true' : 'false'}
      data-gallery-preview-active={previewActive ? 'true' : 'false'}
      className={cn(
        'gallery-pedestal group relative flex h-[548px] min-w-0 flex-col overflow-hidden border border-white/[0.09] bg-[#05090d]/88 md:h-[568px]',
        layoutClass,
        tourCurrent && 'gallery-pedestal-tour',
      )}
    >
      <div
        aria-hidden="true"
        className="gallery-pedestal-noise pointer-events-none absolute inset-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--vfx-secondary)]/60 to-transparent"
      />

      <header className="relative z-10 flex h-[104px] shrink-0 items-start justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] leading-4 text-[var(--text-secondary)]">
            <span className="text-[var(--vfx-secondary)]">
              E-{String(index + 1).padStart(2, '0')}
            </span>
            <span className="h-2 w-px bg-white/12" />
            <span>{exhibitCopy.opticalTag}</span>
            <span className="text-white/16">/</span>
            <span>{exhibitCopy.algorithmTag}</span>
          </div>
          <motion.h3
            layoutId={`exhibit-title-${exhibit.id}`}
            className="mt-2 text-lg leading-snug text-frost sm:text-xl"
          >
            {exhibitCopy.name}
          </motion.h3>
          <p className="mt-0.5 truncate font-mono text-[12px] text-[var(--text-tertiary)]">
            {exhibitCopy.designation}
          </p>
        </div>
        <motion.span
          layoutId={`exhibit-symbol-${exhibit.id}`}
          className="grid size-8 shrink-0 place-items-center border border-white/10 text-mist"
        >
          <ScanLine size={12} strokeWidth={1.6} />
        </motion.span>
      </header>

      <div
        ref={stageRef}
        data-gallery-stage
        data-gallery-pointer-u="0.00"
        data-gallery-pointer-v="0.00"
        className={cn(
          'gallery-exhibit-stage relative z-0 mx-3 h-[205px] shrink-0 touch-pan-y overflow-hidden border border-white/[0.055] bg-[#020507]/72 sm:mx-4 sm:h-[225px]',
        )}
        onPointerMove={updatePointer}
        onClick={(event) => {
          if (
            exhibit.id !== 'laser-scan-hologram' ||
            (event.target instanceof HTMLElement && event.target.closest('button, input'))
          ) {
            return
          }
          triggerHologramGlitch()
          playSound('toggle')
        }}
      >
        <Suspense
          fallback={<span aria-hidden="true" className="exhibit-preview-fallback" />}
        >
          <ExhibitPreviewLoop
            exhibitId={exhibit.id}
            active={previewActive}
            tourCurrent={tourCurrent}
            climaxActive={climaxActive}
            climaxPulse={tourClimaxPulse}
          />
        </Suspense>

        <div
          aria-hidden="true"
          className="gallery-pointer-glow pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="gallery-stage-grid pointer-events-none absolute inset-0"
        />
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5 bg-black/55 px-1.5 py-0.5 font-mono text-[12px] text-[var(--vfx-secondary)]">
          <Crosshair size={8} strokeWidth={1.5} />
          {t.gallery.pedestal.previewField}
        </div>
        <div className="pointer-events-none absolute bottom-2 left-2.5 bg-black/55 px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
          {t.gallery.pedestal.previewHint}
        </div>
        <div className="pointer-events-none absolute bottom-2 right-2.5 bg-black/55 px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
          {t.gallery.pedestal.wavelengthLive}
        </div>
        {exhibit.id === 'prism-caustics' ? <PrismShapeSelector /> : null}
        {exhibit.id === 'laser-scan-hologram' ? <HologramModelSelector /> : null}
        {exhibit.id === 'plasma-reactor' ? (
          <div className="absolute right-2.5 top-2.5 z-20">
            <ReactorOverdriveButton variant="stage" />
          </div>
        ) : null}
        {exhibit.id === 'ray-bounce-maze' ? (
          <div className="absolute right-2.5 top-2.5 z-20">
            <RayBounceMazeControls variant="stage" />
          </div>
        ) : null}
        {exhibit.id === 'audio-spectrum-stage' ? (
          <div className="absolute right-2.5 top-2.5 z-20 flex flex-col items-end gap-1.5">
            <AudioStageModeSelector variant="stage" />
            <AudioStagePlayButton variant="stage" />
          </div>
        ) : null}
        {exhibit.id === 'neural-pulse-sandbox' ? (
          <div className="absolute right-2.5 top-2.5 z-20">
            <NeuralInferenceControls variant="stage" />
          </div>
        ) : null}
        {exhibit.id === 'gpu-compute-matrix' ? (
          <div className="absolute right-2.5 top-2.5 z-20">
            <GpuComputeModeControls variant="stage" />
          </div>
        ) : null}
      </div>

      <div className="relative z-10 mt-auto px-4 pb-4 pt-3 sm:px-5">
        <p className="line-clamp-2 min-h-10 text-sm leading-5 text-[var(--text-secondary)]">
          {exhibitCopy.summary}
        </p>

        {exhibit.id === 'particle-morph' ? (
          <div
            data-particle-quick-controls
            className="mt-3 flex min-h-[41px] items-center justify-between gap-3 border-y border-white/[0.06] py-1.5"
          >
            <span className="min-w-0 font-mono text-[12px] leading-4 text-[var(--text-secondary)]">
              {t.gallery.particleManifolds.label}
            </span>
            <ParticleMorphSelector variant="quick" />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2 border-y border-white/[0.06] py-2.5">
            {featuredParameters.map((parameter) => {
              const ratio = normalizedParameter(
                parameter.value,
                parameter.min,
                parameter.max,
              )
              return (
                <div key={parameter.key} className="min-w-0">
                  <div className="flex items-center justify-between gap-1 font-mono text-[12px] text-[var(--text-secondary)]">
                    <span className="truncate">{parameter.symbol}</span>
                    <span className="text-[var(--text-primary)]">
                      {parameter.value.toFixed(parameter.step < 1 ? 2 : 0)}
                    </span>
                  </div>
                  <span className="mt-1.5 block h-px bg-white/8">
                    <span
                      className="gallery-parameter-bar block h-px"
                      style={{ width: `${Math.max(4, ratio * 100)}%` }}
                    />
                  </span>
                </div>
              )
            })}
          </div>
        )}

        <button
          type="button"
          data-open-case-study={exhibit.id}
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true })
            stopOpticalTour()
            setActiveCaseStudyId(exhibit.id)
          }}
          className="mt-3 flex min-h-11 w-full items-center justify-between border border-white/15 px-3 text-xs text-frost hover:border-signal/50"
        >
          {t.gallery.caseStudy.eyebrow}
          <ArrowUpRight size={14} />
        </button>
        <button
          type="button"
          data-enter-darkroom={exhibit.id}
          onPointerEnter={() => {
            if (!graphicsRuntime.disabled) preloadExhibit(exhibit.id)
          }}
          onFocus={() => {
            if (!graphicsRuntime.disabled) preloadExhibit(exhibit.id)
          }}
          aria-disabled={graphicsRuntime.disabled}
          aria-describedby={
            graphicsRuntime.disabled ? 'graphics-runtime-fallback' : undefined
          }
          aria-label={`${t.gallery.pedestal.enter}${
            t.gallery.pedestal.enterCompact
          }: ${formatTranslation(t.gallery.pedestal.enterAria, {
            exhibit: exhibitCopy.name,
          })}`}
          title={
            graphicsRuntime.disabled ? t.graphicsRuntime.darkroomUnavailable : undefined
          }
          onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true })
            openDarkroom()
          }}
          className={cn(
            'mt-3 flex min-h-11 w-full items-center justify-between border border-white/10 bg-white/[0.018] px-3 font-mono text-[12px] text-[var(--text-secondary)] transition-colors',
            graphicsRuntime.disabled
              ? 'cursor-not-allowed opacity-45'
              : 'hover:border-[var(--vfx-secondary)]/40 hover:bg-[var(--vfx-secondary)]/[0.055] hover:text-frost',
          )}
        >
          <span>{t.gallery.pedestal.enter}</span>
          <span className="flex items-center gap-2 text-[var(--vfx-secondary)]">
            {t.gallery.pedestal.enterCompact}
            <ArrowUpRight size={11} strokeWidth={1.6} />
          </span>
        </button>
      </div>
    </article>
  )
}
