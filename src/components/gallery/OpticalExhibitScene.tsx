import { diagnosticsEnabled } from '../../utils/diagnostics'
import type { GalleryPointerState, OrbitCameraState } from './gallerySceneTypes'
import { EXHIBIT_COMPONENTS } from './exhibitRegistry'
import { useFrame, useThree } from '@react-three/fiber'
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react'
import * as THREE from 'three'
import { AdaptivePerformanceMonitor } from '../canvas/AdaptivePerformanceMonitor'
import { getVfxPreset } from '../../data/vfxPresets'
import { useAppStore } from '../../store/useAppStore'
import { useGalleryStore, type ExhibitMeta } from '../../store/useGalleryStore'
import type { GalleryExhibitId } from '../../store/gallery/catalog'
import {
  getEffectiveGalleryTimeScale,
  getAmbientMotionTime,
} from '../../utils/motionPreferences'

const curtainVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position =
      projectionMatrix *
      modelViewMatrix *
      vec4(position, 1.0);
  }
`

const curtainFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    float verticalFade =
      smoothstep(0.0, 0.18, vUv.y) *
      (1.0 - smoothstep(0.72, 1.0, vUv.y));
    float filaments =
      0.5 +
      0.5 *
      sin(
        vUv.y * 42.0 -
        uTime * 2.2 +
        sin(vUv.x * 34.0 + uTime) * 2.0
      );
    float edgeFade =
      smoothstep(0.0, 0.15, vUv.x) *
      (1.0 - smoothstep(0.85, 1.0, vUv.x));
    float alpha =
      verticalFade *
      edgeFade *
      (0.16 + filaments * 0.84) *
      uOpacity;

    if (alpha < 0.003) discard;
    gl_FragColor = vec4(uColor * (1.0 + filaments * 0.36), alpha);
  }
`

type ThemeColorTuple = [THREE.Color, THREE.Color, THREE.Color]

interface ThemePaletteState {
  current: ThemeColorTuple
  target: ThemeColorTuple
  progress: number
}

function createThemeColorTuple(
  colors: readonly [string, string, string],
): ThemeColorTuple {
  return [
    new THREE.Color(colors[0]),
    new THREE.Color(colors[1]),
    new THREE.Color(colors[2]),
  ]
}

function useSmoothThemePalette(
  colors: readonly [string, string, string],
  presetId: string,
) {
  const initialColorsRef = useRef(colors)
  const state = useMemo<ThemePaletteState>(
    () => ({
      current: createThemeColorTuple(initialColorsRef.current),
      target: createThemeColorTuple(initialColorsRef.current),
      progress: 1,
    }),
    [],
  )
  const gl = useThree((threeState) => threeState.gl)
  const hostRef = useRef<HTMLElement | null>(null)
  const diagnosticTimerRef = useRef(0)

  useEffect(() => {
    state.target[0].set(colors[0])
    state.target[1].set(colors[1])
    state.target[2].set(colors[2])
    state.progress = 0
    const host = gl.domElement.closest<HTMLElement>('[data-gallery-shared-canvas]')
    if (!host) return
    hostRef.current = host
    host.dataset.galleryThemeSync = 'smooth-hologram-spotlight-laser'
    host.dataset.galleryThemePreset = presetId
    host.dataset.galleryThemeTargetPrimary = colors[0]
    host.dataset.galleryThemeTargetSecondary = colors[1]
    host.dataset.galleryThemeTargetTertiary = colors[2]
  }, [colors, gl, presetId, state])

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05)
    const blend = 1 - Math.exp(-safeDelta * 4.6)
    state.current[0].lerp(state.target[0], blend)
    state.current[1].lerp(state.target[1], blend)
    state.current[2].lerp(state.target[2], blend)
    state.progress = Math.min(1, state.progress + safeDelta * 0.92)
    diagnosticTimerRef.current += safeDelta
    const host = hostRef.current
    if (diagnosticsEnabled && host && diagnosticTimerRef.current >= 0.08) {
      diagnosticTimerRef.current = 0
      host.dataset.galleryThemeProgress = state.progress.toFixed(3)
      host.dataset.galleryThemeCurrentPrimary = `#${state.current[0].getHexString()}`
      host.dataset.galleryThemeCurrentSecondary = `#${state.current[1].getHexString()}`
      host.dataset.galleryThemeCurrentTertiary = `#${state.current[2].getHexString()}`
      host.dataset.galleryThemeLaserColor = `#${state.current[1].getHexString()}`
      host.dataset.galleryThemeSpotlightColor = `#${state.current[2].getHexString()}`
    }
  })

  return state
}

function ThemeStageLights({ palette }: { palette: ThemePaletteState }) {
  const ambientRef = useRef<THREE.AmbientLight>(null)
  const directionalRef = useRef<THREE.DirectionalLight>(null)
  const pointRef = useRef<THREE.PointLight>(null)

  useFrame(() => {
    ambientRef.current?.color.copy(palette.current[2])
    directionalRef.current?.color.copy(palette.current[0])
    pointRef.current?.color.copy(palette.current[1])
  })

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.36} color={palette.current[2]} />
      <directionalLight
        ref={directionalRef}
        position={[2.4, 3.6, 3.8]}
        intensity={1.2}
        color={palette.current[0]}
      />
      <pointLight
        ref={pointRef}
        position={[-2.2, 1.1, 2.4]}
        intensity={4.5}
        distance={6}
        color={palette.current[1]}
      />
    </>
  )
}

function HologramPedestal({
  palette,
  pointerRef,
}: {
  palette: ThemePaletteState
  pointerRef: RefObject<GalleryPointerState>
}) {
  const ringGroupRef = useRef<THREE.Group>(null)
  const curtainMaterialRef = useRef<THREE.ShaderMaterial>(null)
  const discMaterialRef = useRef<THREE.MeshBasicMaterial>(null)
  const ringMaterialRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([])
  const tickMaterialRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([])
  const topConeMaterialRef = useRef<THREE.MeshBasicMaterial>(null)
  const topLightMaterialRef = useRef<THREE.MeshBasicMaterial>(null)
  const washLightRef = useRef<THREE.PointLight>(null)
  const spotLightRef = useRef<THREE.SpotLight>(null)
  const curtainUniforms = useMemo(
    () => ({
      uColor: {
        value: palette.current[1].clone(),
      },
      uTime: { value: 0 },
      uOpacity: { value: 0.14 },
    }),
    [palette],
  )
  const ringRadii = [0.58, 0.78, 1.02, 1.28]

  useFrame((state) => {
    const time =
      getAmbientMotionTime(state.clock.elapsedTime) *
      getEffectiveGalleryTimeScale(useGalleryStore.getState().timeScale)
    const pointer = pointerRef.current
    if (ringGroupRef.current) {
      ringGroupRef.current.rotation.y = time * 0.08 + pointer.u * 0.18
      ringGroupRef.current.rotation.z = Math.sin(time * 0.11) * 0.035 + pointer.v * 0.025
    }
    if (curtainMaterialRef.current) {
      curtainMaterialRef.current.uniforms.uTime.value = time
      curtainMaterialRef.current.uniforms.uOpacity.value =
        0.1 + (pointer.active ? 0.075 : 0.035)
      curtainMaterialRef.current.uniforms.uColor.value.copy(palette.current[1])
    }
    if (discMaterialRef.current) {
      discMaterialRef.current.color.copy(palette.current[0])
    }
    for (let index = 0; index < ringMaterialRefs.current.length; index += 1) {
      ringMaterialRefs.current[index]?.color.copy(
        palette.current[index % palette.current.length],
      )
    }
    for (let index = 0; index < tickMaterialRefs.current.length; index += 1) {
      tickMaterialRefs.current[index]?.color.copy(palette.current[2])
    }
    topConeMaterialRef.current?.color.copy(palette.current[2])
    topLightMaterialRef.current?.color.copy(palette.current[2])
    washLightRef.current?.color.copy(palette.current[2])
    spotLightRef.current?.color.copy(palette.current[2])
  })

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.78, 0]}>
        <circleGeometry args={[1.42, 72]} />
        <meshBasicMaterial
          ref={discMaterialRef}
          color={palette.current[0]}
          transparent
          opacity={0.075}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group ref={ringGroupRef} position={[0, -0.71, 0]}>
        {ringRadii.map((radius, index) => (
          <mesh key={radius} rotation={[-Math.PI / 2, 0, index * 0.19]}>
            <torusGeometry args={[radius, 0.008, 6, 112]} />
            <meshBasicMaterial
              ref={(material) => {
                ringMaterialRefs.current[index] = material
              }}
              color={palette.current[index % palette.current.length]}
              transparent
              opacity={0.36 - index * 0.055}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              toneMapped={false}
            />
          </mesh>
        ))}
        {Array.from({ length: 16 }, (_, index) => {
          const angle = (index / 16) * Math.PI * 2
          return (
            <mesh
              key={`tick-${index}`}
              position={[Math.cos(angle) * 1.16, 0.014, Math.sin(angle) * 1.16]}
              rotation={[0, -angle, 0]}
            >
              <boxGeometry args={[0.075, 0.008, 0.012]} />
              <meshBasicMaterial
                ref={(material) => {
                  tickMaterialRefs.current[index] = material
                }}
                color={palette.current[2]}
                transparent
                opacity={index % 4 === 0 ? 0.68 : 0.24}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          )
        })}
      </group>

      <mesh position={[0, 0.22, 0]} rotation={[0, Math.PI * 0.34, 0]}>
        <coneGeometry args={[1.18, 2.1, 56, 1, true]} />
        <shaderMaterial
          ref={curtainMaterialRef}
          uniforms={curtainUniforms}
          vertexShader={curtainVertexShader}
          fragmentShader={curtainFragmentShader}
          transparent
          depthWrite={false}
          depthTest
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      <mesh position={[0, 2.18, 0.2]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.7, 2.5, 36, 1, true]} />
        <meshBasicMaterial
          ref={topConeMaterialRef}
          color={palette.current[2]}
          transparent
          opacity={0.018}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
        />
      </mesh>

      <mesh position={[0, 2.18, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.24, 48]} />
        <meshBasicMaterial
          ref={topLightMaterialRef}
          color={palette.current[2]}
          transparent
          opacity={0.62}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <pointLight
        ref={washLightRef}
        position={[0, 1.65, 1.1]}
        color={palette.current[2]}
        intensity={8}
        distance={5}
        decay={2}
      />
      <spotLight
        ref={spotLightRef}
        position={[0, 2.1, 0.3]}
        color={palette.current[2]}
        intensity={11}
        angle={0.42}
        penumbra={0.9}
        distance={7}
        decay={2}
      />
    </group>
  )
}

function DarkroomOrbitRig({ orbitRef }: { orbitRef: RefObject<OrbitCameraState> }) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)

  useEffect(() => {
    const host = gl.domElement.closest<HTMLElement>('[data-gallery-shared-canvas]')
    return () => {
      if (host) {
        delete host.dataset.galleryCameraYaw
        delete host.dataset.galleryCameraPitch
        delete host.dataset.galleryCameraDistance
      }
    }
  }, [gl])

  useFrame(() => {
    const orbit = orbitRef.current
    if (!orbit) return
    const horizontalDistance = Math.cos(orbit.pitch) * orbit.distance
    camera.position.set(
      orbit.panX + Math.sin(orbit.yaw) * horizontalDistance,
      orbit.panY + Math.sin(orbit.pitch) * orbit.distance + 0.12,
      Math.cos(orbit.yaw) * horizontalDistance,
    )
    camera.lookAt(orbit.panX, orbit.panY, 0)
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== 46) {
      camera.fov = 46
      camera.updateProjectionMatrix()
    }

    const host = gl.domElement.closest<HTMLElement>('[data-gallery-shared-canvas]')
    if (diagnosticsEnabled && host) {
      host.dataset.galleryCameraYaw = orbit.yaw.toFixed(4)
      host.dataset.galleryCameraPitch = orbit.pitch.toFixed(4)
      host.dataset.galleryCameraDistance = orbit.distance.toFixed(3)
    }
  })

  return null
}

export function ExhibitSceneEntrance({ children }: { children: ReactNode }) {
  const groupRef = useRef<THREE.Group>(null)
  const startedAtRef = useRef<number | null>(null)

  useFrame((state) => {
    const group = groupRef.current
    if (!group) return
    if (startedAtRef.current === null) {
      startedAtRef.current = state.clock.elapsedTime
    }
    const progress = THREE.MathUtils.clamp(
      (state.clock.elapsedTime - startedAtRef.current) / 0.42,
      0,
      1,
    )
    const eased = 1 - (1 - progress) ** 3
    group.scale.setScalar(0.86 + eased * 0.14)
    group.position.y = (1 - eased) * -0.16
    group.rotation.y = (1 - eased) * -0.16
  })

  return <group ref={groupRef}>{children}</group>
}

function ExhibitRuntime({ id }: { id: GalleryExhibitId }) {
  const canvas = useThree((state) => state.gl.domElement)
  const committed = useRef(false)
  const reportedFrame = useRef(false)
  useEffect(() => {
    const host = canvas.closest<HTMLElement>('[data-gallery-shared-canvas]')
    if (host) host.dataset.exhibitReady = id
    committed.current = true
    reportedFrame.current = false
    return () => {
      committed.current = false
      if (host?.dataset.exhibitReady === id) delete host.dataset.exhibitReady
      useGalleryStore.getState().setDarkroomExhibitReady(id, false)
    }
  }, [canvas, id])
  // View renders at priority 1. Report readiness once the mounted scene draws.
  useFrame(({ gl }) => {
    if (!committed.current || reportedFrame.current || gl.info.render.calls === 0) return
    reportedFrame.current = true
    queueMicrotask(() => {
      if (committed.current) useGalleryStore.getState().setDarkroomExhibitReady(id, true)
    })
  }, 2)
  return <AdaptivePerformanceMonitor />
}

export function OpticalExhibitScene({
  exhibit,
  pointerRef,
  orbitRef,
}: {
  exhibit: ExhibitMeta
  pointerRef: RefObject<GalleryPointerState>
  orbitRef?: RefObject<OrbitCameraState>
}) {
  const ExhibitComponent = EXHIBIT_COMPONENTS[exhibit.id]
  const vfxPreset = useAppStore((state) => state.vfxPreset)
  const palette = useMemo(() => getVfxPreset(vfxPreset), [vfxPreset])
  const themeColors = useMemo<readonly [string, string, string]>(
    () => [palette.primary, palette.secondary, palette.tertiary],
    [palette.primary, palette.secondary, palette.tertiary],
  )
  const themePalette = useSmoothThemePalette(themeColors, vfxPreset)

  return (
    <>
      <ThemeStageLights palette={themePalette} />
      {orbitRef ? <DarkroomOrbitRig orbitRef={orbitRef} /> : null}
      <HologramPedestal palette={themePalette} pointerRef={pointerRef} />
      <Suspense fallback={null}>
        <ExhibitComponent exhibit={exhibit} pointerRef={pointerRef} />
        <ExhibitRuntime id={exhibit.id} />
      </Suspense>
    </>
  )
}
