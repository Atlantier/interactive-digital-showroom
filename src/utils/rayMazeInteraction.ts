interface RayMazeAdjustment {
  elementIndex: number
  dx: number
  dy: number
  angle: number
}

let activeHandler: ((adjustment: RayMazeAdjustment) => void) | null = null

export function registerRayMazeInteraction(
  handler: (adjustment: RayMazeAdjustment) => void,
) {
  activeHandler = handler
  return () => {
    if (activeHandler === handler) activeHandler = null
  }
}

export function adjustRayMazeElement(adjustment: RayMazeAdjustment) {
  activeHandler?.(adjustment)
}
