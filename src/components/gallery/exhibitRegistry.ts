import { lazy, type ComponentType, type RefObject } from 'react'
import type { ExhibitMeta, GalleryExhibitId } from '../../store/gallery/catalog'
import type { GalleryPointerState } from './gallerySceneTypes'

interface ExhibitProps {
  exhibit: ExhibitMeta
  pointerRef: RefObject<GalleryPointerState>
}
const loaders: Record<
  GalleryExhibitId,
  () => Promise<{ default: ComponentType<ExhibitProps> }>
> = {
  'prism-caustics': () =>
    import('./exhibits/PrismCausticsExhibit').then((module) => ({
      default: module.PrismCausticsExhibit,
    })),
  'laser-scan-hologram': () =>
    import('./exhibits/LaserScanHologramExhibit').then((module) => ({
      default: module.LaserScanHologramExhibit,
    })),
  'particle-morph': () =>
    import('./exhibits/ParticleMorphExhibit').then((module) => ({
      default: module.ParticleMorphExhibit,
    })),
  'plasma-reactor': () =>
    import('./exhibits/PlasmaReactorExhibit').then((module) => ({
      default: module.PlasmaReactorExhibit,
    })),
  'ray-bounce-maze': () =>
    import('./exhibits/RayBounceMazeExhibit').then((module) => ({
      default: module.RayBounceMazeExhibit,
    })),
  'audio-spectrum-stage': () =>
    import('./exhibits/AudioSpectrumStageExhibit').then((module) => ({
      default: module.AudioSpectrumStageExhibit,
    })),
  'neural-pulse-sandbox': () =>
    import('./exhibits/NeuralPulseSandboxExhibit').then((module) => ({
      default: module.NeuralPulseSandboxExhibit,
    })),
  'gpu-compute-matrix': () =>
    import('./exhibits/GpuComputeMatrixExhibit').then((module) => ({
      default: module.GpuComputeMatrixExhibit,
    })),
}

export const EXHIBIT_COMPONENTS = {
  'prism-caustics': lazy(loaders['prism-caustics']),
  'laser-scan-hologram': lazy(loaders['laser-scan-hologram']),
  'particle-morph': lazy(loaders['particle-morph']),
  'plasma-reactor': lazy(loaders['plasma-reactor']),
  'ray-bounce-maze': lazy(loaders['ray-bounce-maze']),
  'audio-spectrum-stage': lazy(loaders['audio-spectrum-stage']),
  'neural-pulse-sandbox': lazy(loaders['neural-pulse-sandbox']),
  'gpu-compute-matrix': lazy(loaders['gpu-compute-matrix']),
}
export function preloadExhibit(id: GalleryExhibitId) {
  if (!navigator.onLine) return
  void loaders[id]().catch(() => undefined)
}
