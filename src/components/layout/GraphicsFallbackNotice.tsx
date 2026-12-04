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
      className="mb-6 w-full max-w-xl scroll-mt-24 border border-amber/28 bg-[#080b0f] p-4"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center border border-amber/25 bg-amber/[0.08] text-amber">
          <MonitorOff size={16} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-xs tracking-[0.14em] text-amber">
            {t.graphicsRuntime.fallbackEyebrow}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-frost">
            {t.graphicsRuntime.fallbackTitle}
          </p>
          <p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">
            {t.graphicsRuntime.fallbackMessage}
          </p>
        </div>
      </div>
      <button
        type="button"
        data-graphics-runtime-enable
        onClick={() => {
          const home = document.getElementById('home')
          home?.setAttribute('tabindex', '-1')
          home?.focus({ preventScroll: true })
          enable3D()
        }}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 border border-amber/30 bg-amber/[0.06] px-3 text-xs text-frost transition-colors hover:border-amber/60 hover:bg-amber/[0.11] sm:w-auto"
      >
        <RotateCcw size={14} strokeWidth={1.7} aria-hidden="true" />
        {t.graphicsRuntime.enable3d}
      </button>
    </div>
  )
}
