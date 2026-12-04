import { isScrollLocked } from '../../hooks/useScrollLock'

import { useLayoutEffect } from 'react'
import {
  recordPhysicsSolveTime,
  setParticleSourceCount,
} from '../../store/performanceTelemetry'
import { diagnosticsEnabled } from '../../utils/diagnostics'
import { soundEngine } from '../../utils/soundEngine'
import {
  createVfxIllumination,
  VfxLightningArcPool,
  VfxParticlePool,
} from '../../utils/vfxParticleEngine'
import { useSmoothScroll } from '../layout/SmoothScroll'
import {
  aabbOverlaps,
  clamp,
  computeAABB,
  constrainVerletPoints,
  damp,
  elasticImpulse,
  getOBBHorizontalExtent,
  getOBBVerticalExtent,
  integrateVerlet,
  measureMaxConstraintStrain,
  physicsFrameDelta,
  relaxConstraints,
  testOBBCollision,
  type AABB,
  type OBBContact,
} from '../../utils/mathPhysics'

import {
  SOLVER_ITERATIONS,
  VERLET_MAX_STEP,
  RUPTURE_STRAIN,
  OVERLOAD_GRACE,
  BADGE_SPECS,
  createSandboxWorld,
  smoothstepRange,
  mixHexColor,
  getLanyardAccent,
  getColorChannels,
  getDisplayPointX,
  getDisplayPointY,
  getRopePath,
  updateAttachedBadge,
  integrateFreeBadge,
  setSandboxDragLock,
  type VfxPalette,
  type SandboxWorld,
  type ActiveDrag,
} from './verletModel'
import type { RefObject } from 'react'
import type { TranslationDictionary } from '../../i18n/useI18n'

interface VerletRuntimeInputs {
  stageRef: RefObject<HTMLDivElement | null>
  particleCanvasRef: RefObject<HTMLCanvasElement | null>
  worldRef: RefObject<SandboxWorld | null | null>
  badgeRefs: RefObject<Array<HTMLButtonElement | null>>
  anchorRefs: RefObject<Array<SVGCircleElement | null>>
  ropeRefs: RefObject<Array<SVGPathElement | null>>
  ropeGlowRefs: RefObject<Array<SVGPathElement | null>>
  ropeShadowRefs: RefObject<Array<SVGPathElement | null>>
  ropeTextureRefs: RefObject<Array<SVGPathElement | null>>
  ropeHighlightRefs: RefObject<Array<SVGPathElement | null>>
  ropePulseGlowRefs: RefObject<Array<SVGPathElement | null>>
  ropePulseCoreRefs: RefObject<Array<SVGPathElement | null>>
  ropeGradientStartRefs: RefObject<Array<SVGStopElement | null>>
  ropeGradientMiddleRefs: RefObject<Array<SVGStopElement | null>>
  ropeGradientEndRefs: RefObject<Array<SVGStopElement | null>>
  clipRefs: RefObject<Array<SVGGElement | null>>
  statusRef: RefObject<HTMLSpanElement | null>
  strainRef: RefObject<HTMLSpanElement | null>
  contactRef: RefObject<HTMLSpanElement | null>
  ruptureFlashRef: RefObject<HTMLSpanElement | null>
  activeDragRef: RefObject<ActiveDrag | null | null>
  soundEnabledRef: RefObject<boolean>
  rebuildRef: RefObject<() => void>
  resumeAnimationRef: RefObject<() => void>
  gravityRef: RefObject<number>
  lenisRef: RefObject<ReturnType<typeof useSmoothScroll>>
  vfxPaletteRef: RefObject<VfxPalette>
  verletCopyRef: RefObject<TranslationDictionary['sandbox']['verlet']>
  inViewRef: RefObject<boolean>
  interactionUntilRef: RefObject<number>
  reducedMotion: boolean
  windAmplitude: number
}

export function useVerletRuntime({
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
}: VerletRuntimeInputs) {
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    let world: SandboxWorld | null = null
    let animationFrame = 0
    let telemetryElapsed = 0
    let resizeFrame = 0
    let disposed = false
    let lastWidth = 0
    let lastHeight = 0
    const velocityBuffer = new Float32Array(BADGE_SPECS.length * 2)
    const inverseMassBuffer = new Float32Array(BADGE_SPECS.length)
    const boundsA: AABB = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
    const boundsB: AABB = { minX: 0, minY: 0, maxX: 0, maxY: 0 }
    const contact: OBBContact = {
      normalX: 0,
      normalY: 0,
      penetration: 0,
      contactX: 0,
      contactY: 0,
    }
    const lightningPool = new VfxLightningArcPool(10)
    let particlePool: VfxParticlePool | null = null
    let particleContext: CanvasRenderingContext2D | null = null
    const particleLight = createVfxIllumination()
    const arcLight = createVfxIllumination()
    const initialLightChannels = getColorChannels(vfxPaletteRef.current.secondary)
    let lightEnvelope = 0
    let lightRed = initialLightChannels.red
    let lightGreen = initialLightChannels.green
    let lightBlue = initialLightChannels.blue

    const updateDynamicLight = (delta = 1 / 60) => {
      const particleEnergy = particlePool
        ? particlePool.getIllumination(particleLight).energy
        : 0
      const arcEnergy = lightningPool.getIllumination(arcLight).energy
      const totalEnergy = particleEnergy + arcEnergy
      let targetIntensity = 0
      if (totalEnergy > 0.001) {
        const lightX =
          (particleLight.x * particleEnergy + arcLight.x * arcEnergy) / totalEnergy
        const lightY =
          (particleLight.y * particleEnergy + arcLight.y * arcEnergy) / totalEnergy
        targetIntensity = clamp(totalEnergy / 74, 0, 1)
        lightRed = Math.round(
          (particleLight.r * particleEnergy + arcLight.r * arcEnergy) / totalEnergy,
        )
        lightGreen = Math.round(
          (particleLight.g * particleEnergy + arcLight.g * arcEnergy) / totalEnergy,
        )
        lightBlue = Math.round(
          (particleLight.b * particleEnergy + arcLight.b * arcEnergy) / totalEnergy,
        )

        stage.style.setProperty(
          '--vfx-light-x',
          `${clamp(lightX, 0, world?.width ?? lightX).toFixed(1)}px`,
        )
        stage.style.setProperty(
          '--vfx-light-y',
          `${clamp(lightY, 0, world?.height ?? lightY).toFixed(1)}px`,
        )
        stage.style.setProperty('--vfx-light-r', String(lightRed))
        stage.style.setProperty('--vfx-light-g', String(lightGreen))
        stage.style.setProperty('--vfx-light-b', String(lightBlue))
        stage.style.setProperty(
          '--vfx-light-spread',
          `${(24 + targetIntensity * 22).toFixed(1)}%`,
        )
        stage.dataset.vfxLightColor = `${lightRed},${lightGreen},${lightBlue}`
        stage.dataset.vfxLightX = lightX.toFixed(1)
        stage.dataset.vfxLightY = lightY.toFixed(1)
      }

      const targetOpacity = targetIntensity * 0.78
      lightEnvelope =
        targetOpacity >= lightEnvelope
          ? targetOpacity
          : Math.max(targetOpacity, lightEnvelope * Math.exp(-8.5 * delta))
      if (lightEnvelope < 0.002) {
        lightEnvelope = 0
        stage.style.setProperty('--vfx-light-opacity', '0')
        stage.dataset.vfxLightIntensity = '0'
        return
      }

      stage.style.setProperty('--vfx-light-opacity', lightEnvelope.toFixed(3))
      stage.dataset.vfxLightIntensity = Math.max(
        targetIntensity,
        lightEnvelope / 0.78,
      ).toFixed(3)
    }

    const emitImpactSparks = (
      x: number,
      y: number,
      normalX: number,
      normalY: number,
      impulse: number,
    ) => {
      if (!particlePool || impulse < 18) return
      const palette = vfxPaletteRef.current
      const strength = clamp((impulse - 18) / 620, 0, 1)
      const count = Math.round(15 + strength * 25)
      const tangentX = -normalY
      const tangentY = normalX
      const side = Math.random() < 0.5 ? -1 : 1

      particlePool.emit({
        origin: { x, y },
        count,
        originJitter: { x: 2.5, y: 2.5 },
        direction: {
          x: tangentX * side,
          y: tangentY * side,
        },
        spread: 0.43 + strength * 0.38,
        speed: [125 + strength * 80, 355 + strength * 225],
        life: [0.38 + strength * 0.08, 0.88 + strength * 0.3],
        size: [1.1, 2.5],
        color: [palette.tertiary, palette.secondary],
        alpha: [1, 0],
        gravity: { x: 0, y: 760, z: 0 },
        drag: 0.24,
        turbulence: 75,
        turbulenceFrequency: 23,
        bounce: 0.6,
        splitChance: 0.82,
        maxSplitDepth: 1,
        renderMode: 'streak',
        stretch: 0.072,
        glow: 1.8,
        fadeIn: 0.025,
        floorCollision: true,
      })
      particlePool.emit({
        origin: { x, y },
        count: 3,
        direction: { x: normalX, y: normalY },
        spread: Math.PI,
        speed: [12, 48],
        life: [0.12, 0.24],
        size: [3, 4.8],
        color: ['#fffef2', palette.primary],
        alpha: [0.9, 0],
        drag: 2.8,
        renderMode: 'plasma',
        glow: 2.2,
        fadeIn: 0.08,
      })
      stage.dataset.vfxImpactBursts = String(
        Number(stage.dataset.vfxImpactBursts ?? '0') + 1,
      )
    }

    const spawnBrokenEmbers = (nextWorld: SandboxWorld) => {
      if (!particlePool) return
      const palette = vfxPaletteRef.current
      for (let index = 0; index < nextWorld.lanyards.length; index += 1) {
        const lanyard = nextWorld.lanyards[index]
        if (!lanyard.broken || nextWorld.time < lanyard.nextEmberAt) {
          continue
        }
        lanyard.nextEmberAt = nextWorld.time + 0.055 + Math.random() * 0.05
        particlePool.emit({
          origin: {
            x: lanyard.breakX + (Math.random() * 2 - 1) * 4,
            y: lanyard.breakY + (Math.random() * 2 - 1) * 4,
          },
          count: Math.random() < 0.24 ? 2 : 1,
          direction: {
            x: Math.random() * 2 - 1,
            y: -0.35 - Math.random() * 0.9,
          },
          spread: 0.75,
          speed: [45, 180],
          life: [0.18, 0.42],
          size: [0.45, 1.15],
          color: [palette.tertiary, palette.secondary],
          alpha: [0.9, 0],
          gravity: { x: 0, y: 440, z: 0 },
          drag: 0.6,
          turbulence: 160,
          turbulenceFrequency: 38,
          bounce: 0.6,
          renderMode: 'streak',
          stretch: 0.02,
          glow: 1.8,
          floorCollision: true,
        })
      }
    }

    const configureParticleCanvas = (nextWorld: SandboxWorld) => {
      const canvas = particleCanvasRef.current
      if (!canvas) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.round(nextWorld.width * dpr))
      canvas.height = Math.max(1, Math.round(nextWorld.height * dpr))
      const context = canvas.getContext('2d')
      if (!context) return
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      particleContext = context

      if (!particlePool) {
        particlePool = new VfxParticlePool({
          capacity: 1_600,
          space: '2d',
          bounds: {
            left: 0,
            right: nextWorld.width,
            top: 0,
            floorY: nextWorld.floorY,
          },
        })
      } else {
        particlePool.clear()
        particlePool.setBounds({
          left: 0,
          right: nextWorld.width,
          top: 0,
          floorY: nextWorld.floorY,
        })
      }
      lightningPool.clear()
    }

    const setStatus = (label: string) => {
      if (statusRef.current) statusRef.current.textContent = label
    }

    const triggerRuptureFlash = (x: number, y: number) => {
      const flash = ruptureFlashRef.current
      if (!flash) return
      flash.style.left = `${clamp(x, 0, world?.width ?? 1)}px`
      flash.style.top = `${clamp(y, 0, world?.height ?? 1)}px`
      flash.classList.remove('sandbox-rupture-active')
      void flash.offsetWidth
      flash.classList.add('sandbox-rupture-active')
    }

    const renderWorld = (nextWorld: SandboxWorld) => {
      const palette = vfxPaletteRef.current
      for (let index = 0; index < nextWorld.lanyards.length; index += 1) {
        const lanyard = nextWorld.lanyards[index]
        const warning = smoothstepRange(0.52, 0.96, lanyard.tension)
        const jitter = lanyard.broken
          ? 0
          : warning * warning * (reducedMotion ? 0.35 : 2.2)
        const phase = index * 2.37
        const ropePath = lanyard.broken
          ? ''
          : getRopePath(lanyard.points, nextWorld.time, jitter, phase)
        const root = lanyard.points[0]
        const endpointIndex = lanyard.points.length - 1
        const badge = nextWorld.badges[index]
        const endpointX = badge.attached
          ? getDisplayPointX(lanyard.points, endpointIndex, nextWorld.time, jitter, phase)
          : badge.centerX + Math.sin(badge.angle) * (badge.halfHeight + 3)
        const endpointY = badge.attached
          ? getDisplayPointY(lanyard.points, endpointIndex, nextWorld.time, jitter, phase)
          : badge.centerY - Math.cos(badge.angle) * (badge.halfHeight + 3)

        anchorRefs.current[index]?.setAttribute('cx', String(root.x))
        anchorRefs.current[index]?.setAttribute('cy', String(root.y))
        ropeShadowRefs.current[index]?.setAttribute('d', ropePath)
        ropeRefs.current[index]?.setAttribute('d', ropePath)
        ropeGlowRefs.current[index]?.setAttribute('d', ropePath)
        ropeTextureRefs.current[index]?.setAttribute('d', ropePath)
        ropeHighlightRefs.current[index]?.setAttribute('d', ropePath)
        ropePulseGlowRefs.current[index]?.setAttribute('d', ropePath)
        ropePulseCoreRefs.current[index]?.setAttribute('d', ropePath)
        ropeRefs.current[index]?.setAttribute('data-tension', lanyard.tension.toFixed(3))
        ropeTextureRefs.current[index]?.setAttribute(
          'stroke-dashoffset',
          String(-nextWorld.time * 18),
        )
        const photonOffset = -((nextWorld.time * 310 + index * 17) % 118)
        ropePulseGlowRefs.current[index]?.setAttribute(
          'stroke-dashoffset',
          String(photonOffset),
        )
        ropePulseCoreRefs.current[index]?.setAttribute(
          'stroke-dashoffset',
          String(photonOffset),
        )
        ropePulseGlowRefs.current[index]?.setAttribute(
          'stroke-opacity',
          String(lanyard.broken ? 0 : 0.3 + warning * 0.16),
        )
        ropePulseCoreRefs.current[index]?.setAttribute(
          'stroke-opacity',
          String(lanyard.broken ? 0 : 0.94 - warning * 0.2),
        )

        ropeGradientStartRefs.current[index]?.setAttribute(
          'stop-color',
          mixHexColor('#4f5a60', '#ff223a', warning),
        )
        ropeGradientMiddleRefs.current[index]?.setAttribute(
          'stop-color',
          mixHexColor('#edf4f5', '#ffb09b', warning),
        )
        ropeGradientEndRefs.current[index]?.setAttribute(
          'stop-color',
          mixHexColor('#849198', '#ff4c60', warning),
        )
        ropeGlowRefs.current[index]?.setAttribute(
          'stroke',
          mixHexColor(getLanyardAccent(palette, index), '#ff2038', warning),
        )
        ropeGlowRefs.current[index]?.setAttribute(
          'stroke-opacity',
          String(0.22 + warning * 0.34),
        )
        ropeTextureRefs.current[index]?.setAttribute(
          'stroke',
          mixHexColor('#f4f9fa', '#ffc0b2', warning),
        )
        ropeHighlightRefs.current[index]?.setAttribute(
          'stroke',
          mixHexColor('#f7fbfc', '#ffd4ca', warning),
        )
        clipRefs.current[index]?.setAttribute(
          'transform',
          `translate(${endpointX.toFixed(2)} ${endpointY.toFixed(2)}) rotate(${(
            badge.angle * (180 / Math.PI)
          ).toFixed(2)})`,
        )

        const element = badgeRefs.current[index]
        if (!element) continue

        const width = badge.halfWidth * 2
        const height = badge.halfHeight * 2
        const left = badge.centerX - badge.halfWidth
        const top = badge.centerY - badge.halfHeight
        element.style.width = `${width.toFixed(2)}px`
        element.style.height = `${height.toFixed(2)}px`
        element.style.transform =
          `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0) ` +
          `rotate(${badge.angle.toFixed(4)}rad)`
        element.dataset.contact = badge.contactUntil > nextWorld.time ? 'true' : 'false'
        element.dataset.detached = badge.attached ? 'false' : 'true'
        element.style.zIndex = badge.attached ? `${20 + index}` : `${30 + index}`
      }
    }

    const updateTelemetry = (nextWorld: SandboxWorld) => {
      let detachedCount = 0
      let maximumTension = 0
      for (let index = 0; index < nextWorld.badges.length; index += 1) {
        if (!nextWorld.badges[index].attached) detachedCount += 1
      }
      for (let index = 0; index < nextWorld.lanyards.length; index += 1) {
        maximumTension = Math.max(maximumTension, nextWorld.lanyards[index].tension)
      }
      const strain = nextWorld.strain.toFixed(2)
      if (diagnosticsEnabled) {
        stage.dataset.maxStrain = nextWorld.peakStrain.toFixed(2)
        stage.dataset.tension = maximumTension.toFixed(3)
        stage.dataset.overloaded =
          maximumTension > 0.62 && detachedCount === 0 ? 'true' : 'false'
        stage.dataset.collisionCount = String(nextWorld.collisionCount)
        stage.dataset.detachedCount = String(detachedCount)
        stage.dataset.solverIterations = String(SOLVER_ITERATIONS)
        stage.dataset.ruptured = detachedCount > 0 ? 'true' : 'false'
      }

      if (strainRef.current) {
        strainRef.current.textContent = `${strain}x`
      }
      if (contactRef.current) {
        contactRef.current.textContent = String(nextWorld.collisionCount)
      }

      if (detachedCount > 0) {
        setStatus(verletCopyRef.current.status.ruptureDetected)
      } else if (maximumTension > 0.62) {
        setStatus(verletCopyRef.current.status.tensionOverload)
      } else if (activeDragRef.current) {
        setStatus(verletCopyRef.current.status.tensionApplied)
      } else {
        setStatus(verletCopyRef.current.status.nominal)
      }
    }

    const rebuildWorld = () => {
      const bounds = stage.getBoundingClientRect()
      if (bounds.width < 20 || bounds.height < 20) return
      lastWidth = bounds.width
      lastHeight = bounds.height
      world = createSandboxWorld(bounds.width, bounds.height)
      worldRef.current = world
      configureParticleCanvas(world)
      lightEnvelope = 0
      updateDynamicLight()
      activeDragRef.current = null
      setSandboxDragLock(stage, false)
      if (!isScrollLocked()) lenisRef.current?.start()
      for (let index = 0; index < badgeRefs.current.length; index += 1) {
        const element = badgeRefs.current[index]
        if (element) element.dataset.dragging = 'false'
      }
      renderWorld(world)
      updateTelemetry(world)
    }

    const ruptureLanyard = (nextWorld: SandboxWorld, badgeIndex: number) => {
      const lanyard = nextWorld.lanyards[badgeIndex]
      if (lanyard.broken) return

      const badge = nextWorld.badges[badgeIndex]
      const endpoint = lanyard.points[lanyard.points.length - 1]
      const drag = activeDragRef.current
      const clampedX = clamp(
        badge.centerX,
        badge.halfWidth + 8,
        nextWorld.width - badge.halfWidth - 8,
      )
      const clampedY = clamp(
        badge.centerY,
        badge.halfHeight + 82,
        nextWorld.height * 0.62,
      )

      badge.centerX = clampedX
      badge.centerY = clampedY
      badge.velocityX = clamp((endpoint.x - endpoint.previousX) * 2.4, -190, 190)
      badge.velocityY = clamp((endpoint.y - endpoint.previousY) * 0.45, -20, 120)
      badge.angularVelocity += (badgeIndex % 2 === 0 ? 1 : -1) * 3.2
      badge.attached = false
      lanyard.broken = true
      lanyard.tension = 1
      lanyard.breakX = endpoint.x
      lanyard.breakY = endpoint.y
      lanyard.nextEmberAt = nextWorld.time + 0.035
      endpoint.pinned = false
      nextWorld.strain = RUPTURE_STRAIN

      triggerRuptureFlash(endpoint.x, endpoint.y)
      const previousPoint = lanyard.points[lanyard.points.length - 2]
      const tangentLength =
        Math.hypot(endpoint.x - previousPoint.x, endpoint.y - previousPoint.y) || 1
      const tangentX = (endpoint.x - previousPoint.x) / tangentLength
      const tangentY = (endpoint.y - previousPoint.y) / tangentLength
      const palette = vfxPaletteRef.current
      lightningPool.spawn({
        start: {
          x: endpoint.x - tangentX * 25,
          y: endpoint.y - tangentY * 25,
        },
        end: {
          x: endpoint.x + tangentX * 52,
          y: endpoint.y + tangentY * 52,
        },
        duration: 0.25,
        color: palette.tertiary,
        branches: 4,
        amplitude: 22,
        width: 1.15,
        flashRadius: 64,
      })
      lightningPool.spawn({
        start: {
          x: endpoint.x + tangentY * 8,
          y: endpoint.y - tangentX * 8,
        },
        end: {
          x: endpoint.x - tangentY * 43,
          y: endpoint.y + tangentX * 43,
        },
        duration: 0.2,
        color: palette.secondary,
        branches: 2,
        amplitude: 14,
        width: 0.8,
        flashRadius: 44,
      })
      stage.dataset.vfxArcBursts = String(Number(stage.dataset.vfxArcBursts ?? '0') + 1)
      particlePool?.emit({
        origin: { x: endpoint.x, y: endpoint.y },
        count: 30,
        direction: { x: tangentX, y: tangentY },
        spread: Math.PI * 1.8,
        speed: [95, 390],
        life: [0.3, 0.95],
        size: [0.7, 1.7],
        color: ['#efffff', palette.secondary],
        alpha: [1, 0],
        gravity: { x: 0, y: 540, z: 0 },
        drag: 0.32,
        turbulence: 180,
        turbulenceFrequency: 32,
        bounce: 0.6,
        splitChance: 0.7,
        maxSplitDepth: 1,
        renderMode: 'streak',
        stretch: 0.025,
        glow: 1.8,
        floorCollision: true,
      })
      setSandboxDragLock(stage, false)
      if (drag && stage.hasPointerCapture(drag.pointerId)) {
        stage.releasePointerCapture(drag.pointerId)
      }
      activeDragRef.current = null
      badgeRefs.current[badgeIndex]?.setAttribute('data-dragging', 'false')
      setStatus(verletCopyRef.current.status.ruptureDetected)
      if (soundEnabledRef.current) {
        soundEngine.playRopeSnap()
      }
    }

    const applyBadgeFloorCollision = (
      nextWorld: SandboxWorld,
      badgeIndex: number,
      delta: number,
    ) => {
      const badge = nextWorld.badges[badgeIndex]
      const horizontalExtent = getOBBHorizontalExtent(
        badge.halfWidth,
        badge.halfHeight,
        badge.angle,
      )
      const verticalExtent = getOBBVerticalExtent(
        badge.halfWidth,
        badge.halfHeight,
        badge.angle,
      )

      if (badge.centerX - horizontalExtent < 0) {
        const wallImpact = Math.abs(badge.velocityX)
        badge.centerX = horizontalExtent
        if (badge.velocityX < 0) {
          if (wallImpact > 58) {
            emitImpactSparks(1, badge.centerY, 1, 0, wallImpact)
          }
          badge.velocityX *= -0.36
        }
      } else if (badge.centerX + horizontalExtent > nextWorld.width) {
        const wallImpact = Math.abs(badge.velocityX)
        badge.centerX = nextWorld.width - horizontalExtent
        if (badge.velocityX > 0) {
          if (wallImpact > 58) {
            emitImpactSparks(nextWorld.width - 1, badge.centerY, -1, 0, wallImpact)
          }
          badge.velocityX *= -0.36
        }
      }

      if (badge.centerY + verticalExtent > nextWorld.floorY) {
        badge.centerY = nextWorld.floorY - verticalExtent
        if (badge.velocityY > 0) {
          const impactSpeed = badge.velocityY
          emitImpactSparks(badge.centerX, nextWorld.floorY - 1, 0, -1, impactSpeed)
          badge.velocityY = impactSpeed < 42 ? 0 : -impactSpeed * 0.46
          badge.velocityX *= 0.86
          badge.angularVelocity += badge.velocityX * 0.0012
          if (impactSpeed > 72) {
            nextWorld.collisionCount += 1
            if (soundEnabledRef.current) {
              soundEngine.playPhysicsCollision(impactSpeed)
            }
          }
        }
      }

      if (badge.attached) {
        const lanyard = nextWorld.lanyards[badgeIndex]
        const endpoint = lanyard.points[lanyard.points.length - 1]
        const centerOffset = badge.halfHeight + 3
        const targetX = badge.centerX + Math.sin(badge.angle) * centerOffset
        const targetY = badge.centerY - Math.cos(badge.angle) * centerOffset
        endpoint.previousX = endpoint.x - (targetX - endpoint.x) * delta * 12
        endpoint.previousY = endpoint.y - (targetY - endpoint.y) * delta * 12
        endpoint.x = targetX
        endpoint.y = targetY
      }
    }

    const resolveBadgeCollisions = (nextWorld: SandboxWorld, delta: number) => {
      for (let pass = 0; pass < 2; pass += 1) {
        for (let index = 0; index < nextWorld.badges.length; index += 1) {
          const badgeA = nextWorld.badges[index]
          inverseMassBuffer[index] = badgeA.attached ? 1.15 : 1
          if (badgeA.attached) {
            const points = nextWorld.lanyards[index].points
            const endpoint = points[points.length - 1]
            velocityBuffer[index * 2] = clamp(
              (endpoint.x - endpoint.previousX) / delta,
              -1_800,
              1_800,
            )
            velocityBuffer[index * 2 + 1] = clamp(
              (endpoint.y - endpoint.previousY) / delta,
              -1_800,
              1_800,
            )
          } else {
            velocityBuffer[index * 2] = badgeA.velocityX
            velocityBuffer[index * 2 + 1] = badgeA.velocityY
          }
        }

        for (let indexA = 0; indexA < nextWorld.badges.length; indexA += 1) {
          const badgeA = nextWorld.badges[indexA]
          computeAABB(badgeA, boundsA)

          for (let indexB = indexA + 1; indexB < nextWorld.badges.length; indexB += 1) {
            const badgeB = nextWorld.badges[indexB]
            computeAABB(badgeB, boundsB)
            if (!aabbOverlaps(boundsA, boundsB)) continue
            if (!testOBBCollision(badgeA, badgeB, contact)) continue

            const inverseMassA = inverseMassBuffer[indexA]
            const inverseMassB = inverseMassBuffer[indexB]
            const inverseMassTotal = inverseMassA + inverseMassB
            const separation = (contact.penetration * 0.54) / inverseMassTotal

            badgeA.centerX -= contact.normalX * separation * inverseMassA
            badgeA.centerY -= contact.normalY * separation * inverseMassA
            badgeB.centerX += contact.normalX * separation * inverseMassB
            badgeB.centerY += contact.normalY * separation * inverseMassB

            const velocityAx = velocityBuffer[indexA * 2]
            const velocityAy = velocityBuffer[indexA * 2 + 1]
            const velocityBx = velocityBuffer[indexB * 2]
            const velocityBy = velocityBuffer[indexB * 2 + 1]
            const relativeImpactSpeed = Math.hypot(
              velocityBx - velocityAx,
              velocityBy - velocityAy,
            )
            const impulse = elasticImpulse(
              velocityBx - velocityAx,
              velocityBy - velocityAy,
              contact.normalX,
              contact.normalY,
              inverseMassA,
              inverseMassB,
            )
            const isNewContact =
              badgeA.contactUntil <= nextWorld.time &&
              badgeB.contactUntil <= nextWorld.time

            if (impulse > 0) {
              const velocityAxNext = velocityAx - impulse * inverseMassA * contact.normalX
              const velocityAyNext = velocityAy - impulse * inverseMassA * contact.normalY
              const velocityBxNext = velocityBx + impulse * inverseMassB * contact.normalX
              const velocityByNext = velocityBy + impulse * inverseMassB * contact.normalY
              velocityBuffer[indexA * 2] = velocityAxNext
              velocityBuffer[indexA * 2 + 1] = velocityAyNext
              velocityBuffer[indexB * 2] = velocityBxNext
              velocityBuffer[indexB * 2 + 1] = velocityByNext

              const tangentVelocity =
                (velocityBx - velocityAx) * -contact.normalY +
                (velocityBy - velocityAy) * contact.normalX
              badgeA.angularVelocity -= tangentVelocity * 0.0012
              badgeB.angularVelocity += tangentVelocity * 0.0012
              badgeA.contactUntil = nextWorld.time + 0.12
              badgeB.contactUntil = nextWorld.time + 0.12
              if (isNewContact) {
                nextWorld.collisionCount += 1
                emitImpactSparks(
                  contact.contactX,
                  contact.contactY,
                  contact.normalX,
                  contact.normalY,
                  relativeImpactSpeed + impulse * 0.35,
                )
                if (soundEnabledRef.current) {
                  soundEngine.playPhysicsCollision(relativeImpactSpeed)
                }
              }
            }

            if (badgeA.attached) {
              const endpointA =
                nextWorld.lanyards[indexA].points[
                  nextWorld.lanyards[indexA].points.length - 1
                ]
              endpointA.x -= contact.normalX * contact.penetration * 0.34
              endpointA.y -= contact.normalY * contact.penetration * 0.34
              endpointA.previousX = endpointA.x - velocityBuffer[indexA * 2] * delta
              endpointA.previousY = endpointA.y - velocityBuffer[indexA * 2 + 1] * delta
            }
            if (badgeB.attached) {
              const endpointB =
                nextWorld.lanyards[indexB].points[
                  nextWorld.lanyards[indexB].points.length - 1
                ]
              endpointB.x += contact.normalX * contact.penetration * 0.34
              endpointB.y += contact.normalY * contact.penetration * 0.34
              endpointB.previousX = endpointB.x - velocityBuffer[indexB * 2] * delta
              endpointB.previousY = endpointB.y - velocityBuffer[indexB * 2 + 1] * delta
            } else {
              badgeB.velocityX = velocityBuffer[indexB * 2] * 0.92
              badgeB.velocityY = velocityBuffer[indexB * 2 + 1] * 0.92
            }

            if (badgeA.attached) {
              badgeA.velocityX = velocityBuffer[indexA * 2]
              badgeA.velocityY = velocityBuffer[indexA * 2 + 1]
            } else {
              badgeA.velocityX = velocityBuffer[indexA * 2] * 0.92
              badgeA.velocityY = velocityBuffer[indexA * 2 + 1] * 0.92
            }
          }
        }
      }
    }

    const tick = (timestamp: number) => {
      if (disposed || !world) return
      const frameDelta = physicsFrameDelta(timestamp - world.lastFrame)
      const delta = Math.min(frameDelta, VERLET_MAX_STEP)
      world.lastFrame = timestamp
      world.time += delta
      let frameStrain = 0
      let solverElapsed = 0

      for (let index = 0; index < world.lanyards.length; index += 1) {
        const lanyard = world.lanyards[index]
        if (lanyard.broken) continue

        integrateVerlet(
          lanyard.points,
          delta,
          gravityRef.current,
          world.time,
          windAmplitude,
        )

        const drag = activeDragRef.current
        const solverStartedAt = performance.now()
        const rawStrain = measureMaxConstraintStrain(lanyard.points, lanyard.constraints)
        relaxConstraints(lanyard.points, lanyard.constraints, SOLVER_ITERATIONS)
        constrainVerletPoints(lanyard.points, world.width, world.floorY)
        const relaxedStrain = measureMaxConstraintStrain(
          lanyard.points,
          lanyard.constraints,
        )
        solverElapsed += performance.now() - solverStartedAt
        const targetTension = clamp(relaxedStrain / RUPTURE_STRAIN, 0, 1)
        lanyard.tension = damp(lanyard.tension, targetTension, 15, delta)
        frameStrain = Math.max(frameStrain, rawStrain, relaxedStrain)
        const isDraggingLanyard = drag?.badgeIndex === index && !drag.freeBody

        if (isDraggingLanyard && relaxedStrain > RUPTURE_STRAIN) {
          lanyard.overloadTime += delta
          lanyard.tension = Math.max(
            lanyard.tension,
            clamp(0.7 + (lanyard.overloadTime / OVERLOAD_GRACE) * 0.3, 0, 1),
          )
          if (lanyard.overloadTime >= OVERLOAD_GRACE) {
            ruptureLanyard(world, index)
            continue
          }
        } else {
          lanyard.overloadTime = Math.max(0, lanyard.overloadTime - delta * 4)
        }
      }

      for (let index = 0; index < world.badges.length; index += 1) {
        const badge = world.badges[index]
        if (badge.attached) {
          updateAttachedBadge(badge, world.lanyards[index], delta)
        } else {
          integrateFreeBadge(badge, delta, world.time, windAmplitude, gravityRef.current)
        }
      }

      resolveBadgeCollisions(world, delta)

      for (let index = 0; index < world.badges.length; index += 1) {
        applyBadgeFloorCollision(world, index, delta)
      }
      spawnBrokenEmbers(world)
      particlePool?.update(frameDelta, world.time)
      lightningPool.update(frameDelta)
      updateDynamicLight(frameDelta)
      if (particleContext) {
        particleContext.clearRect(0, 0, world.width, world.height)
        particlePool?.render(particleContext)
        lightningPool.render(particleContext)
        const particleStats = particlePool?.getStats()
        const activeParticles = particleStats?.active ?? 0
        setParticleSourceCount('verlet-vfx-particles', activeParticles)
        if (diagnosticsEnabled) {
          stage.dataset.vfxActiveParticles = String(activeParticles)
          stage.dataset.vfxSplits = String(particleStats?.splits ?? 0)
          stage.dataset.vfxFloorHits = String(particleStats?.floorImpacts ?? 0)
          stage.dataset.vfxArcs = String(lightningPool.activeArcs)
        }
      }
      recordPhysicsSolveTime(solverElapsed)

      world.strain = Math.max(frameStrain, Math.max(0, world.strain - delta * 2.8))
      world.peakStrain = Math.max(world.peakStrain, frameStrain, world.strain)
      renderWorld(world)

      telemetryElapsed += delta
      if (telemetryElapsed >= 0.08) {
        updateTelemetry(world)
        telemetryElapsed = 0
      }

      if (
        inViewRef.current &&
        (!reducedMotion ||
          activeDragRef.current !== null ||
          timestamp < interactionUntilRef.current)
      ) {
        animationFrame = window.requestAnimationFrame(tick)
      } else {
        animationFrame = 0
      }
    }

    rebuildRef.current = rebuildWorld
    rebuildWorld()

    const resizeObserver = new ResizeObserver(() => {
      window.cancelAnimationFrame(resizeFrame)
      resizeFrame = window.requestAnimationFrame(() => {
        const bounds = stage.getBoundingClientRect()
        if (
          Math.abs(bounds.width - lastWidth) > 1 ||
          Math.abs(bounds.height - lastHeight) > 1
        ) {
          rebuildWorld()
        }
      })
    })
    resizeObserver.observe(stage)

    const handleNativeTouchGuard = (event: TouchEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest('[data-verlet-badge]')
      ) {
        event.preventDefault()
      }
    }
    stage.addEventListener('touchstart', handleNativeTouchGuard, {
      passive: false,
    })
    stage.addEventListener('touchmove', handleNativeTouchGuard, {
      passive: false,
    })

    const resumeAnimation = () => {
      if (disposed || !world || !inViewRef.current || animationFrame) {
        return
      }
      world.lastFrame = performance.now()
      animationFrame = window.requestAnimationFrame(tick)
    }
    resumeAnimationRef.current = resumeAnimation
    resumeAnimation()

    return () => {
      disposed = true
      window.cancelAnimationFrame(animationFrame)
      window.cancelAnimationFrame(resizeFrame)
      resizeObserver.disconnect()
      stage.removeEventListener('touchstart', handleNativeTouchGuard)
      stage.removeEventListener('touchmove', handleNativeTouchGuard)
      delete document.documentElement.dataset.sandboxDragging
      setSandboxDragLock(stage, false)
      if (!isScrollLocked()) lenisRef.current?.start()
      particlePool?.clear()
      particlePool = null
      lightningPool.clear()
      setParticleSourceCount('verlet-vfx-particles', 0)
      const particleCanvas = particleCanvasRef.current
      if (particleCanvas) {
        particleContext?.clearRect(
          0,
          0,
          particleCanvas.clientWidth,
          particleCanvas.clientHeight,
        )
        particleCanvas.width = 0
        particleCanvas.height = 0
      }
      stage.style.setProperty('--vfx-light-opacity', '0')
      particleContext = null
      worldRef.current = null
      rebuildRef.current = () => undefined
      resumeAnimationRef.current = () => undefined
    }
  }, [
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
  ])
}
