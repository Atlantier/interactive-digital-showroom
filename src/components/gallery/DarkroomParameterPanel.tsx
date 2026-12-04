import { CircleGauge, RotateCcw } from 'lucide-react'
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import type { InteractionMode } from '../../hooks/useDarkroomGestures'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { formatTranslation, useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { GALLERY_EXHIBITS, GALLERY_PRESETS, useGalleryStore, type ExhibitMeta } from '../../store/useGalleryStore'
import { subscribeFrame } from '../../utils/frameScheduler'
import { SPECTRUM_RANGE, wavelengthGradientCss, wavelengthToRgb } from '../../utils/optics'
import { QualitySelector } from '../ui/QualitySelector'
import { AudioStageLightPads } from './AudioStageLightPads'
import { AudioStageModeSelector } from './AudioStageModeSelector'
import { AudioStagePlayButton } from './AudioStagePlayButton'
import { DirectManipulationControls } from './DirectManipulationControls'
import { ExhibitCaseStudyPanel } from './ExhibitCaseStudyPanel'
import type { GalleryPointerState } from './gallerySceneTypes'
import { GpuComputeModeControls } from './GpuComputeModeControls'
import { HologramModelSelector } from './HologramModelSelector'
import { NeuralInferenceControls } from './NeuralInferenceControls'
import { ParameterControl } from './ParameterControl'
import { ParticleMorphSelector } from './ParticleMorphSelector'
import { PrismShapeSelector } from './PrismShapeSelector'
import { RayBounceMazeControls } from './RayBounceMazeControls'
import { ReactorOverdriveButton } from './ReactorOverdriveButton'

const TIME_SCALE_MIN = 0.05
const TIME_SCALE_MAX = 2
const SPECTRAL_GRADIENT = wavelengthGradientCss(5)

export type DarkroomTab = 'scene' | 'parameters' | 'case'

function photonFlux(exhibit: ExhibitMeta) {
  const values = Object.values(exhibit.params)
  const power = Math.max(
    0.1,
    values.reduce((sum, value) => sum + Math.abs(value), 0) / Math.max(1, values.length),
  )
  return power * 8.2e6
}

export function DarkroomParameterPanel({
  activeExhibit,
  exhibitIndex,
  interactionMode,
  mobileTab,
  pauseForManualInput,
  pointerRef,
}: {
  activeExhibit: ExhibitMeta
  exhibitIndex: number
  interactionMode: InteractionMode
  mobileTab: DarkroomTab
  pauseForManualInput: () => void
  pointerRef: RefObject<GalleryPointerState>
}) {
  const { t } = useI18n()
  const playSound = useInterfaceSound()
  const timeScale = useGalleryStore((state) => state.timeScale)
  const sceneActive = useGalleryStore((state) => state.darkroomSceneVisible)
  const activePresetId = useGalleryStore((state) => state.presetByExhibit[activeExhibit.id] ?? null)
  const applyExhibitPreset = useGalleryStore((state) => state.applyExhibitPreset)
  const updateExhibitParam = useGalleryStore((state) => state.updateExhibitParam)
  const resetExhibitParams = useGalleryStore((state) => state.resetExhibitParams)
  const setTimeScale = useGalleryStore((state) => state.setTimeScale)
  const laserWavelength = activeExhibit.params.wavelength ?? 532
  const hasWavelength = activeExhibit.controls.some((control) => control.key === 'wavelength')
  const laserRgb = wavelengthToRgb(laserWavelength)
  const laserColor = `rgb(${laserRgb.r}, ${laserRgb.g}, ${laserRgb.b})`
  const flux = (photonFlux(activeExhibit) / Math.max(0.1, timeScale)).toExponential(2)
  const fpsRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!sceneActive) {
      if (fpsRef.current) fpsRef.current.textContent = '--'
      return
    }

    let startedAt = 0
    let frames = 0
    return subscribeFrame((timestamp, deltaMs) => {
      if (startedAt === 0 || deltaMs === 0) {
        startedAt = timestamp
        frames = 0
        return
      }
      frames += 1
      if (timestamp - startedAt < 500) return
      if (fpsRef.current) {
        fpsRef.current.textContent = ((frames * 1_000) / (timestamp - startedAt)).toFixed(0)
      }
      frames = 0
      startedAt = timestamp
    })
  }, [sceneActive])

  const resetParameters = () => {
    resetExhibitParams(activeExhibit.id)
    playSound('toggle')
  }

  const exhibitCopy = t.gallery.exhibits[activeExhibit.id]
  const presetLabel = activePresetId
    ? t.gallery.presets[activePresetId].subtitle
    : t.gallery.darkroom.custom

  return (
    <div
      id="darkroom-sidebar"
      role="tabpanel"
      aria-labelledby={`darkroom-tab-${mobileTab === 'case' ? 'case' : 'parameters'}`}
      data-darkroom-sidebar
      data-lenis-prevent
      onPointerDownCapture={pauseForManualInput}
      onFocusCapture={pauseForManualInput}
      data-darkroom-active-preset={activePresetId ?? 'custom'}
      className="flex min-h-0 flex-col overflow-hidden bg-[#04080b]/92"
    >
      <div
        data-darkroom-sidebar-scroll
        data-lenis-prevent
        className="terminal-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="font-mono text-[12px] text-[var(--vfx-secondary)]">
              {t.gallery.darkroom.parameterMatrix}
            </p>
            <h3 className="mt-2 text-lg text-frost">
              {t.gallery.darkroom.parametersTitle}
            </h3>
          </div>
          <button
            type="button"
            aria-label={t.gallery.darkroom.resetParameters}
            title={t.gallery.darkroom.resetParameters}
            onClick={resetParameters}
            className="flex h-9 items-center gap-2 border border-white/10 px-2.5 font-mono text-[12px] text-[var(--text-secondary)] transition-colors hover:border-white/25 hover:text-frost"
          >
            <RotateCcw size={11} strokeWidth={1.6} />
            {t.gallery.darkroom.reset}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden border border-white/[0.065] bg-white/[0.065]">
          <div className="bg-[#050a0e] px-3 py-3">
            <p className="flex items-center gap-1.5 font-mono text-[12px] text-[var(--text-secondary)]">
              <CircleGauge size={8} /> {t.gallery.darkroom.render}
            </p>
            <p className="mt-1.5 flex items-end gap-1">
              <span
                ref={fpsRef}
                data-darkroom-fps
                className="text-xl leading-none text-frost"
              >
                --
              </span>
              <span className="pb-0.5 font-mono text-[12px] text-[var(--text-tertiary)]">
                {t.common.units.fps}
              </span>
            </p>
          </div>
          <div className="bg-[#050a0e] px-3 py-3">
            <p className="font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.darkroom.photonFlux}
            </p>
            <p
              data-darkroom-photon-flux
              className="mt-1.5 text-[12px] text-[var(--vfx-secondary)]"
            >
              {flux}
            </p>
            <span className="mt-1 block font-mono text-[12px] text-[var(--text-tertiary)]">
              {t.gallery.darkroom.photonsPerSecond}
            </span>
          </div>
        </div>

        <div data-darkroom-case-panel>
          <ExhibitCaseStudyPanel
            key={activeExhibit.id}
            exhibitId={activeExhibit.id}
            index={exhibitIndex}
            expanded={mobileTab === 'case'}
          />
        </div>

        {activeExhibit.id === 'prism-caustics' &&
        interactionMode === 'interact' ? (
          <div
            data-darkroom-prism-shape
            className="mt-4 border border-white/[0.065] bg-white/[0.018] p-2.5"
          >
            <span className="mb-2 block font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.prismShapes.label}
            </span>
            <PrismShapeSelector variant="panel" />
          </div>
        ) : null}

        {activeExhibit.id === 'laser-scan-hologram' ? (
          <div
            data-darkroom-hologram-model
            className="mt-4 border border-white/[0.065] bg-white/[0.018] p-2.5"
          >
            <span className="mb-2 block font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.hologramModels.label}
            </span>
            <HologramModelSelector variant="panel" />
          </div>
        ) : null}

        {activeExhibit.id === 'particle-morph' ? (
          <div
            data-darkroom-particle-manifold
            className="mt-4 border border-white/[0.065] bg-white/[0.018] p-2.5"
          >
            <span className="mb-2 block font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.particleManifolds.label}
            </span>
            <ParticleMorphSelector variant="panel" />
          </div>
        ) : null}

        <div className="mt-4" data-darkroom-presets>
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.darkroom.presets}
            </span>
            <span className="font-mono text-[12px] text-[var(--vfx-secondary)]">
              {presetLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {GALLERY_PRESETS.map((preset) => {
              const active = activePresetId === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-darkroom-preset={preset.id}
                  aria-pressed={active}
                  onClick={() => {
                    applyExhibitPreset(activeExhibit.id, preset.id)
                    playSound('toggle')
                  }}
                  className={cn(
                    'group/preset relative min-h-[76px] min-w-0 border px-2 py-2 text-left',
                    active
                      ? 'border-[var(--vfx-secondary)]/40 bg-[var(--vfx-secondary)]/[0.07]'
                      : 'border-white/[0.08] bg-white/[0.018] transition-colors hover:border-white/20 hover:bg-white/[0.04]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={
                      active
                        ? 'mb-2 block h-px w-full bg-[var(--vfx-secondary)] shadow-[0_0_7px_var(--vfx-secondary)]'
                        : 'mb-2 block h-px w-full bg-white/12 transition-colors group-hover/preset:bg-white/28'
                    }
                  />
                  <span
                    className={
                      active
                        ? 'block break-words text-[12px] text-frost'
                        : 'block break-words text-[12px] text-[var(--text-secondary)]'
                    }
                  >
                    {t.gallery.presets[preset.id].label}
                  </span>
                  <span className="mt-1 block break-words font-mono text-[12px] text-[var(--text-tertiary)]">
                    {t.gallery.presets[preset.id].subtitle}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {activeExhibit.id === 'plasma-reactor' ? (
          <div
            data-darkroom-reactor-overdrive
            className="mt-4 border border-[var(--vfx-tertiary)]/18 bg-black/22 p-2"
          >
            <ReactorOverdriveButton variant="panel" />
          </div>
        ) : null}
        {activeExhibit.id === 'prism-caustics' ||
        activeExhibit.id === 'particle-morph' ? (
          <DirectManipulationControls
            key={activeExhibit.id}
            pointerRef={pointerRef}
            particle={activeExhibit.id === 'particle-morph'}
          />
        ) : null}
        {activeExhibit.id === 'ray-bounce-maze' ? (
          <div data-darkroom-ray-maze-controls className="mt-4">
            <RayBounceMazeControls variant="panel" />
          </div>
        ) : null}
        {activeExhibit.id === 'audio-spectrum-stage' ? (
          <div data-darkroom-audio-stage-controls className="mt-4 grid gap-2">
            <AudioStageModeSelector variant="panel" />
            <AudioStagePlayButton variant="panel" />
          </div>
        ) : null}
        {activeExhibit.id === 'neural-pulse-sandbox' ? (
          <div data-darkroom-neural-pulse-controls className="mt-4">
            <NeuralInferenceControls variant="panel" />
          </div>
        ) : null}
        {activeExhibit.id === 'gpu-compute-matrix' ? (
          <div data-darkroom-gpu-compute-controls className="mt-4">
            <GpuComputeModeControls variant="panel" />
          </div>
        ) : null}

        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[12px] text-[var(--text-secondary)]">
              {t.gallery.darkroom.exhibitParameters}
            </span>
            <span className="font-mono text-[12px] text-[var(--text-tertiary)]">
              {formatTranslation(t.gallery.darkroom.channels, {
                count: activeExhibit.controls.length,
              })}
            </span>
          </div>
          <div className="grid gap-4" data-darkroom-controls>
            {activeExhibit.controls.map((control) => (
              <ParameterControl
                key={control.key}
                control={control}
                value={activeExhibit.params[control.key] ?? control.min}
                initial={
                  GALLERY_EXHIBITS.find((item) => item.id === activeExhibit.id)
                    ?.params[control.key] ?? control.min
                }
                label={t.gallery.controls[control.key]}
                onChange={(value) =>
                  updateExhibitParam(activeExhibit.id, control.key, value)
                }
              />
            ))}
          </div>
        </div>

        <div className="mt-5 border-t border-white/[0.08] pt-4">
          <label className="block">
            <span className="flex items-center justify-between">
              <span className="font-mono text-[12px] text-[var(--text-secondary)]">
                {t.gallery.darkroom.globalTimeScale}
              </span>
              <span className="font-mono text-[12px] text-[var(--vfx-tertiary)]">
                {t.common.symbols.deltaTime} {timeScale.toFixed(2)}
                {t.common.symbols.multiplier}
              </span>
            </span>
            <input
              type="range"
              data-darkroom-timescale
              aria-label={t.gallery.darkroom.globalTimeScaleAria}
              min={TIME_SCALE_MIN}
              max={TIME_SCALE_MAX}
              step={0.01}
              value={timeScale}
              onChange={(event) => setTimeScale(Number(event.target.value))}
              className="darkroom-range mt-3 w-full"
              style={
                {
                  '--range-progress': `${
                    ((timeScale - TIME_SCALE_MIN) /
                      (TIME_SCALE_MAX - TIME_SCALE_MIN)) *
                    100
                  }%`,
                } as CSSProperties
              }
            />
          </label>
        </div>

        <div className="mt-5 border-y border-white/[0.065] py-3">
          <p className="font-mono text-[12px] text-[var(--text-secondary)]">
            {t.gallery.darkroom.governingEquation}
          </p>
          <p className="mt-2 break-words font-mono text-[12px] leading-5 text-[var(--text-primary)]">
            {activeExhibit.formula}
          </p>
        </div>

        <QualitySelector />
        <div className="mt-4 flex flex-wrap gap-1.5">
          <span className="border border-white/[0.08] px-2 py-1 font-mono text-[12px] text-[var(--text-secondary)]">
            {exhibitCopy.opticalTag}
          </span>
          <span className="border border-white/[0.08] px-2 py-1 font-mono text-[12px] text-[var(--text-secondary)]">
            {exhibitCopy.algorithmTag}
          </span>
          <span className="border border-[var(--vfx-secondary)]/16 bg-[var(--vfx-secondary)]/[0.035] px-2 py-1 font-mono text-[12px] text-[var(--vfx-secondary)]">
            {t.gallery.darkroom.sharedWebgl}
          </span>
        </div>
        {activeExhibit.id === 'audio-spectrum-stage' ? (
          <AudioStageLightPads />
        ) : null}
      </div>

      {hasWavelength ? (
        <div
          data-spectral-wavelength-bar
          data-laser-wavelength={laserWavelength.toFixed(0)}
          data-laser-color={laserColor}
          className="shrink-0 border-t border-white/[0.09] bg-[#03070a]/96 px-4 py-3 sm:px-5"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-mono text-[12px] text-[var(--text-secondary)]">
              <span
                aria-hidden="true"
                className="size-2 border border-white/35"
                style={{
                  backgroundColor: laserColor,
                  boxShadow: `0 0 10px ${laserColor}`,
                }}
              />
              {t.gallery.darkroom.visibleSpectrum}
            </span>
            <output
              htmlFor="darkroom-spectrum"
              data-laser-wavelength-label
              className="font-mono text-[12px]"
              style={{ color: laserColor }}
            >
              {laserWavelength.toFixed(0)} {t.common.units.nanometers}
            </output>
          </div>
          <input
            id="darkroom-spectrum"
            type="range"
            data-darkroom-wavelength
            aria-label={t.gallery.darkroom.wavelengthAria}
            aria-valuetext={formatTranslation(t.gallery.darkroom.nanometerValue, {
              value: laserWavelength.toFixed(0),
            })}
            min={SPECTRUM_RANGE.min}
            max={SPECTRUM_RANGE.max}
            step={1}
            value={laserWavelength}
            onChange={(event) =>
              updateExhibitParam(
                activeExhibit.id,
                'wavelength',
                Number(event.target.value),
              )
            }
            className="spectral-range mt-2.5 w-full"
            style={
              {
                '--spectrum-gradient': SPECTRAL_GRADIENT,
                '--spectrum-color': laserColor,
                '--spectrum-position': `${
                  ((laserWavelength - SPECTRUM_RANGE.min) /
                    (SPECTRUM_RANGE.max - SPECTRUM_RANGE.min)) *
                  100
                }%`,
              } as CSSProperties
            }
          />
          <div className="mt-1.5 flex items-center justify-between font-mono text-[12px] text-[var(--text-secondary)]">
            <span>{t.gallery.darkroom.spectrumUltraviolet}</span>
            <span>532</span>
            <span>{t.gallery.darkroom.spectrumInfrared}</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
