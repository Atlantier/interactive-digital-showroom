import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { registerGraphicsContext, type GraphicsOwner } from '../../utils/graphicsContexts'
import { diagnosticsEnabled } from '../../utils/diagnostics'
import { useAppStore } from '../../store/useAppStore'
import { setRendererTelemetry } from '../../store/performanceTelemetry'

export function GraphicsContextLifecycle({ active = true, owner }: {
  active?: boolean
  owner: GraphicsOwner
}) {
  const gl = useThree((state) => state.gl)
  const hud = useAppStore((state) => state.telemetryOpen)
  const collect = hud || diagnosticsEnabled
  const last = useRef(0)
  const elapsed = useRef(0)
  useLayoutEffect(
    () => registerGraphicsContext(gl.domElement, owner, gl.getContext().isContextLost()),
    [gl, owner],
  )
  useEffect(() => {
    const previous = gl.info.autoReset
    const canvas = gl.domElement
    gl.info.autoReset = !collect
    if (!active && collect)
      setRendererTelemetry(canvas, {
        drawCalls: 0,
        triangles: 0,
        ...gl.info.memory,
      })
    return () => {
      gl.info.autoReset = previous
      setRendererTelemetry(canvas, null)
    }
  }, [active, collect, gl])
  // Fiber restarts its clock when frameloop changes. Preserve scene time across suspension.
  useFrame((state, delta) => {
    if (active) elapsed.current += delta
    state.clock.elapsedTime = elapsed.current
  }, -1000)
  useFrame((state) => {
    if (!collect || !active) return
    const now = state.clock.elapsedTime
    if (now - last.current > 0.5) {
      last.current = now
      const sample = {
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        ...gl.info.memory,
      }
      if (diagnosticsEnabled) {
        const { dataset } = gl.domElement
        dataset.sceneTime = now.toFixed(3)
        dataset.renderDrawCalls = String(sample.drawCalls)
        dataset.renderGeometries = String(sample.geometries)
        dataset.renderTextures = String(sample.textures)
      }
      setRendererTelemetry(gl.domElement, sample)
    }
    gl.info.reset()
  }, -100)
  return null
}
