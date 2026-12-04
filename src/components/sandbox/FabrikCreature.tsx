import { DirectionalControls } from '../ui/DirectionalControls'
import { useReducedMotion } from 'framer-motion'
import { Box, Cpu, Crosshair, Gauge, MousePointer2, RefreshCw, Zap } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getVfxPreset } from '../../data/vfxPresets'
import { useInViewAnimation } from '../../hooks/useInViewAnimation'
import { useI18n } from '../../i18n/useI18n'
import {
  recordPhysicsSolveTime,
  setParticleSourceCount,
} from '../../store/performanceTelemetry'
import { useAppStore } from '../../store/useAppStore'
import { diagnosticsEnabled } from '../../utils/diagnostics'
import { soundEngine } from '../../utils/soundEngine'
import {
  createVfxIllumination,
  VfxParticlePool,
  type VfxIllumination,
} from '../../utils/vfxParticleEngine'
import { clamp, physicsFrameDelta } from '../../utils/mathPhysics'

import {
  FABRIK_MAX_STEP,
  SPINE_NODE_COUNT,
  createPoint,
  colorChannels,
  createScene,
  updateArm,
  updateScorches,
  updateQuadruped,
  type IKMode,
  type VfxPalette,
  type ArmScene,
  type QuadrupedScene,
  type SceneState,
} from './fabrikModel'
import { drawArm, drawQuadruped } from './fabrikDrawing'
export function FabrikCreature({
  sectionId = 'kinetics',
}: {
  sectionId?: string | null
} = {}) {
  const { t, locale } = useI18n()
  const [mode, setMode] = useState<IKMode>('arm')
  const [showDebug, setShowDebug] = useState(false)
  const soundEnabled = useAppStore((state) => state.soundEnabled)
  const vfxPreset = useAppStore((state) => state.vfxPreset)
  const vfxPalette = useMemo(() => getVfxPreset(vfxPreset), [vfxPreset])
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const debugRef = useRef(showDebug)
  const soundEnabledRef = useRef(soundEnabled)
  const vfxPaletteRef = useRef<VfxPalette>(vfxPalette)
  const fabrikCopyRef = useRef(t.sandbox.fabrik)
  const manualControls = useRef({
    move: (_dx: number, _dy: number) => {},
    fire: () => {},
  })
  const rebuildRef = useRef<() => void>(() => undefined)
  const resumeAnimationRef = useRef<() => void>(() => undefined)
  const reducedMotion = Boolean(useReducedMotion())
  const inView = useInViewAnimation(stageRef)
  const inViewRef = useRef(inView)
  debugRef.current = showDebug
  soundEnabledRef.current = soundEnabled
  vfxPaletteRef.current = vfxPalette
  fabrikCopyRef.current = t.sandbox.fabrik

  useEffect(() => {
    inViewRef.current = inView
    if (inView) resumeAnimationRef.current()
  }, [inView])

  useLayoutEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!stage || !canvas || !context) return

    let scene: SceneState
    let width = 1
    let height = 1
    let animationFrame = 0
    let lastFrame = performance.now()
    let disposed = false
    let interactionUntil = 0
    let laserSpawnAccumulator = 0
    const pointer = createPoint(width * 0.68, height * 0.42)
    const reducedMotionScale = reducedMotion ? 0.35 : 1
    const particlePool = new VfxParticlePool({
      capacity: 2_200,
      space: '2d',
      bounds: {
        left: 0,
        right: width,
        top: 0,
        floorY: height,
      },
    })
    const particleLight: VfxIllumination = createVfxIllumination()
    const initialPalette = vfxPaletteRef.current
    const initialLightChannels = colorChannels(initialPalette.secondary)
    let lightEnvelope = 0
    let lightRed = initialLightChannels.red
    let lightGreen = initialLightChannels.green
    let lightBlue = initialLightChannels.blue

    const updateDynamicLight = (activeScene: SceneState, delta = 1 / 60) => {
      particlePool.getIllumination(particleLight)
      let totalEnergy = particleLight.energy
      let weightedX = particleLight.x * totalEnergy
      let weightedY = particleLight.y * totalEnergy
      let weightedRed = particleLight.r * totalEnergy
      let weightedGreen = particleLight.g * totalEnergy
      let weightedBlue = particleLight.b * totalEnergy

      if (activeScene.kind === 'arm' && activeScene.laser.life > 0) {
        const palette = vfxPaletteRef.current
        const laserColor = colorChannels(palette.secondary)
        const beamEnergy = activeScene.laser.life * 38
        const beamX = activeScene.laser.startX * 0.32 + activeScene.laser.endX * 0.68
        const beamY = activeScene.laser.startY * 0.32 + activeScene.laser.endY * 0.68
        totalEnergy += beamEnergy
        weightedX += beamX * beamEnergy
        weightedY += beamY * beamEnergy
        weightedRed += laserColor.red * beamEnergy
        weightedGreen += laserColor.green * beamEnergy
        weightedBlue += laserColor.blue * beamEnergy
      }

      let targetIntensity = 0
      if (totalEnergy > 0.001) {
        const lightX = weightedX / totalEnergy
        const lightY = weightedY / totalEnergy
        targetIntensity = clamp(totalEnergy / 86, 0, 1)
        lightRed = Math.round(weightedRed / totalEnergy)
        lightGreen = Math.round(weightedGreen / totalEnergy)
        lightBlue = Math.round(weightedBlue / totalEnergy)

        stage.style.setProperty(
          '--vfx-light-x',
          `${clamp(lightX, 0, width).toFixed(1)}px`,
        )
        stage.style.setProperty(
          '--vfx-light-y',
          `${clamp(lightY, 0, height).toFixed(1)}px`,
        )
        stage.style.setProperty('--vfx-light-r', String(lightRed))
        stage.style.setProperty('--vfx-light-g', String(lightGreen))
        stage.style.setProperty('--vfx-light-b', String(lightBlue))
        stage.style.setProperty(
          '--vfx-light-spread',
          `${(20 + targetIntensity * 24).toFixed(1)}%`,
        )
        stage.dataset.vfxLightColor = `${lightRed},${lightGreen},${lightBlue}`
        stage.dataset.vfxLightX = lightX.toFixed(1)
        stage.dataset.vfxLightY = lightY.toFixed(1)
      }

      const targetOpacity = targetIntensity * 0.5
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
        lightEnvelope / 0.5,
      ).toFixed(3)
    }

    const emitLaserIons = (armScene: ArmScene, intensity: number) => {
      const palette = vfxPaletteRef.current
      const deltaX = armScene.laser.endX - armScene.laser.startX
      const deltaY = armScene.laser.endY - armScene.laser.startY
      const length = Math.max(1, Math.hypot(deltaX, deltaY))
      const perpendicularX = -deltaY / length
      const perpendicularY = deltaX / length
      const sample = 0.08 + Math.random() * 0.9
      const originX = armScene.laser.startX + deltaX * sample
      const originY = armScene.laser.startY + deltaY * sample
      const side = Math.random() < 0.5 ? -1 : 1

      particlePool.emit({
        origin: {
          x: originX + perpendicularX * (Math.random() * 2 - 1) * 2.5,
          y: originY + perpendicularY * (Math.random() * 2 - 1) * 2.5,
        },
        count: intensity > 1 ? 3 : 1,
        direction: {
          x: perpendicularX * side,
          y: perpendicularY * side,
        },
        spread: 0.72,
        speed: [32, 145] as const,
        life: [0.2, 0.58] as const,
        size: [0.35, 1.05] as const,
        color: [palette.tertiary, palette.primary] as const,
        alpha: [0.95, 0] as const,
        gravity: { x: 0, y: 70, z: 0 },
        drag: 1.8,
        turbulence: 210,
        turbulenceFrequency: 42,
        renderMode: intensity > 1 ? 'plasma' : 'dot',
        glow: 1.7,
        fadeIn: 0.08,
      })

      particlePool.emit({
        origin: {
          x: armScene.laser.endX + (Math.random() * 2 - 1) * 2,
          y: armScene.laser.endY + (Math.random() * 2 - 1) * 2,
        },
        count: intensity > 1 ? 16 : 2,
        direction: { x: 0, y: -0.35 },
        spread: Math.PI * 1.82,
        speed: [55, 270] as const,
        life: [0.18, 0.62] as const,
        size: [0.55, 1.55] as const,
        color: ['#fff7d0', palette.secondary] as const,
        alpha: [1, 0] as const,
        gravity: { x: 0, y: 620, z: 0 },
        drag: 0.35,
        turbulence: 150,
        turbulenceFrequency: 31,
        bounce: 0.5,
        splitChance: 0.4,
        maxSplitDepth: 1,
        renderMode: 'streak',
        stretch: 0.026,
        glow: 1.5,
        fadeIn: 0.02,
        floorCollision: true,
      })
    }

    const emitGroundRippleParticles = (quadrupedScene: QuadrupedScene) => {
      const palette = vfxPaletteRef.current
      for (let index = 0; index < quadrupedScene.ripples.length; index += 1) {
        const ripple = quadrupedScene.ripples[index]
        if (!ripple.active || ripple.emitted) continue
        ripple.emitted = true
        particlePool.emit({
          origin: {
            x: ripple.x,
            y: ripple.y - 2,
          },
          count: reducedMotion ? 6 : 16,
          originJitter: { x: 10, y: 4 },
          direction: { x: 0, y: -1 },
          spread: 0.62,
          speed: [32, 96],
          life: [0.42, 0.95],
          size: [0.45, 1.15],
          color: [palette.tertiary, palette.secondary],
          alpha: [0.88, 0],
          gravity: { x: 0, y: -14, z: 0 },
          drag: 0.72,
          turbulence: 46,
          turbulenceFrequency: 17,
          renderMode: 'dot',
          glow: 1.7,
          fadeIn: 0.08,
        })
        stage.dataset.hexRippleCount = String(
          Number(stage.dataset.hexRippleCount ?? '0') + 1,
        )
      }
    }

    const sizeCanvas = () => {
      const bounds = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      width = Math.max(1, bounds.width)
      height = Math.max(1, bounds.height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (pointer.x < 4 || pointer.y < 4 || pointer.x > width || pointer.y > height) {
        pointer.x = width * 0.68
        pointer.y = height * 0.42
      }
      scene = createScene(mode, { width, height }, pointer)
      particlePool.clear()
      particlePool.setBounds({
        left: 0,
        right: width,
        top: 0,
        floorY: height,
      })
      particlePool.setProjection(width * 0.5, height * 0.5, 1_400)
      laserSpawnAccumulator = 0
      stage.dataset.ikMode = mode
      stage.dataset.fabrikError = '0.00'
      stage.dataset.fabrikIterations = '0'
      stage.dataset.gaitStepped = 'false'
      stage.dataset.gaitGroup = '0'
      stage.dataset.gaitPhase = 'idle'
      stage.dataset.liftingLegs = ''
      stage.dataset.rippleCount = '0'
      stage.dataset.activeRipples = '0'
      stage.dataset.laserState = mode === 'arm' ? 'idle' : 'unavailable'
      stage.dataset.laserLength =
        scene.kind === 'arm' ? scene.laser.length.toFixed(1) : '0'
      stage.dataset.laserStartX = '0'
      stage.dataset.laserStartY = '0'
      stage.dataset.laserEndX = '0'
      stage.dataset.laserEndY = '0'
      stage.dataset.vfxActiveParticles = '0'
      stage.dataset.laserVfx = '0'
      stage.dataset.scorchCount = '0'
      stage.dataset.scorchActive = '0'
      stage.dataset.hexRippleCount = '0'
      stage.dataset.vfxLightIntensity = '0'
      stage.dataset.vfxLightColor = '0,0,0'
      lightEnvelope = 0
      stage.style.setProperty('--vfx-light-opacity', '0')
    }

    const fireLaser = () => {
      if (scene.kind !== 'arm') return
      const endpoint = scene.joints[scene.joints.length - 1]
      const previous = scene.joints[scene.joints.length - 2] ?? endpoint
      const beamAngle = Math.atan2(endpoint.y - previous.y, endpoint.x - previous.x)
      scene.laser.startX = endpoint.x
      scene.laser.startY = endpoint.y
      scene.laser.endX = endpoint.x + Math.cos(beamAngle) * scene.laser.length
      scene.laser.endY = endpoint.y + Math.sin(beamAngle) * scene.laser.length
      scene.laser.life = 1
      scene.recoil = 1
      stage.dataset.laserState = 'active'
      stage.dataset.laserLength = scene.laser.length.toFixed(1)
      stage.dataset.laserStartX = scene.laser.startX.toFixed(1)
      stage.dataset.laserStartY = scene.laser.startY.toFixed(1)
      stage.dataset.laserEndX = scene.laser.endX.toFixed(1)
      stage.dataset.laserEndY = scene.laser.endY.toFixed(1)
      const scorch = scene.scorches[scene.scorchCursor]
      scorch.active = true
      scorch.x = scene.laser.endX
      scorch.y = scene.laser.endY
      scorch.age = 0
      scorch.duration = 3
      scorch.startedAt = performance.now() / 1_000
      scorch.angle = beamAngle
      scorch.seed = Math.random() * 1_000
      scene.scorchCursor = (scene.scorchCursor + 1) % scene.scorches.length
      scene.scorchCount += 1
      stage.dataset.scorchCount = String(scene.scorchCount)
      laserSpawnAccumulator = 0.04
      emitLaserIons(scene, 1.3)
      if (soundEnabledRef.current) {
        soundEngine.playLaserPulse()
      }
    }

    const updatePointer = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      interactionUntil = performance.now() + 2000
      resumeAnimationRef.current()
      pointer.x = clamp(event.clientX - bounds.left, 12, width - 12)
      pointer.y = clamp(event.clientY - bounds.top, 70, height - 16)
    }

    const handlePointerMove = (event: PointerEvent) => {
      updatePointer(event)
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      updatePointer(event)
      fireLaser()
    }

    const draw = (timestamp: number) => {
      if (disposed) return
      const frameDelta = physicsFrameDelta(timestamp - lastFrame)
      const delta = Math.min(frameDelta, FABRIK_MAX_STEP)
      lastFrame = timestamp
      const time = timestamp / 1_000
      context.clearRect(0, 0, width, height)
      const solverStartedAt = performance.now()

      if (scene.kind === 'arm') {
        updateArm(scene, pointer, delta * reducedMotionScale, time)
        updateScorches(scene, time)
        if (scene.laser.life > 0) {
          laserSpawnAccumulator += frameDelta
          while (laserSpawnAccumulator >= 0.028) {
            emitLaserIons(scene, 0.72)
            laserSpawnAccumulator -= 0.028
          }
        } else {
          laserSpawnAccumulator = 0
        }
        recordPhysicsSolveTime(performance.now() - solverStartedAt)
        drawArm(
          context,
          scene,
          time,
          debugRef.current,
          vfxPaletteRef.current,
          fabrikCopyRef.current.draw,
        )
        if (diagnosticsEnabled) {
          stage.dataset.fabrikError = scene.result.error.toFixed(2)
          stage.dataset.fabrikIterations = String(scene.result.iterations)
          stage.dataset.fabrikSpeed = Math.hypot(
            scene.velocity.x,
            scene.velocity.y,
          ).toFixed(1)
          stage.dataset.spineNodes = '0'
          stage.dataset.legs = '0'
          stage.dataset.laserState = scene.laser.life > 0 ? 'active' : 'idle'
        }
      } else {
        updateQuadruped(scene, pointer, delta * reducedMotionScale, time)
        emitGroundRippleParticles(scene)
        recordPhysicsSolveTime(performance.now() - solverStartedAt)
        drawQuadruped(
          context,
          scene,
          time,
          debugRef.current,
          vfxPaletteRef.current,
          fabrikCopyRef.current.draw,
        )
        if (diagnosticsEnabled) {
          stage.dataset.fabrikError = scene.maxLegError.toFixed(2)
          stage.dataset.fabrikIterations = String(scene.maxLegIterations)
          stage.dataset.fabrikSpeed = Math.hypot(
            scene.velocity.x,
            scene.velocity.y,
          ).toFixed(1)
          stage.dataset.spineNodes = String(SPINE_NODE_COUNT)
          stage.dataset.legs = String(scene.legs.length)
          stage.dataset.laserState = 'unavailable'
          let liftingLegs = ''
          let hasSteppingLeg = false
          for (let index = 0; index < scene.legs.length; index += 1) {
            const leg = scene.legs[index]
            if (!leg.stepping) continue
            hasSteppingLeg = true
            liftingLegs += `${liftingLegs ? '|' : ''}${leg.id}`
          }
          let activeRipples = 0
          for (let index = 0; index < scene.ripples.length; index += 1) {
            if (scene.ripples[index].active) activeRipples += 1
          }
          stage.dataset.gaitGroup = String(scene.gaitGroup)
          stage.dataset.gaitPhase = scene.gaitPhase
          stage.dataset.liftingLegs = liftingLegs
          stage.dataset.rippleCount = String(scene.rippleCount)
          stage.dataset.activeRipples = String(activeRipples)
          if (hasSteppingLeg) {
            stage.dataset.gaitStepped = 'true'
          }
        }
      }

      particlePool.update(frameDelta, time)
      updateDynamicLight(scene, frameDelta)
      particlePool.render(context)
      const particleStats = particlePool.getStats()
      setParticleSourceCount('fabrik-vfx-particles', particleStats.active)
      if (diagnosticsEnabled) {
        let activeScorches = 0
        if (scene.kind === 'arm') {
          for (let index = 0; index < scene.scorches.length; index += 1) {
            if (scene.scorches[index].active) activeScorches += 1
          }
        }
        stage.dataset.vfxActiveParticles = String(particleStats.active)
        stage.dataset.laserVfx = String(scene.kind === 'arm' ? particleStats.emitted : 0)
        stage.dataset.scorchActive = String(activeScorches)
        stage.dataset.debugActive = debugRef.current ? 'true' : 'false'
      }
      if (inViewRef.current && (!reducedMotion || timestamp < interactionUntil)) {
        animationFrame = window.requestAnimationFrame(draw)
      } else {
        animationFrame = 0
      }
    }

    const rebuild = () => {
      sizeCanvas()
      context.clearRect(0, 0, width, height)
      if (scene.kind === 'arm') {
        drawArm(
          context,
          scene,
          performance.now() / 1_000,
          debugRef.current,
          vfxPaletteRef.current,
          fabrikCopyRef.current.draw,
        )
      } else {
        drawQuadruped(
          context,
          scene,
          performance.now() / 1_000,
          debugRef.current,
          vfxPaletteRef.current,
          fabrikCopyRef.current.draw,
        )
      }
      particlePool.clear()
      setParticleSourceCount('fabrik-vfx-particles', 0)
      stage.style.setProperty('--vfx-light-opacity', '0')
      stage.dataset.vfxLightIntensity = '0'
    }

    rebuildRef.current = rebuild
    sizeCanvas()
    canvas.addEventListener('pointermove', handlePointerMove)
    canvas.addEventListener('pointerdown', handlePointerDown)

    const resizeObserver = new ResizeObserver(() => {
      rebuild()
    })
    resizeObserver.observe(canvas)

    const resumeAnimation = () => {
      if (disposed || !inViewRef.current || animationFrame) return
      lastFrame = performance.now()
      animationFrame = window.requestAnimationFrame(draw)
    }
    resumeAnimationRef.current = resumeAnimation
    manualControls.current = {
      move: (dx, dy) => {
        interactionUntil = performance.now() + 2000
        pointer.x = clamp(pointer.x + dx, 12, width - 12)
        pointer.y = clamp(pointer.y + dy, 70, height - 16)
        resumeAnimation()
      },
      fire: () => {
        interactionUntil = performance.now() + 2000
        fireLaser()
        resumeAnimation()
      },
    }
    resumeAnimation()

    return () => {
      disposed = true
      manualControls.current = { move: () => {}, fire: () => {} }
      window.cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      canvas.removeEventListener('pointermove', handlePointerMove)
      canvas.removeEventListener('pointerdown', handlePointerDown)
      particlePool.clear()
      setParticleSourceCount('fabrik-vfx-particles', 0)
      context.clearRect(0, 0, width, height)
      canvas.width = 0
      canvas.height = 0
      stage.style.setProperty('--vfx-light-opacity', '0')
      rebuildRef.current = () => undefined
      resumeAnimationRef.current = () => undefined
    }
  }, [mode, reducedMotion])

  const playActivate = () => {
    if (!soundEnabled) return
    void soundEngine.unlock()
    soundEngine.playCardActivate()
  }

  return (
    <section
      id={sectionId ?? undefined}
      data-fabrik-creature
      aria-labelledby="fabrik-title"
      className="relative z-10 overflow-hidden border-t border-white/[0.07] bg-[#04070a]/93 backdrop-blur-[2px]"
    >
      <div className="mx-auto max-w-[1600px] px-5 py-20 sm:px-8 sm:py-24 md:px-12 lg:py-28">
        <div className="grid h-[386px] gap-8 border-b border-white/[0.08] pb-10 max-[359px]:h-[469px] sm:h-[423px] md:h-[453px] md:grid-cols-[1.1fr_0.9fr] md:items-end md:pb-12 lg:h-[391px] xl:h-[453px] min-[1360px]:h-[379px]">
          <div>
            <p className="mb-5 font-mono text-[11px] tracking-[0.16em] text-signal">
              {t.sandbox.fabrik.eyebrow}
            </p>
            <h2
              id="fabrik-title"
              className="max-w-4xl text-4xl font-medium leading-[1.02] text-frost sm:text-5xl md:text-6xl xl:text-7xl"
            >
              {t.sandbox.fabrik.titleLineOne}
              <br />
              {t.sandbox.fabrik.titleLineTwo}
            </h2>
          </div>
          <div className="max-w-xl md:justify-self-end">
            <p className="text-sm leading-6 text-mist sm:text-base sm:leading-7">
              {t.sandbox.fabrik.description}
            </p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[11px] text-[var(--text-secondary)]">
              {t.sandbox.fabrik.techTags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
        </div>

        <div
          ref={stageRef}
          data-fabrik-stage
          data-ik-mode={mode}
          data-fabrik-error="0"
          data-fabrik-iterations="0"
          data-fabrik-speed="0"
          data-spine-nodes="0"
          data-legs="0"
          data-gait-stepped="false"
          data-gait-group="0"
          data-gait-phase="idle"
          data-lifting-legs=""
          data-ripple-count="0"
          data-active-ripples="0"
          data-vfx-active-particles="0"
          data-laser-vfx="0"
          data-scorch-count="0"
          data-scorch-active="0"
          data-hex-ripple-count="0"
          data-vfx-light-intensity="0"
          data-vfx-light-color="0,0,0"
          data-vfx-preset={vfxPreset}
          data-laser-state={mode === 'arm' ? 'idle' : 'unavailable'}
          className="fabrik-stage relative mt-8 h-[620px] overflow-hidden rounded-md border border-white/[0.1] bg-[#05080c]/90 shadow-[0_34px_120px_rgba(0,0,0,0.38)] sm:mt-10 sm:h-[680px]"
        >
          <div
            aria-hidden="true"
            className="fabrik-grid pointer-events-none absolute inset-0 opacity-65"
          />
          <div
            aria-hidden="true"
            data-fabrik-grid-light
            className="vfx-grid-light fabrik-vfx-grid-light"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[64px] h-px bg-white/[0.07]"
          />

          <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-wrap items-start justify-between gap-3 sm:inset-x-5 sm:top-4">
            <div className="flex min-w-[180px] items-center gap-2 rounded border border-white/[0.08] bg-black/25 px-2.5 py-2 font-mono text-[11px] text-[var(--text-secondary)] backdrop-blur-md sm:min-w-[220px]">
              {mode === 'arm' ? (
                <Cpu size={12} strokeWidth={1.5} className="text-signal" />
              ) : (
                <Box size={12} strokeWidth={1.5} className="text-amber" />
              )}
              <span data-localized-motion className="text-[var(--text-primary)]">
                {t.sandbox.fabrik.state[mode]}
              </span>
              <span className="hidden size-1 bg-signal sm:block" />
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
              <div
                role="group"
                aria-label={t.sandbox.fabrik.modeGroupAria}
                className="flex rounded border border-white/10 bg-black/30 p-1 backdrop-blur-md"
              >
                <button
                  type="button"
                  data-ik-mode-option="arm"
                  aria-pressed={mode === 'arm'}
                  onClick={() => {
                    playActivate()
                    setMode('arm')
                  }}
                  className={`inline-flex h-9 min-w-[72px] items-center justify-center gap-1.5 rounded-[3px] px-2.5 font-mono text-[11px] transition-colors ${
                    mode === 'arm'
                      ? 'bg-signal/12 text-signal'
                      : 'text-[var(--text-secondary)] hover:text-frost'
                  }`}
                >
                  <Cpu size={11} strokeWidth={1.6} />
                  {t.sandbox.fabrik.modes.arm}
                </button>
                <button
                  type="button"
                  data-ik-mode-option="quadruped"
                  aria-pressed={mode === 'quadruped'}
                  onClick={() => {
                    playActivate()
                    setMode('quadruped')
                  }}
                  className={`inline-flex h-9 min-w-[72px] items-center justify-center gap-1.5 rounded-[3px] px-2.5 font-mono text-[11px] transition-colors ${
                    mode === 'quadruped'
                      ? 'bg-amber/12 text-amber'
                      : 'text-[var(--text-secondary)] hover:text-frost'
                  }`}
                >
                  <Box size={11} strokeWidth={1.6} />
                  {t.sandbox.fabrik.modes.quadruped}
                </button>
              </div>

              <label className="flex h-10 min-w-[108px] cursor-pointer items-center justify-center gap-2 rounded border border-white/10 bg-black/30 px-2.5 font-mono text-[11px] text-[var(--text-secondary)] backdrop-blur-md transition-colors hover:text-frost sm:min-w-[142px]">
                <input
                  type="checkbox"
                  checked={showDebug}
                  onChange={(event) => {
                    playActivate()
                    setShowDebug(event.target.checked)
                  }}
                  aria-label={t.sandbox.fabrik.debug.aria}
                  className="size-3"
                  style={{ accentColor: vfxPalette.secondary }}
                />
                <Crosshair size={11} strokeWidth={1.6} />
                <span className="hidden sm:inline">{t.sandbox.fabrik.debug.long}</span>
                <span className="sm:hidden">{t.sandbox.fabrik.debug.short}</span>
              </label>

              <button
                type="button"
                aria-label={t.sandbox.fabrik.reset.aria}
                title={t.sandbox.fabrik.reset.title}
                onClick={() => {
                  playActivate()
                  rebuildRef.current()
                }}
                className="grid size-9 place-items-center rounded border border-white/10 bg-black/30 text-[var(--text-secondary)] backdrop-blur-md transition-colors hover:border-white/25 hover:text-frost"
              >
                <RefreshCw size={13} strokeWidth={1.6} />
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            data-fabrik-canvas
            data-locale-canvas
            aria-label={
              mode === 'arm'
                ? t.sandbox.fabrik.canvasAria.arm
                : t.sandbox.fabrik.canvasAria.quadruped
            }
            className="absolute inset-0 size-full cursor-crosshair"
          />
          <div
            aria-hidden="true"
            data-fabrik-lightfield
            className="vfx-environment-light fabrik-vfx-light"
          />

          <div className="pointer-events-none absolute bottom-3 left-4 z-30 flex items-center gap-4 font-mono text-[11px] text-[var(--text-secondary)] sm:bottom-4 sm:left-5">
            <span className="flex items-center gap-1.5">
              <Gauge size={10} strokeWidth={1.5} />
              {t.sandbox.fabrik.telemetry.solver}
              <span className="text-[var(--text-primary)]">
                {t.sandbox.fabrik.telemetry.solverPasses}
              </span>
            </span>
            <span className="hidden items-center gap-1.5 sm:flex">
              {mode === 'arm' ? (
                <Zap size={10} strokeWidth={1.5} />
              ) : (
                <MousePointer2 size={10} strokeWidth={1.5} />
              )}
              {t.sandbox.fabrik.action[mode]}
            </span>
          </div>
          <span className="pointer-events-none absolute bottom-3 right-4 z-30 font-mono text-[11px] text-[var(--text-secondary)] sm:bottom-4 sm:right-5">
            {t.sandbox.fabrik.action.core}
          </span>
        </div>
        <div
          className="mt-4 flex flex-wrap items-end gap-4 border border-white/10 bg-black/25 p-4"
          data-fabrik-alternative-controls
        >
          <DirectionalControls
            label={
              locale === 'zh' ? '无需拖拽：移动目标' : 'Move target without dragging'
            }
            onMove={(dx, dy) => manualControls.current.move(dx, dy)}
          />
          {mode === 'arm' ? (
            <button
              type="button"
              onClick={() => manualControls.current.fire()}
              className="min-h-11 border border-signal/40 bg-signal/10 px-4 text-sm text-frost"
            >
              {locale === 'zh' ? '发射激光' : 'Fire laser'}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
