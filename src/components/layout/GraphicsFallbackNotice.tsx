import { MonitorOff, RotateCcw } from 'lucide-react'
import { useGraphicsRuntime } from '../../hooks/useGraphicsRuntime'
import { useI18n } from '../../i18n/useI18n'
import { enable3D } from '../../utils/graphicsRuntime'

export function GraphicsFallbackNotice() {
  const { t } = useI18n()
  const graphicsRuntime = useGraphicsRuntime()

  if (!graphicsRuntime.disabled) return null

  return (
    <div
      id="graphics-runtime-fallback"
      data-graphics-runtime-fallback
      role="status"
      tabIndex={-1}
      className="fixed left-3 top-[84px] z-[210] w-[min(360px,calc(100vw-1.5rem))] border border-amber/28 bg-[#080b0f]/96 p-3.5 font-mono shadow-[0_22px_70px_rgba(0,0,0,0.62)] backdrop-blur-xl sm:left-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center border border-amber/25 bg-amber/[0.08] text-amber">
          <MonitorOff size={14} strokeWidth={1.6} />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] tracking-[0.14em] text-amber">
            {t.graphicsRuntime.fallbackEyebrow}
          </p>
          <p className="mt-1.5 text-[12px] leading-5 text-frost">
            {t.graphicsRuntime.fallbackTitle}
          </p>
          <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
            {t.graphicsRuntime.fallbackMessage}
          </p>
        </div>
      </div>
      <button
        type="button"
        data-graphics-runtime-enable
        onClick={() => {
          enable3D()
          window.location.reload()
        }}
        className="mt-3 flex h-9 w-full items-center justify-center gap-2 border border-amber/30 bg-amber/[0.06] px-3 text-[11px] text-frost transition-colors hover:border-amber/60 hover:bg-amber/[0.11]"
      >
        <RotateCcw size={12} strokeWidth={1.7} />
        {t.graphicsRuntime.enable3d}
      </button>
    </div>
  )
}
