import { View } from '@react-three/drei'
import { Crosshair, Maximize2 } from 'lucide-react'
import { useEffect, useRef, type RefObject } from 'react'
import { useDarkroomGestures, type InteractionMode } from '../../hooks/useDarkroomGestures'
import { useInViewAnimation } from '../../hooks/useInViewAnimation'
import { useInterfaceSound } from '../../hooks/useInterfaceSound'
import { useI18n } from '../../i18n/useI18n'
import { cn } from '../../lib/cn'
import { useGalleryStore, type ExhibitMeta } from '../../store/useGalleryStore'
import {
  createGalleryPointerState,
  createOrbitCameraState,
  type GalleryPointerState,
} from './gallerySceneTypes'
import { ExhibitSceneEntrance, OpticalExhibitScene } from './OpticalExhibitScene'
import { PrismInteractionSurface } from './PrismInteractionSurface'

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export function DarkroomSceneStage({
  activeExhibit,
  cinemaCleanView,
  interactionMode,
  onToggleSidebar,
  pauseForManualInput,
  pointerRef,
  setInteractionMode,
  sidebarCollapsed,
}: {
  activeExhibit: ExhibitMeta
  cinemaCleanView: boolean
  interactionMode: InteractionMode
  onToggleSidebar: () => void
  pauseForManualInput: () => void
  pointerRef: RefObject<GalleryPointerState>
  setInteractionMode: (mode: InteractionMode) => void
  sidebarCollapsed: boolean
}) {
  const { t } = useI18n()
  const copy = t.gallery.darkroom
  const timeScale = useGalleryStore((state) => state.timeScale)
  const triggerHologramGlitch = useGalleryStore((state) => state.triggerHologramGlitch)
  const stageRef = useRef<HTMLDivElement>(null)
  const viewTrackRef = stageRef as RefObject<HTMLElement>
  const orbitRef = useRef(createOrbitCameraState())
  const activeExhibitRef = useRef<ExhibitMeta | null>(activeExhibit)
  activeExhibitRef.current = activeExhibit
  const dragStateRef = useRef({
    pointerId: -1,
    x: 0,
    y: 0,
    mode: 'none' as 'none' | 'force' | 'optical' | 'orbit' | 'pan',
  })
  const playSound = useInterfaceSound()
  const inView = useInViewAnimation(stageRef, {
    threshold: 0.01,
    foreground: true,
    graphicsOwner: 'darkroom',
  })
  const setSceneVisible = useGalleryStore((state) => state.setDarkroomSceneVisible)
  const sceneReady = useGalleryStore(
    (state) => state.darkroomReadyExhibitId === activeExhibit.id,
  )
  useEffect(() => {
    setSceneVisible(inView)
  }, [inView, setSceneVisible])
  useEffect(() => () => setSceneVisible(false), [setSceneVisible])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      orbitRef.current.distance = clamp(
        orbitRef.current.distance + event.deltaY * 0.0025,
        2.3,
        8.4,
      )
      stage.dataset.cameraDistance = orbitRef.current.distance.toFixed(3)
    }

    stage.addEventListener('wheel', handleWheel, { passive: false })
    return () => stage.removeEventListener('wheel', handleWheel)
  }, [])

  const {
    handlePointerDown,
    handlePointerMove,
    releasePointer,
    handlePointerLeave,
    consumeClick,
  } = useDarkroomGestures({
    exhibit: activeExhibitRef,
    pointer: pointerRef,
    orbit: orbitRef,
    drag: dragStateRef,
    interactionMode,
  })

  const resetView = () => {
    Object.assign(orbitRef.current, createOrbitCameraState())
    Object.assign(pointerRef.current, createGalleryPointerState())
    if (stageRef.current) {
      stageRef.current.dataset.cameraPanX = '0.0000'
      stageRef.current.dataset.cameraPanY = '0.0000'
      stageRef.current.dataset.cameraYaw = orbitRef.current.yaw.toFixed(4)
    }
    playSound('toggle')
  }

  return (
    <div
      id="darkroom-scene-panel"
      role={cinemaCleanView ? undefined : 'tabpanel'}
      aria-labelledby={cinemaCleanView ? undefined : 'darkroom-tab-scene'}
      data-darkroom-scene-panel
      className={cn(
        'relative min-h-0',
        !cinemaCleanView &&
          'border-b border-white/[0.07] lg:border-b-0 lg:border-r',
      )}
    >
      <div
        ref={stageRef}
        data-darkroom-viewport
        aria-busy={!sceneReady}
        data-darkroom-scene-ready={sceneReady ? 'true' : 'false'}
        data-gallery-runtime-active={inView ? 'true' : 'false'}
        data-gallery-view-frames={inView ? 'infinite' : '0'}
        data-darkroom-active-exhibit={activeExhibit.id}
        data-darkroom-clean-render={cinemaCleanView ? 'true' : 'false'}
        data-particle-force-control={
          activeExhibit.id === 'particle-morph' ? 'hold-left-alt-orbit' : 'inactive'
        }
        className={cn(
          'darkroom-viewport relative h-full min-h-[260px] touch-none overflow-hidden lg:min-h-0',
          activeExhibit.id === 'laser-scan-hologram' && 'cursor-ns-resize',
          activeExhibit.id === 'ray-bounce-maze' && 'cursor-move',
        )}
        onPointerDownCapture={pauseForManualInput}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onLostPointerCapture={releasePointer}
        onPointerLeave={handlePointerLeave}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (
            activeExhibit.id !== 'laser-scan-hologram' ||
            (event.target instanceof HTMLElement &&
              event.target.closest('button, input'))
          ) {
            return
          }
          if (!consumeClick()) return
          triggerHologramGlitch()
          playSound('toggle')
        }}
      >
        <View
          track={viewTrackRef}
          index={1}
          visible={inView}
          frames={inView ? Number.POSITIVE_INFINITY : 0}
          className="pointer-events-none absolute inset-0"
        >
          <ExhibitSceneEntrance key={activeExhibit.id}>
            <OpticalExhibitScene
              exhibit={activeExhibit}
              pointerRef={pointerRef}
              orbitRef={orbitRef}
            />
          </ExhibitSceneEntrance>
        </View>

        {!sceneReady && (
          <p
            role="status"
            className="pointer-events-none absolute inset-x-4 top-1/2 z-10 mx-auto w-fit bg-void/90 px-4 py-3 text-sm text-frost"
          >
            {t.gallery.darkroom.loadingScene}
          </p>
        )}

        {!cinemaCleanView ? (
          <>
            <div
              aria-hidden="true"
              className="gallery-pointer-glow pointer-events-none absolute inset-0"
            />
            {activeExhibit.id === 'prism-caustics' &&
            interactionMode === 'interact' ? (
              <PrismInteractionSurface
                exhibit={activeExhibit}
                pointerRef={pointerRef}
              />
            ) : null}
            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 bg-black/55 px-2 py-1 font-mono text-[12px] text-[var(--vfx-secondary)]">
              <Crosshair size={9} strokeWidth={1.5} />
              {activeExhibit.id === 'particle-morph'
                ? t.gallery.particleInteraction.darkroomHint
                : activeExhibit.id === 'ray-bounce-maze'
                  ? t.gallery.rayMazeInteraction.darkroomHint
                  : activeExhibit.id === 'audio-spectrum-stage'
                    ? t.gallery.audioStageInteraction.sequenceHint
                    : activeExhibit.id === 'neural-pulse-sandbox'
                      ? t.gallery.neuralPulseInteraction.darkroomHint
                      : activeExhibit.id === 'gpu-compute-matrix'
                        ? t.gallery.gpuComputeInteraction.stageHint
                        : t.gallery.darkroom.navigationHint}
            </div>
            {activeExhibit.id === 'laser-scan-hologram' ? (
              <div className="pointer-events-none absolute left-4 top-14 bg-black/55 px-2 py-1 font-mono text-[12px] text-signal">
                {t.gallery.hologramInteraction.hint}
              </div>
            ) : null}
            <div className="pointer-events-none absolute bottom-4 left-4 bg-black/55 px-2 py-1 font-mono text-[12px] text-[var(--text-secondary)]">
              {t.common.symbols.deltaTime} {timeScale.toFixed(2)}
              {t.common.symbols.multiplier} / {t.gallery.darkroom.liveField}
            </div>
            <div
              className="absolute left-3 top-12 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-0.5 border border-white/15 bg-black/75 p-1"
              data-camera-controls
            >
              {(['interact', 'orbit', 'pan'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={interactionMode === mode}
                  onClick={() => setInteractionMode(mode)}
                  className="min-h-11 px-1.5 text-xs text-mist aria-pressed:text-signal"
                >
                  {copy.interactionModes[mode]}
                </button>
              ))}
              <button
                type="button"
                aria-label={copy.zoomIn}
                onClick={() => {
                  orbitRef.current.distance = clamp(
                    orbitRef.current.distance - 0.5,
                    2.3,
                    8.4,
                  )
                }}
                className="size-11 text-lg"
              >
                +
              </button>
              <button
                type="button"
                aria-label={copy.zoomOut}
                onClick={() => {
                  orbitRef.current.distance = clamp(
                    orbitRef.current.distance + 0.5,
                    2.3,
                    8.4,
                  )
                }}
                className="size-11 text-lg"
              >
                −
              </button>
              <button
                type="button"
                onClick={resetView}
                className="min-h-11 px-2 text-xs"
              >
                {copy.cameraResetShort}
              </button>
              <button
                type="button"
                data-sidebar-toggle
                aria-expanded={!sidebarCollapsed}
                onClick={onToggleSidebar}
                className="hidden min-h-11 px-2 text-xs lg:block"
              >
                {copy.toggleParameters}
              </button>
            </div>
            <button
              type="button"
              aria-label={t.gallery.darkroom.resetCamera}
              title={t.gallery.darkroom.resetCamera}
              onClick={resetView}
              className="absolute right-4 top-4 grid size-8 place-items-center border border-white/10 bg-black/28 text-[var(--text-secondary)] backdrop-blur-md transition-colors hover:border-white/25 hover:text-frost"
            >
              <Maximize2 size={12} strokeWidth={1.6} />
            </button>
          </>
        ) : null}
      </div>
    </div>
  )
}
