import { MonitorOff, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../i18n/useI18n'
import { disable3D } from '../../utils/graphicsRuntime'

type ContextStatus = 'idle' | 'lost' | 'restored'

export function WebGLContextRecoveryNotice() {
  const { t } = useI18n()
  const [status, setStatus] = useState<ContextStatus>('idle')
  const lostCanvasesRef = useRef(new Set<HTMLCanvasElement>())

  useEffect(() => {
    const handleContextLost = (event: Event) => {
      if (!(event.target instanceof HTMLCanvasElement)) return
      event.preventDefault()
      lostCanvasesRef.current.add(event.target)
      setStatus('lost')
    }

    const handleContextRestored = (event: Event) => {
      if (!(event.target instanceof HTMLCanvasElement)) return
      lostCanvasesRef.current.delete(event.target)
      if (lostCanvasesRef.current.size === 0) {
        setStatus('restored')
      }
    }

    document.addEventListener(
      'webglcontextlost',
      handleContextLost,
      true,
    )
    document.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
      true,
    )

    return () => {
      document.removeEventListener(
        'webglcontextlost',
        handleContextLost,
        true,
      )
      document.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
        true,
      )
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.webglContextStatus = status
    return () => {
      delete document.documentElement.dataset.webglContextStatus
    }
  }, [status])

  useEffect(() => {
    if (status !== 'restored') return
    const timeout = window.setTimeout(() => setStatus('idle'), 3_500)
    return () => window.clearTimeout(timeout)
  }, [status])

  if (status === 'idle' || typeof document === 'undefined') {
    return null
  }

  const lost = status === 'lost'

  return createPortal(
    <div
      data-webgl-context-recovery
      data-webgl-context-status={status}
      role={lost ? 'alert' : 'status'}
      aria-live={lost ? 'assertive' : 'polite'}
      aria-atomic="true"
      className="fixed left-1/2 top-[84px] z-[220] w-[min(440px,calc(100vw-1.5rem))] -translate-x-1/2 border border-signal/24 bg-[#050a0f]/96 p-3.5 font-mono shadow-[0_22px_70px_rgba(0,0,0,0.66)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center border border-signal/25 bg-signal/[0.08] text-signal">
          {lost ? (
            <MonitorOff size={14} strokeWidth={1.6} />
          ) : (
            <RotateCcw size={14} strokeWidth={1.6} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] tracking-[0.14em] text-signal">
            {t.graphicsRuntime.contextEyebrow}
          </p>
          <p className="mt-1.5 text-[12px] leading-5 text-frost">
            {lost
              ? t.graphicsRuntime.contextLost
              : t.graphicsRuntime.contextRestored}
          </p>
          {lost ? (
            <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
              {t.graphicsRuntime.contextLostDetail}
            </p>
          ) : null}
        </div>
        {!lost ? (
          <button
            type="button"
            aria-label={t.graphicsRuntime.dismiss}
            title={t.graphicsRuntime.dismiss}
            onClick={() => setStatus('idle')}
            className="grid size-6 shrink-0 place-items-center text-mist/45 transition-colors hover:text-frost"
          >
            <X size={12} strokeWidth={1.7} />
          </button>
        ) : null}
      </div>
      {lost ? (
        <button
          type="button"
          data-webgl-context-disable
          onClick={() => {
            disable3D('context-loss')
            setStatus('idle')
          }}
          className="mt-3 flex h-9 w-full items-center justify-center gap-2 border border-signal/30 bg-signal/[0.06] px-3 text-[11px] text-frost transition-colors hover:border-signal/60 hover:bg-signal/[0.11]"
        >
          <MonitorOff size={12} strokeWidth={1.7} />
          {t.graphicsRuntime.disable3d}
        </button>
      ) : null}
    </div>,
    document.body,
  )
}
