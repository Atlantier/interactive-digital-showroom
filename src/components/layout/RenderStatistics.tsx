import { useEffect, useRef } from 'react'
import { readPerformanceTelemetry } from '../../store/performanceTelemetry'
import { subscribeFrame } from '../../utils/frameScheduler'
import { useI18n } from '../../i18n/useI18n'

export function RenderStatistics() {
  const ref = useRef<HTMLParagraphElement>(null)
  const { locale } = useI18n()
  useEffect(() => {
    let last = -Infinity
    return subscribeFrame((time) => {
      if (time - last < 500 || !ref.current) return
      last = time
      const metrics = readPerformanceTelemetry()
      ref.current.textContent =
        locale === 'zh'
          ? `绘制 ${metrics.drawCalls} · 三角形 ${metrics.triangles.toLocaleString()} · 几何 ${metrics.geometries} · 纹理 ${metrics.textures}`
          : `Draws ${metrics.drawCalls} · Triangles ${metrics.triangles.toLocaleString()} · Geometries ${metrics.geometries} · Textures ${metrics.textures}`
    })
  }, [locale])
  return (
    <p ref={ref} data-render-statistics className="mt-3 text-xs leading-6 text-mist" />
  )
}
