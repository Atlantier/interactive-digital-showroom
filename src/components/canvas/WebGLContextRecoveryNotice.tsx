import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../../i18n/useI18n'
import { disable3D } from '../../utils/graphicsRuntime'
import {
  clearRestoredAnnouncement,
  getContextStatus,
  subscribeContexts,
} from '../../utils/graphicsContexts'
import { useGalleryUiStore } from '../../store/gallery/hooks'
import { OverlayDialog } from '../ui/OverlayDialog'
import { useGraphicsContextLoss } from '../../hooks/useGraphicsRuntime'
import { MODAL_LEVEL } from '../../hooks/useModalLayer'

export function WebGLContextRecoveryNotice() {
  const { t } = useI18n()
  const status = useSyncExternalStore(subscribeContexts, getContextStatus, () => 'idle')
  const heroLoss = useGraphicsContextLoss('hero')
  const architectureLoss = useGraphicsContextLoss('architecture')
  const darkroomLoss = useGraphicsContextLoss('darkroom')
  const [dismissedBackground, setDismissedBackground] = useState({ hero: 0, architecture: 0 })
  const pendingHeroLoss = heroLoss > dismissedBackground.hero ? heroLoss : 0
  const pendingArchitectureLoss = architectureLoss > dismissedBackground.architecture ? architectureLoss : 0
  const active = useGalleryUiStore((state) => state.activeExhibitId)
  const caseOpen = useGalleryUiStore((state) => state.activeCaseStudyId !== null)
  const showRecovery = darkroomLoss > 0 ||
    (!active && !caseOpen && (pendingHeroLoss > 0 || pendingArchitectureLoss > 0))
  const owner = darkroomLoss > 0
    ? 'darkroom'
    : pendingHeroLoss > pendingArchitectureLoss ? 'hero' : 'architecture'
  const stopTour = useGalleryUiStore((state) => state.stopOpticalTour)
  const pauseTour = useGalleryUiStore((state) => state.setOpticalTourPaused)
  useEffect(() => {
    if (showRecovery) pauseTour(true)
  }, [showRecovery, pauseTour])
  const closeExhibit = useGalleryUiStore((state) => state.setActiveExhibitId)
  useEffect(() => {
    document.documentElement.dataset.webglContextStatus = status
    return () => {
      delete document.documentElement.dataset.webglContextStatus
    }
  }, [status])
  useEffect(() => {
    if (status !== 'restored') return
    let timer = 0
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        timer = window.setTimeout(clearRestoredAnnouncement, 8000)
      })
    })
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [status])
  if (status === 'idle' || (status === 'lost' && !showRecovery)) return null
  const content = (
    <div
      data-webgl-context-recovery
      data-webgl-context-status={status}
      data-webgl-context-owner={status === 'lost' ? owner : undefined}
      role={status === 'lost' ? 'alert' : 'status'}
      aria-atomic="true"
      className="space-y-4 text-sm leading-6 text-frost"
    >
      <p>
        {status === 'lost'
          ? t.graphicsRuntime.contextLost
          : t.graphicsRuntime.contextRestored}
      </p>
      {status === 'lost' ? (
        <>
          <p>{t.graphicsRuntime.contextOwners[owner]}</p>
          <p className="text-mist">{t.graphicsRuntime.contextLostDetail}</p>
          <button
            type="button"
            data-webgl-context-disable
            onClick={() => disable3D('context-loss')}
            className="min-h-11 border border-signal/40 px-4"
          >
            {t.graphicsRuntime.disable3d}
          </button>
        </>
      ) : null}
    </div>
  )
  return status === 'lost' ? (
    <OverlayDialog
      title={t.graphicsRuntime.contextEyebrow}
      titleId="webgl-recovery-title"
      level={MODAL_LEVEL.recovery}
      onClose={() => {
        if (owner === 'darkroom') {
          stopTour()
          closeExhibit(null)
        } else {
          setDismissedBackground((dismissed) => ({
            ...dismissed,
            [owner]: owner === 'hero' ? heroLoss : architectureLoss,
          }))
        }
      }}
    >
      {content}
    </OverlayDialog>
  ) : (
    createPortal(
      <div className="pointer-events-none fixed left-3 top-[84px] z-[220] max-w-[calc(100vw-1.5rem)] border border-signal/30 bg-[#050a0f] p-4">
        {content}
      </div>,
      document.body,
    )
  )
}
