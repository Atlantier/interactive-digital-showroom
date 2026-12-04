import { Box, Cloud, Cpu, Network, type LucideIcon } from 'lucide-react'
import { getVfxPreset } from '../../data/vfxPresets'
import {
  clamp,
  normalizeAngle,
  windForce,
  type OBB,
  type VerletConstraint,
  type VerletPoint,
} from '../../utils/mathPhysics'

export const SOLVER_ITERATIONS = 12
export const VERLET_MAX_STEP = 1 / 32
const POINT_COUNT = 16
const SEGMENT_LENGTH = 13.2
export const RUPTURE_STRAIN = 2.5
export const OVERLOAD_GRACE = 0.42
export const WIND_AMPLITUDE = 31
let activeTouchMoveGuard: ((event: TouchEvent) => void) | null = null
export type VfxPalette = Pick<
  ReturnType<typeof getVfxPreset>,
  'primary' | 'secondary' | 'tertiary'
>

interface BadgeSpec {
  id: 'ai-architecture' | 'rust-systems' | 'webgl-shaders' | 'distributed-cloud'
  accent: string
  icon: LucideIcon
}

export const BADGE_SPECS: readonly BadgeSpec[] = [
  {
    id: 'ai-architecture',
    accent: '#72e6ff',
    icon: Network,
  },
  {
    id: 'rust-systems',
    accent: '#f2b35e',
    icon: Cpu,
  },
  {
    id: 'webgl-shaders',
    accent: '#a78bfa',
    icon: Box,
  },
  {
    id: 'distributed-cloud',
    accent: '#10b981',
    icon: Cloud,
  },
] as const

interface LanyardState {
  points: VerletPoint[]
  constraints: VerletConstraint[]
  broken: boolean
  tension: number
  overloadTime: number
  breakX: number
  breakY: number
  nextEmberAt: number
}

interface BadgeState extends OBB {
  angle: number
  angularVelocity: number
  attached: boolean
  velocityX: number
  velocityY: number
  contactUntil: number
}

export interface SandboxWorld {
  width: number
  height: number
  floorY: number
  time: number
  lastFrame: number
  strain: number
  peakStrain: number
  collisionCount: number
  lanyards: LanyardState[]
  badges: BadgeState[]
}

export interface ActiveDrag {
  badgeIndex: number
  pointerId: number
  offsetX: number
  offsetY: number
  freeBody: boolean
}

export function createSandboxWorld(width: number, height: number): SandboxWorld {
  const floorY = height - 28
  const sidePadding = 12
  const spacing = (width - sidePadding * 2) / BADGE_SPECS.length
  const badgeWidth = clamp(spacing * 0.54, 72, 150)
  const badgeHeight = clamp(badgeWidth * 0.68, 76, 102)
  const lanyards: LanyardState[] = []
  const badges: BadgeState[] = []

  for (let index = 0; index < BADGE_SPECS.length; index += 1) {
    const rootX = sidePadding + spacing * (index + 0.5)
    const rootY = 78
    const points: VerletPoint[] = []
    const restLength = SEGMENT_LENGTH + (index % 2) * 0.24

    for (let pointIndex = 0; pointIndex < POINT_COUNT; pointIndex += 1) {
      const bend = Math.sin(pointIndex * 0.48 + index * 1.7) * 2.4 + (index - 1.5) * 0.55
      const x = rootX + bend * (pointIndex / (POINT_COUNT - 1))
      const y = rootY + pointIndex * restLength
      points.push({
        x,
        y,
        previousX: x,
        previousY: y,
        pinned: pointIndex === 0,
      })
    }

    const constraints: VerletConstraint[] = []
    for (let pointIndex = 0; pointIndex < points.length - 1; pointIndex += 1) {
      constraints.push({
        a: pointIndex,
        b: pointIndex + 1,
        restLength,
        stiffness: 0.985,
      })
    }
    lanyards.push({
      points,
      constraints,
      broken: false,
      tension: 0,
      overloadTime: 0,
      breakX: 0,
      breakY: 0,
      nextEmberAt: 0,
    })

    const endpoint = points[points.length - 1]
    const previousPoint = points[points.length - 2]
    const tangentX = endpoint.x - previousPoint.x
    const tangentY = endpoint.y - previousPoint.y
    const angle = Math.atan2(tangentY, tangentX) - Math.PI / 2
    const downX = -Math.sin(angle)
    const downY = Math.cos(angle)
    const centerX = endpoint.x + downX * (badgeHeight / 2 + 3)
    const centerY = endpoint.y + downY * (badgeHeight / 2 + 3)

    badges.push({
      centerX,
      centerY,
      halfWidth: badgeWidth / 2,
      halfHeight: badgeHeight / 2,
      angle,
      angularVelocity: (index % 2 === 0 ? 1 : -1) * 0.04,
      attached: true,
      velocityX: 0,
      velocityY: 0,
      contactUntil: 0,
    })
  }

  return {
    width,
    height,
    floorY,
    time: 0,
    lastFrame: performance.now(),
    strain: 0,
    peakStrain: 0,
    collisionCount: 0,
    lanyards,
    badges,
  }
}

export function smoothstepRange(start: number, end: number, value: number) {
  const normalized = clamp((value - start) / (end - start), 0, 1)
  return normalized * normalized * (3 - 2 * normalized)
}

export function mixHexColor(from: string, to: string, amount: number) {
  const weight = clamp(amount, 0, 1)
  const fromValue = Number.parseInt(from.slice(1), 16)
  const toValue = Number.parseInt(to.slice(1), 16)
  const fromRed = (fromValue >> 16) & 255
  const fromGreen = (fromValue >> 8) & 255
  const fromBlue = fromValue & 255
  const toRed = (toValue >> 16) & 255
  const toGreen = (toValue >> 8) & 255
  const toBlue = toValue & 255

  return `rgb(${Math.round(fromRed + (toRed - fromRed) * weight)} ${Math.round(fromGreen + (toGreen - fromGreen) * weight)} ${Math.round(fromBlue + (toBlue - fromBlue) * weight)})`
}

export function getLanyardAccent(palette: VfxPalette, index: number) {
  return [palette.primary, palette.secondary, palette.tertiary][index % 3]
}

export function getColorChannels(hex: string) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return {
    red: (value >> 16) & 255,
    green: (value >> 8) & 255,
    blue: value & 255,
  }
}

export function getDisplayPointX(
  points: VerletPoint[],
  index: number,
  time: number,
  jitter: number,
  phase: number,
) {
  if (jitter === 0 || index === 0) return points[index].x
  const envelope = index / (points.length - 1)
  return points[index].x + Math.sin(time * 171 + index * 19.7 + phase) * jitter * envelope
}

export function getDisplayPointY(
  points: VerletPoint[],
  index: number,
  time: number,
  jitter: number,
  phase: number,
) {
  if (jitter === 0 || index === 0) return points[index].y
  const envelope = index / (points.length - 1)
  return (
    points[index].y +
    Math.cos(time * 137 + index * 13.1 + phase) * jitter * 0.46 * envelope
  )
}

/**
 * Catmull-Rom to cubic Bezier conversion. Each particle pair becomes one
 * cubic segment with tangent-aware controls, so the rope never shows joins.
 */
export function getRopePath(
  points: VerletPoint[],
  time: number,
  jitter: number,
  phase: number,
) {
  const lastIndex = points.length - 1
  const pointX = (index: number) => getDisplayPointX(points, index, time, jitter, phase)
  const pointY = (index: number) => getDisplayPointY(points, index, time, jitter, phase)

  let path = `M${pointX(0).toFixed(2)} ${pointY(0).toFixed(2)}`

  for (let index = 0; index < lastIndex; index += 1) {
    const previousIndex = Math.max(0, index - 1)
    const currentIndex = index
    const nextIndex = index + 1
    const followingIndex = Math.min(lastIndex, index + 2)
    const previousX = pointX(previousIndex)
    const previousY = pointY(previousIndex)
    const currentX = pointX(currentIndex)
    const currentY = pointY(currentIndex)
    const nextX = pointX(nextIndex)
    const nextY = pointY(nextIndex)
    const followingX = pointX(followingIndex)
    const followingY = pointY(followingIndex)
    const controlOneX = currentX + (nextX - previousX) / 6
    const controlOneY = currentY + (nextY - previousY) / 6
    const controlTwoX = nextX - (followingX - currentX) / 6
    const controlTwoY = nextY - (followingY - currentY) / 6

    path +=
      ` C${controlOneX.toFixed(2)} ${controlOneY.toFixed(2)}` +
      ` ${controlTwoX.toFixed(2)} ${controlTwoY.toFixed(2)}` +
      ` ${nextX.toFixed(2)} ${nextY.toFixed(2)}`
  }

  return path
}

export function updateAttachedBadge(
  badge: BadgeState,
  lanyard: LanyardState,
  delta: number,
) {
  const endpoint = lanyard.points[lanyard.points.length - 1]
  const previousPoint = lanyard.points[lanyard.points.length - 2]
  const tangentX = endpoint.x - previousPoint.x
  const tangentY = endpoint.y - previousPoint.y
  const targetAngle = Math.atan2(tangentY, tangentX) - Math.PI / 2
  const angleError = normalizeAngle(targetAngle - badge.angle)

  badge.angularVelocity += angleError * 118 * delta
  badge.angularVelocity *= Math.exp(-5.4 * delta)
  badge.angle = normalizeAngle(badge.angle + badge.angularVelocity * delta)

  const downX = -Math.sin(badge.angle)
  const downY = Math.cos(badge.angle)
  const centerOffset = badge.halfHeight + 3
  badge.centerX = endpoint.x + downX * centerOffset
  badge.centerY = endpoint.y + downY * centerOffset
}

export function integrateFreeBadge(
  badge: BadgeState,
  delta: number,
  time: number,
  windAmplitude: number,
  gravity: number,
) {
  const breeze = windForce(time * 0.8, badge.centerY * 0.006, windAmplitude)
  badge.velocityY += gravity * delta
  badge.velocityX += breeze * delta
  badge.centerX += badge.velocityX * delta
  badge.centerY += badge.velocityY * delta
  badge.angle += badge.angularVelocity * delta
  badge.angularVelocity *= Math.exp(-0.7 * delta)
}

export function setSandboxDragLock(stage: HTMLDivElement, active: boolean) {
  stage.dataset.dragging = active ? 'true' : 'false'
  stage.style.touchAction = active ? 'none' : ''
  if (active) {
    document.documentElement.dataset.sandboxDragging = 'true'
    if (!activeTouchMoveGuard) {
      activeTouchMoveGuard = (event) => {
        if (event.cancelable) event.preventDefault()
      }
      document.addEventListener('touchmove', activeTouchMoveGuard, {
        passive: false,
      })
    }
  } else {
    delete document.documentElement.dataset.sandboxDragging
    if (activeTouchMoveGuard) {
      document.removeEventListener('touchmove', activeTouchMoveGuard)
      activeTouchMoveGuard = null
    }
  }
}
