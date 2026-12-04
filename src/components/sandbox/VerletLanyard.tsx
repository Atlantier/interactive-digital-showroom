import { useVerletRuntime } from './useVerletRuntime'
import { DirectionalControls } from '../ui/DirectionalControls'
import { isScrollLocked } from '../../hooks/useScrollLock'
import { useReducedMotion } from 'framer-motion'
import { Gauge, Link2Off, RefreshCw, Wind } from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useId,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { getVfxPreset } from '../../data/vfxPresets'
import { useInViewAnimation } from '../../hooks/useInViewAnimation'
import { getGravityMode } from '../../data/preferences'
import { formatTranslation, useI18n } from '../../i18n/useI18n'
import { useAppStore } from '../../store/useAppStore'
import { soundEngine } from '../../utils/soundEngine'
import { useSmoothScroll } from '../layout/SmoothScroll'
import { clamp } from '../../utils/mathPhysics'

import {
  WIND_AMPLITUDE,
  BADGE_SPECS,
  setSandboxDragLock,
  type VfxPalette,
  type SandboxWorld,
  type ActiveDrag,
} from './verletModel'
export function VerletLanyard({
  sectionId = 'sandbox',
}: {
  sectionId?: string | null
} = {}) {
  const { t, locale } = useI18n()
  const [selectedBadge, setSelectedBadge] = useState(0)
  const badgeSelectId = useId()
  const soundEnabled = useAppStore((state) => state.soundEnabled)
  const gravityMode = useAppStore((state) => state.gravityMode)
  const vfxPreset = useAppStore((state) => state.vfxPreset)
  const vfxPalette = useMemo(() => getVfxPreset(vfxPreset), [vfxPreset])
  const gravitySetting = getGravityMode(gravityMode)
  const lenis = useSmoothScroll()
  const stageRef = useRef<HTMLDivElement>(null)
  const particleCanvasRef = useRef<HTMLCanvasElement>(null)
  const worldRef = useRef<SandboxWorld | null>(null)
  const badgeRefs = useRef<Array<HTMLButtonElement | null>>([])
  const anchorRefs = useRef<Array<SVGCircleElement | null>>([])
  const ropeRefs = useRef<Array<SVGPathElement | null>>([])
  const ropeGlowRefs = useRef<Array<SVGPathElement | null>>([])
  const ropeShadowRefs = useRef<Array<SVGPathElement | null>>([])
  const ropeTextureRefs = useRef<Array<SVGPathElement | null>>([])
  const ropeHighlightRefs = useRef<Array<SVGPathElement | null>>([])
  const ropePulseGlowRefs = useRef<Array<SVGPathElement | null>>([])
  const ropePulseCoreRefs = useRef<Array<SVGPathElement | null>>([])
  const ropeGradientStartRefs = useRef<Array<SVGStopElement | null>>([])
  const ropeGradientMiddleRefs = useRef<Array<SVGStopElement | null>>([])
  const ropeGradientEndRefs = useRef<Array<SVGStopElement | null>>([])
  const clipRefs = useRef<Array<SVGGElement | null>>([])
  const statusRef = useRef<HTMLSpanElement>(null)
  const strainRef = useRef<HTMLSpanElement>(null)
  const contactRef = useRef<HTMLSpanElement>(null)
  const ruptureFlashRef = useRef<HTMLSpanElement>(null)
  const activeDragRef = useRef<ActiveDrag | null>(null)
  const soundEnabledRef = useRef(soundEnabled)
  const rebuildRef = useRef<() => void>(() => undefined)
  const resumeAnimationRef = useRef<() => void>(() => undefined)
  const interactionUntilRef = useRef(0)
  const gravityRef = useRef(gravitySetting.gravity)
  const lenisRef = useRef(lenis)
  const vfxPaletteRef = useRef<VfxPalette>(vfxPalette)
  const verletCopyRef = useRef(t.sandbox.verlet)
  const reducedMotion = Boolean(useReducedMotion())
  const windAmplitude = reducedMotion ? 0 : WIND_AMPLITUDE
  const inView = useInViewAnimation(stageRef)
  const inViewRef = useRef(inView)
  soundEnabledRef.current = soundEnabled
  gravityRef.current = gravitySetting.gravity
  lenisRef.current = lenis
  vfxPaletteRef.current = vfxPalette
  verletCopyRef.current = t.sandbox.verlet

  useEffect(() => {
    inViewRef.current = inView
    if (inView) resumeAnimationRef.current()
    if (!inView && activeDragRef.current) {
      const drag = activeDragRef.current
      activeDragRef.current = null
      const points = worldRef.current?.lanyards[drag.badgeIndex].points
      if (points) points[points.length - 1].pinned = false
      badgeRefs.current[drag.badgeIndex]?.setAttribute('data-dragging', 'false')
      const stage = stageRef.current
      if (stage?.hasPointerCapture(drag.pointerId))
        stage.releasePointerCapture(drag.pointerId)
      if (stage) setSandboxDragLock(stage, false)
      if (!isScrollLocked()) lenisRef.current?.start()
    }
  }, [inView])

  useVerletRuntime({
    stageRef,
    particleCanvasRef,
    worldRef,
    badgeRefs,
    anchorRefs,
    ropeRefs,
    ropeGlowRefs,
    ropeShadowRefs,
    ropeTextureRefs,
    ropeHighlightRefs,
    ropePulseGlowRefs,
    ropePulseCoreRefs,
    ropeGradientStartRefs,
    ropeGradientMiddleRefs,
    ropeGradientEndRefs,
    clipRefs,
    statusRef,
    strainRef,
    contactRef,
    ruptureFlashRef,
    activeDragRef,
    soundEnabledRef,
    rebuildRef,
    resumeAnimationRef,
    gravityRef,
    lenisRef,
    vfxPaletteRef,
    verletCopyRef,
    inViewRef,
    interactionUntilRef,
    reducedMotion,
    windAmplitude,
  })

  const pointerPosition = (event: ReactPointerEvent<HTMLElement>) => {
    const bounds = stageRef.current?.getBoundingClientRect()
    if (!bounds) return { x: 0, y: 0 }
    return {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    }
  }

  const handleBadgePointerDown = (
    badgeIndex: number,
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (activeDragRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const world = worldRef.current
    const stage = stageRef.current
    if (!world || !stage) return

    event.preventDefault()
    interactionUntilRef.current = performance.now() + 2000
    resumeAnimationRef.current()
    if (soundEnabled) {
      void soundEngine.unlock()
      soundEngine.playCardActivate()
    }
    const pointer = pointerPosition(event)
    const badge = world.badges[badgeIndex]
    activeDragRef.current = {
      badgeIndex,
      pointerId: event.pointerId,
      offsetX: pointer.x - badge.centerX,
      offsetY: pointer.y - badge.centerY,
      freeBody: !badge.attached,
    }
    stage.setPointerCapture(event.pointerId)
    setSandboxDragLock(stage, true)
    lenisRef.current?.stop()
    badgeRefs.current[badgeIndex]?.setAttribute('data-dragging', 'true')

    if (badge.attached) {
      const endpoint =
        world.lanyards[badgeIndex].points[world.lanyards[badgeIndex].points.length - 1]
      endpoint.pinned = true
    }
    if (statusRef.current) {
      statusRef.current.textContent = t.sandbox.verlet.status.tensionApplied
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current
    const world = worldRef.current
    if (!drag || !world || drag.pointerId !== event.pointerId) return

    event.preventDefault()
    const pointer = pointerPosition(event)
    const badge = world.badges[drag.badgeIndex]
    const targetCenterX = pointer.x - drag.offsetX
    const targetCenterY = pointer.y - drag.offsetY

    if (badge.attached) {
      const endpoint =
        world.lanyards[drag.badgeIndex].points[
          world.lanyards[drag.badgeIndex].points.length - 1
        ]
      const centerOffset = badge.halfHeight + 3
      const targetAnchorX = targetCenterX + Math.sin(badge.angle) * centerOffset
      const targetAnchorY = targetCenterY - Math.cos(badge.angle) * centerOffset
      endpoint.previousX = endpoint.x
      endpoint.previousY = endpoint.y
      endpoint.x = targetAnchorX
      endpoint.y = targetAnchorY
      endpoint.pinned = true
    } else {
      const velocityX = (targetCenterX - badge.centerX) / (1 / 60)
      const velocityY = (targetCenterY - badge.centerY) / (1 / 60)
      badge.centerX = targetCenterX
      badge.centerY = targetCenterY
      badge.velocityX = clamp(velocityX, -1_600, 1_600)
      badge.velocityY = clamp(velocityY, -1_600, 1_600)
      badge.angularVelocity += velocityX * 0.00042
    }
  }

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = activeDragRef.current
    const world = worldRef.current
    if (!drag || !world || drag.pointerId !== event.pointerId) return

    activeDragRef.current = null
    interactionUntilRef.current = performance.now() + 2000
    const badge = world.badges[drag.badgeIndex]
    if (badge.attached) {
      const endpoint =
        world.lanyards[drag.badgeIndex].points[
          world.lanyards[drag.badgeIndex].points.length - 1
        ]
      endpoint.pinned = false
    }

    const stage = stageRef.current
    if (stage?.hasPointerCapture(event.pointerId)) {
      stage.releasePointerCapture(event.pointerId)
    }
    badgeRefs.current[drag.badgeIndex]?.setAttribute('data-dragging', 'false')
    if (stage) setSandboxDragLock(stage, false)
    if (!isScrollLocked()) lenisRef.current?.start()
  }

  const nudgeBadge = (dx: number, dy: number) => {
    interactionUntilRef.current = performance.now() + 2000
    const world = worldRef.current
    if (!world) return
    const badge = world.badges[selectedBadge]
    if (badge.attached) {
      const points = world.lanyards[selectedBadge].points
      const endpoint = points[points.length - 1]
      endpoint.x += dx
      endpoint.y += dy
      endpoint.previousX = endpoint.x - dx * 0.25
      endpoint.previousY = endpoint.y - dy * 0.25
    } else {
      badge.centerX = clamp(
        badge.centerX + dx,
        badge.halfWidth,
        world.width - badge.halfWidth,
      )
      badge.centerY = clamp(
        badge.centerY + dy,
        badge.halfHeight,
        world.floorY - badge.halfHeight,
      )
      badge.velocityX = dx * 4
      badge.velocityY = dy * 4
    }
    resumeAnimationRef.current()
  }

  return (
    <section
      id={sectionId ?? undefined}
      data-verlet-sandbox
      aria-labelledby="sandbox-title"
      className="relative z-10 overflow-hidden border-t border-white/[0.07] bg-[#04070a]/92 backdrop-blur-[2px]"
    >
      <div className="mx-auto max-w-[1600px] px-5 py-20 sm:px-8 sm:py-24 md:px-12 lg:py-28">
        <div className="grid h-[325px] gap-8 border-b border-white/[0.08] pb-10 max-[359px]:h-[372px] md:h-[391px] md:grid-cols-[1.15fr_0.85fr] md:items-end md:pb-12 lg:h-[306px] min-[1600px]:h-[232px]">
          <div>
            <p className="mb-5 font-mono text-[11px] tracking-[0.16em] text-signal">
              {t.sandbox.verlet.eyebrow}
            </p>
            <h2
              id="sandbox-title"
              className="max-w-4xl text-4xl font-medium leading-[1.02] text-frost sm:text-5xl md:text-6xl xl:text-7xl"
            >
              {t.sandbox.verlet.titleLineOne}
              <br />
              {t.sandbox.verlet.titleLineTwo}
            </h2>
          </div>
          <div className="max-w-xl md:justify-self-end">
            <p className="text-sm leading-6 text-mist sm:text-base sm:leading-7">
              {t.sandbox.verlet.description}
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] text-[var(--text-secondary)]">
              {t.sandbox.verlet.techTags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
        </div>

        <div
          ref={stageRef}
          data-verlet-stage
          data-solver-iterations="12"
          data-max-strain="0"
          data-tension="0"
          data-overloaded="false"
          data-collision-count="0"
          data-detached-count="0"
          data-vfx-active-particles="0"
          data-vfx-impact-bursts="0"
          data-vfx-splits="0"
          data-vfx-floor-hits="0"
          data-vfx-arcs="0"
          data-vfx-arc-bursts="0"
          data-vfx-light-intensity="0"
          data-vfx-light-color="0,0,0"
          data-vfx-light-x="0"
          data-vfx-light-y="0"
          data-vfx-preset={vfxPreset}
          data-gravity-mode={gravityMode}
          className="sandbox-stage relative mt-8 h-[610px] touch-pan-y select-none overflow-hidden rounded-md border border-white/[0.1] bg-[#05080c]/90 shadow-[0_34px_120px_rgba(0,0,0,0.38)] sm:mt-10 sm:h-[670px]"
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
        >
          <div
            aria-hidden="true"
            className="sandbox-atmosphere pointer-events-none absolute inset-0"
          />
          <div
            aria-hidden="true"
            className="sandbox-grid pointer-events-none absolute inset-0 opacity-55"
          />
          <div aria-hidden="true" data-verlet-grid-light className="vfx-grid-light" />
          <div
            aria-hidden="true"
            data-verlet-lightfield
            className="vfx-environment-light sandbox-vfx-light"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 top-[77px] h-px bg-white/[0.07] sm:inset-x-8"
          />

          <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex items-start justify-between gap-3 sm:inset-x-5 sm:top-4">
            <div className="flex min-w-[160px] items-center gap-2 rounded border border-white/[0.08] bg-black/20 px-2.5 py-2 font-mono text-[11px] text-[var(--text-secondary)] backdrop-blur-md sm:min-w-[240px]">
              <Wind size={12} strokeWidth={1.5} className="shrink-0 text-signal/75" />
              <span
                ref={statusRef}
                data-sandbox-status
                data-localized-motion
                className="truncate text-[var(--text-primary)]"
              >
                {t.sandbox.verlet.status.nominal}
              </span>
              <span className="h-3 w-px bg-white/10" />
              <span className="hidden text-signal md:inline">
                {t.gravityModes[gravityMode].subtitle}
              </span>
              <span
                data-sandbox-status-dot
                className="hidden size-1 shrink-0 bg-signal sm:block"
              />
            </div>
            <button
              type="button"
              data-reforge-lanyards
              aria-label={t.sandbox.verlet.reforge.aria}
              title={t.sandbox.verlet.reforge.title}
              onClick={() => {
                if (soundEnabled) {
                  void soundEngine.unlock()
                  soundEngine.playCardActivate()
                }
                rebuildRef.current()
              }}
              className="pointer-events-auto inline-flex h-10 min-w-[96px] shrink-0 items-center justify-center gap-2 rounded border border-signal/30 bg-signal/[0.07] px-3 font-mono text-[11px] text-frost transition-colors hover:border-signal/55 hover:bg-signal/[0.12] sm:min-w-[156px]"
            >
              <RefreshCw size={12} strokeWidth={1.7} />
              <span className="hidden sm:inline">{t.sandbox.verlet.reforge.long}</span>
              <span className="sm:hidden">{t.sandbox.verlet.reforge.short}</span>
            </button>
          </div>

          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="lanyard-clip-metal" x1="8%" y1="0%" x2="92%" y2="100%">
                <stop offset="0%" stopColor="#f5fbfc" />
                <stop offset="18%" stopColor="#637178" />
                <stop offset="38%" stopColor="#dbe6e8" />
                <stop offset="63%" stopColor="#3c484e" />
                <stop offset="82%" stopColor="#b8c5c9" />
                <stop offset="100%" stopColor="#5e6b71" />
              </linearGradient>
              <linearGradient
                id="lanyard-clip-metal-dark"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#aebbc0" />
                <stop offset="42%" stopColor="#37434a" />
                <stop offset="100%" stopColor="#d2dde0" />
              </linearGradient>
              {BADGE_SPECS.map((_, index) => (
                <linearGradient
                  key={`rope-gradient-${index}`}
                  id={`lanyard-rope-gradient-${index}`}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="100%"
                >
                  <stop
                    ref={(element) => {
                      ropeGradientStartRefs.current[index] = element
                    }}
                    offset="0%"
                    stopColor="#4f5a60"
                  />
                  <stop
                    ref={(element) => {
                      ropeGradientMiddleRefs.current[index] = element
                    }}
                    offset="48%"
                    stopColor="#edf4f5"
                  />
                  <stop
                    ref={(element) => {
                      ropeGradientEndRefs.current[index] = element
                    }}
                    offset="100%"
                    stopColor="#849198"
                  />
                </linearGradient>
              ))}
            </defs>
            {BADGE_SPECS.map((spec, index) => (
              <g key={spec.id}>
                <circle
                  ref={(element) => {
                    anchorRefs.current[index] = element
                  }}
                  cx="0"
                  cy={78}
                  r="2.5"
                  fill="#dbe6e8"
                  stroke="#f5fbfc"
                  strokeOpacity="0.7"
                  strokeWidth="0.7"
                />
                <path
                  ref={(element) => {
                    ropeGlowRefs.current[index] = element
                  }}
                  data-lanyard-glow
                  fill="none"
                  stroke="var(--vfx-primary)"
                  strokeOpacity="0.24"
                  strokeWidth="11"
                  vectorEffect="non-scaling-stroke"
                  className="blur-[5px]"
                />
                <path
                  ref={(element) => {
                    ropeShadowRefs.current[index] = element
                  }}
                  data-lanyard-shadow
                  fill="none"
                  stroke="#010304"
                  strokeOpacity="0.92"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={(element) => {
                    ropeRefs.current[index] = element
                  }}
                  data-lanyard-path
                  fill="none"
                  stroke={`url(#lanyard-rope-gradient-${index})`}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={(element) => {
                    ropeTextureRefs.current[index] = element
                  }}
                  data-lanyard-texture
                  fill="none"
                  stroke="#f4f9fa"
                  strokeOpacity="0.28"
                  strokeWidth="1.9"
                  strokeDasharray="1 2.5"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={(element) => {
                    ropeHighlightRefs.current[index] = element
                  }}
                  data-lanyard-highlight
                  fill="none"
                  stroke="#f7fbfc"
                  strokeOpacity="0.72"
                  strokeWidth="0.65"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  ref={(element) => {
                    ropePulseGlowRefs.current[index] = element
                  }}
                  data-lanyard-pulse-glow
                  fill="none"
                  stroke="var(--vfx-secondary)"
                  strokeOpacity="0.32"
                  strokeWidth="6"
                  strokeDasharray="12 46"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="blur-[3px]"
                />
                <path
                  ref={(element) => {
                    ropePulseCoreRefs.current[index] = element
                  }}
                  data-lanyard-pulse
                  fill="none"
                  stroke="var(--vfx-tertiary)"
                  strokeOpacity="0.94"
                  strokeWidth="2"
                  strokeDasharray="12 46"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <g
                  ref={(element) => {
                    clipRefs.current[index] = element
                  }}
                  data-lanyard-clip
                  className="drop-shadow-[0_3px_4px_rgba(0,0,0,0.55)]"
                >
                  <rect
                    x="-5.2"
                    y="-5"
                    width="10.4"
                    height="15.5"
                    rx="4.2"
                    fill="url(#lanyard-clip-metal)"
                    stroke="#f4fbfc"
                    strokeOpacity="0.58"
                    strokeWidth="0.7"
                  />
                  <rect
                    x="-2.8"
                    y="-1.8"
                    width="5.6"
                    height="9.5"
                    rx="2.2"
                    fill="#06090c"
                    fillOpacity="0.72"
                    stroke="#202b31"
                    strokeWidth="0.8"
                  />
                  <rect
                    x="-3.6"
                    y="-7"
                    width="7.2"
                    height="4.2"
                    rx="1.8"
                    fill="url(#lanyard-clip-metal-dark)"
                    stroke="#e8f1f3"
                    strokeOpacity="0.42"
                    strokeWidth="0.55"
                  />
                  <circle cy="-6.9" r="0.8" fill="#f8fdff" fillOpacity="0.9" />
                </g>
              </g>
            ))}
          </svg>

          <canvas
            ref={particleCanvasRef}
            data-verlet-vfx-canvas
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[35] size-full"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[27px] z-20 h-px bg-gradient-to-r from-transparent via-signal/30 to-transparent"
          />
          <div
            aria-hidden="true"
            className="sandbox-floor-glow pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[28px]"
          />

          {BADGE_SPECS.map((spec, index) => {
            const Icon = spec.icon
            const badgeCopy = t.sandbox.verlet.badges[spec.id]
            const dragLabel = formatTranslation(t.sandbox.verlet.dragBadge, {
              badge: badgeCopy.title,
            })
            const accessibleLabel =
              `${badgeCopy.eyebrow}${badgeCopy.title}` +
              `${badgeCopy.subtitle}: ${dragLabel}`
            return (
              <button
                key={spec.id}
                ref={(element) => {
                  badgeRefs.current[index] = element
                }}
                type="button"
                data-verlet-badge={spec.id}
                data-dragging="false"
                data-detached="false"
                aria-label={accessibleLabel}
                onFocus={() => setSelectedBadge(index)}
                onClick={() => setSelectedBadge(index)}
                title={dragLabel}
                onPointerDown={(event) => handleBadgePointerDown(index, event)}
                onDragStart={(event) => event.preventDefault()}
                style={
                  {
                    '--badge-accent': spec.accent,
                  } as CSSProperties
                }
                className="sandbox-badge absolute left-0 top-0 z-20 m-0 flex touch-none flex-col overflow-hidden rounded-[5px] border border-white/15 p-2 text-left outline-none sm:p-3"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-1/2 top-[5px] size-2 -translate-x-1/2 rounded-full border border-white/20 bg-void/85 shadow-[0_0_0_2px_rgba(0,0,0,0.22)]"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ backgroundColor: spec.accent }}
                />

                <span className="mt-2 flex min-w-0 items-center justify-between gap-1">
                  <span
                    className="grid size-5 shrink-0 place-items-center rounded-[3px] border border-white/10 bg-black/25 sm:size-6"
                    style={{ color: spec.accent }}
                  >
                    <Icon className="size-3 sm:size-3.5" strokeWidth={1.4} />
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                    {badgeCopy.eyebrow}
                  </span>
                </span>

                <span className="mt-auto min-w-0">
                  <span className="block text-[11px] font-medium leading-[1.2] text-frost sm:text-[13px]">
                    {badgeCopy.title}
                  </span>
                  <span className="mt-1 hidden font-mono text-[11px] text-[var(--text-secondary)] sm:block">
                    {badgeCopy.subtitle}
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 right-1.5 size-1 rotate-45"
                  style={{ backgroundColor: spec.accent }}
                />
              </button>
            )
          })}

          <span
            ref={ruptureFlashRef}
            aria-hidden="true"
            className="sandbox-rupture-flash pointer-events-none absolute z-50 size-0"
          />

          <div className="pointer-events-none absolute bottom-2 left-3 z-40 flex items-center gap-4 font-mono text-[11px] text-[var(--text-secondary)] sm:left-5">
            <span className="flex items-center gap-1.5">
              <Gauge size={10} strokeWidth={1.5} />
              {t.sandbox.verlet.telemetry.strain}
              <span
                ref={strainRef}
                data-sandbox-strain
                className="text-[var(--text-primary)]"
              >
                0.00x
              </span>
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              <Link2Off size={10} strokeWidth={1.5} />
              {t.sandbox.verlet.telemetry.contacts}
              <span ref={contactRef} className="text-[var(--text-primary)]">
                0
              </span>
            </span>
          </div>
          <span className="pointer-events-none absolute bottom-2 right-3 z-40 font-mono text-[11px] text-[var(--text-secondary)] sm:right-5">
            {t.sandbox.verlet.telemetry.solver}
          </span>
        </div>
        <div
          className="mt-4 flex flex-wrap items-end gap-4 border border-white/10 bg-black/25 p-4"
          data-verlet-alternative-controls
        >
          <div>
            <label
              htmlFor={badgeSelectId}
              className="mb-2 block text-xs text-[var(--text-secondary)]"
            >
              {locale === 'zh' ? '选择吊牌' : 'Choose a badge'}
            </label>
            <select
              id={badgeSelectId}
              value={selectedBadge}
              onChange={(event) => setSelectedBadge(Number(event.target.value))}
              className="min-h-11 max-w-full border border-white/20 bg-void px-3 text-sm text-frost"
            >
              {BADGE_SPECS.map((spec, index) => (
                <option value={index} key={spec.id}>
                  {t.sandbox.verlet.badges[spec.id].title}
                </option>
              ))}
            </select>
          </div>
          <DirectionalControls
            label={locale === 'zh' ? '无需拖拽：推动吊牌' : 'Push badge without dragging'}
            onMove={nudgeBadge}
          />
        </div>
      </div>
    </section>
  )
}
