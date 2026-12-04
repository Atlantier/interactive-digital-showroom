export interface GalleryPointerState {
  u: number
  v: number
  active: boolean
  dragging: boolean
  forceActive: boolean
  manualForceActive: boolean
  impulse: number
}

export interface OrbitCameraState {
  yaw: number
  pitch: number
  distance: number
  panX: number
  panY: number
}

export function createGalleryPointerState(): GalleryPointerState {
  return {
    u: 0,
    v: 0,
    active: false,
    dragging: false,
    forceActive: false,
    manualForceActive: false,
    impulse: 0,
  }
}

export function createOrbitCameraState(): OrbitCameraState {
  return {
    yaw: 0.38,
    pitch: 0.14,
    distance: 4.4,
    panX: 0,
    panY: 0,
  }
}
