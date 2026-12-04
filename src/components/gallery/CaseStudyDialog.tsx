import { useGalleryUiStore } from '../../store/gallery/hooks'
import { GALLERY_EXHIBIT_IDS } from '../../store/gallery/catalog'
import { useI18n } from '../../i18n/useI18n'
import { ExhibitCaseStudyPanel } from './ExhibitCaseStudyPanel'
import { OverlayDialog } from '../ui/OverlayDialog'

export function CaseStudyDialog() {
  const id = useGalleryUiStore((state) => state.activeCaseStudyId)
  const close = useGalleryUiStore((state) => state.setActiveCaseStudyId)
  const { t } = useI18n()
  if (!id) return null
  return (
    <OverlayDialog
      title={t.gallery.exhibits[id].name}
      titleId="case-study-dialog-title"
      onClose={() => close(null)}
      getReturnFocus={() => document.querySelector<HTMLButtonElement>(
        `[data-open-case-study="${id}"]`,
      )}
    >
      <ExhibitCaseStudyPanel
        exhibitId={id}
        index={GALLERY_EXHIBIT_IDS.indexOf(id)}
        expanded
      />
    </OverlayDialog>
  )
}
