import { getVfxPreset } from '../../data/vfxPresets'
import { type TranslationDictionary } from '../../i18n/useI18n'
import {
  clamp,
  damp,
  normalizeAngle,
  solveFABRIK,
  type FABRIKOptions,
  type FABRIKResult,
  type IKPoint,
} from '../../utils/mathPhysics'

export type IKMode = 'arm' | 'quadruped'
type GaitPhase = 'idle' | 'stepping' | 'locked'
export type VfxPalette = Pick<
  ReturnType<typeof getVfxPreset>,
  'primary' | 'secondary' | 'tertiary'
>
export type FabrikDrawCopy = TranslationDictionary['sandbox']['fabrik']['draw']

interface LaserState {
  startX: number
  startY: number
  endX: number
  endY: number
  length: number
  life: number
}

export interface ScorchMark {
  active: boolean
  x: number
  y: number
  age: number
  duration: number
  startedAt: number
  angle: number
  seed: number
}

export interface ArmScene {
  kind: 'arm'
  base: IKPoint
  joints: IKPoint[]
  lengths: number[]
  target: IKPoint
  pointer: IKPoint
  result: FABRIKResult
  recoil: number
  laser: LaserState
  centroid: IKPoint
  nextCentroid: IKPoint
  velocity: IKPoint
  totalLength: number
  solveTarget: IKPoint
  scorches: ScorchMark[]
  scorchCursor: number
  scorchCount: number
}

export interface LegState {
  id: string
  side: -1 | 1
  spineIndex: number
  group: 0 | 1
  front: boolean
  foot: IKPoint
  stepStart: IKPoint
  stepTarget: IKPoint
  stepElapsed: number
  stepDuration: number
  stepping: boolean
  joints: IKPoint[]
  lengths: [number, number]
  fabrikOptions: FABRIKOptions
  result: FABRIKResult
}

interface GroundRipple {
  x: number
  y: number
  life: number
  duration: number
  active: boolean
  seed: number
  emitted: boolean
}

export interface QuadrupedScene {
  kind: 'quadruped'
  width: number
  height: number
  position: IKPoint
  velocity: IKPoint
  heading: number
  pointer: IKPoint
  spine: IKPoint[]
  spineSpacing: number
  bodyRadius: number
  legs: LegState[]
  gaitGroup: 0 | 1
  gaitPhase: GaitPhase
  gaitLockTimer: number
  ripples: GroundRipple[]
  rippleCursor: number
  rippleCount: number
  centroid: IKPoint
  maxLegError: number
  maxLegIterations: number
}

export type SceneState = ArmScene | QuadrupedScene

interface CanvasSize {
  width: number
  height: number
}

const ARM_SEGMENT_RATIOS = [0.22, 0.2, 0.17, 0.15, 0.14, 0.12] as const
export const ARM_MAX_BEND = Math.PI * 0.62
export const LEG_MAX_BEND = Math.PI * 0.74
export const FABRIK_MAX_STEP = 1 / 30
export const SPINE_NODE_COUNT = 12
const GAIT_LOCK_DURATION = 0.22
export const TAU = Math.PI * 2
export const ORIGIN_POINT: IKPoint = { x: 0, y: 0 }
const ARM_FABRIK_OPTIONS: FABRIKOptions = {
  maxIterations: 12,
  maxBendAngle: ARM_MAX_BEND,
}

const emptyResult = (): FABRIKResult => ({
  iterations: 0,
  error: 0,
  reachable: true,
})

export function createPoint(x = 0, y = 0): IKPoint {
  return { x, y }
}

export function smoothstep(value: number) {
  const normalized = clamp(value, 0, 1)
  return normalized * normalized * (3 - 2 * normalized)
}

export function colorAlpha(hex: string, alpha: number) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

export function colorChannels(hex: string) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return {
    red: (value >> 16) & 255,
    green: (value >> 8) & 255,
    blue: value & 255,
  }
}

function distanceBetween(a: IKPoint, b: IKPoint) {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function angleLerp(current: number, target: number, amount: number) {
  return current + normalizeAngle(target - current) * amount
}

function createArmScene(size: CanvasSize, pointer: IKPoint): ArmScene {
  const totalReach = clamp(Math.min(size.width * 0.64, size.height * 0.82), 250, 560)
  const lengths = ARM_SEGMENT_RATIOS.map((ratio) => totalReach * ratio)
  const base = createPoint(size.width * 0.44, size.height * 0.77)
  const laserLength = clamp(Math.min(size.width * 0.18, size.height * 0.28), 150, 240)
  const joints = [createPoint(base.x, base.y)]
  let direction = -Math.PI / 2

  for (let index = 0; index < lengths.length; index += 1) {
    direction += index === 1 ? -0.24 : index === 2 ? 0.19 : -0.02
    const previous = joints[index]
    joints.push(
      createPoint(
        previous.x + Math.cos(direction) * lengths[index],
        previous.y + Math.sin(direction) * lengths[index],
      ),
    )
  }

  return {
    kind: 'arm',
    base,
    joints,
    lengths,
    target: createPoint(pointer.x, pointer.y),
    pointer: createPoint(pointer.x, pointer.y),
    result: emptyResult(),
    recoil: 0,
    laser: {
      startX: 0,
      startY: 0,
      endX: 0,
      endY: 0,
      length: laserLength,
      life: 0,
    },
    centroid: createPoint(joints[3].x, joints[3].y),
    nextCentroid: createPoint(joints[3].x, joints[3].y),
    velocity: createPoint(),
    totalLength: lengths.reduce((total, length) => total + length, 0),
    solveTarget: createPoint(),
    scorches: Array.from({ length: 12 }, () => ({
      active: false,
      x: 0,
      y: 0,
      age: 0,
      duration: 3,
      startedAt: 0,
      angle: 0,
      seed: 0,
    })),
    scorchCursor: 0,
    scorchCount: 0,
  }
}

function createLeg(
  id: string,
  side: -1 | 1,
  spineIndex: number,
  group: 0 | 1,
  front: boolean,
  hip: IKPoint,
  heading: number,
  legLength: number,
): LegState {
  const perpendicularX = -Math.sin(heading)
  const perpendicularY = Math.cos(heading)
  const foot = createPoint(
    hip.x + perpendicularX * side * legLength * 0.9,
    hip.y + perpendicularY * side * legLength * 0.9,
  )
  const midpointX = (hip.x + foot.x) * 0.5
  const midpointY = (hip.y + foot.y) * 0.5
  const knee = createPoint(
    midpointX + Math.cos(heading) * side * legLength * 0.2,
    midpointY + Math.sin(heading) * side * legLength * 0.2,
  )

  return {
    id,
    side,
    spineIndex,
    group,
    front,
    foot,
    stepStart: createPoint(foot.x, foot.y),
    stepTarget: createPoint(foot.x, foot.y),
    stepElapsed: 0,
    stepDuration: 0.26,
    stepping: false,
    joints: [createPoint(hip.x, hip.y), knee, createPoint(foot.x, foot.y)],
    lengths: [legLength, legLength],
    fabrikOptions: {
      maxIterations: 9,
      maxBendAngle: LEG_MAX_BEND,
      bendBias: side,
    },
    result: emptyResult(),
  }
}

function createQuadrupedScene(size: CanvasSize, pointer: IKPoint): QuadrupedScene {
  const scale = clamp(size.width / 760, 0.72, 1.55)
  const position = createPoint(size.width * 0.5, size.height * 0.54)
  const heading = 0
  const spacing = 11.5 * scale
  const bodyRadius = 20 * scale
  const spine: IKPoint[] = []

  for (let index = 0; index < SPINE_NODE_COUNT; index += 1) {
    spine.push(
      createPoint(
        position.x - Math.cos(heading) * spacing * index,
        position.y - Math.sin(heading) * spacing * index,
      ),
    )
  }

  const legLength = 42 * scale
  const legLengthHalf = legLength * 0.5
  const hipRadius = bodyRadius * 0.62
  // Diagonal trot pairs: FL + RR are group 0, FR + RL are group 1.
  const legConfigs = [
    {
      id: 'front-left',
      side: -1 as const,
      spineIndex: 2,
      group: 0 as const,
      front: true,
    },
    {
      id: 'front-right',
      side: 1 as const,
      spineIndex: 2,
      group: 1 as const,
      front: true,
    },
    {
      id: 'rear-left',
      side: -1 as const,
      spineIndex: 7,
      group: 1 as const,
      front: false,
    },
    {
      id: 'rear-right',
      side: 1 as const,
      spineIndex: 7,
      group: 0 as const,
      front: false,
    },
  ]
  const legs = legConfigs.map((leg) => {
    const node = spine[leg.spineIndex]
    const hip = createPoint(
      node.x - Math.sin(heading) * leg.side * hipRadius,
      node.y + Math.cos(heading) * leg.side * hipRadius,
    )
    return createLeg(
      leg.id,
      leg.side,
      leg.spineIndex,
      leg.group,
      leg.front,
      hip,
      heading,
      legLengthHalf,
    )
  })
  const ripples: GroundRipple[] = Array.from({ length: 12 }, () => ({
    x: 0,
    y: 0,
    life: 0,
    duration: 0.72,
    active: false,
    seed: 0,
    emitted: false,
  }))

  return {
    kind: 'quadruped',
    width: size.width,
    height: size.height,
    position,
    velocity: createPoint(),
    heading,
    pointer: createPoint(pointer.x, pointer.y),
    spine,
    spineSpacing: spacing,
    bodyRadius,
    legs,
    gaitGroup: 0,
    gaitPhase: 'idle',
    gaitLockTimer: 0,
    ripples,
    rippleCursor: 0,
    rippleCount: 0,
    centroid: createPoint(position.x, position.y),
    maxLegError: 0,
    maxLegIterations: 0,
  }
}

export function createScene(
  mode: IKMode,
  size: CanvasSize,
  pointer: IKPoint,
): SceneState {
  return mode === 'arm'
    ? createArmScene(size, pointer)
    : createQuadrupedScene(size, pointer)
}

function getArmCentroid(scene: ArmScene, result: IKPoint) {
  let x = 0
  let y = 0
  for (let index = 0; index < scene.joints.length; index += 1) {
    x += scene.joints[index].x
    y += scene.joints[index].y
  }
  result.x = x / scene.joints.length
  result.y = y / scene.joints.length
}

export function updateArm(
  scene: ArmScene,
  pointer: IKPoint,
  delta: number,
  time: number,
) {
  scene.pointer.x = pointer.x
  scene.pointer.y = pointer.y
  scene.target.x = damp(scene.target.x, pointer.x, 8.5, delta)
  scene.target.y = damp(scene.target.y, pointer.y, 8.5, delta)

  const maxReach = scene.totalLength * 0.94
  const deltaX = scene.target.x - scene.base.x
  const deltaY = scene.target.y - scene.base.y
  const targetDistance = Math.hypot(deltaX, deltaY)
  const directionX = targetDistance > 0.001 ? deltaX / targetDistance : 0
  const directionY = targetDistance > 0.001 ? deltaY / targetDistance : -1
  const solveDistance = Math.min(maxReach, targetDistance)
  scene.target.x = scene.base.x + directionX * solveDistance
  scene.target.y = scene.base.y + directionY * solveDistance
  const tip = scene.joints[scene.joints.length - 1]
  const preTip = scene.joints[scene.joints.length - 2]
  const tipAngle = Math.atan2(tip.y - preTip.y, tip.x - preTip.x)
  const recoilShake =
    Math.sin(time * 112) * scene.recoil * 3.4 + Math.sin(time * 47) * scene.recoil * 1.8
  scene.solveTarget.x =
    scene.target.x -
    Math.cos(tipAngle) * scene.recoil * 18 +
    Math.sin(tipAngle) * recoilShake
  scene.solveTarget.y =
    scene.target.y -
    Math.sin(tipAngle) * scene.recoil * 18 -
    Math.cos(tipAngle) * recoilShake

  scene.result = solveFABRIK(
    scene.joints,
    scene.solveTarget,
    scene.lengths,
    0.28,
    ARM_FABRIK_OPTIONS,
  )
  scene.recoil *= Math.exp(-8.5 * delta)
  scene.laser.life = Math.max(0, scene.laser.life - delta * 2.5)

  getArmCentroid(scene, scene.nextCentroid)
  scene.velocity.x = (scene.nextCentroid.x - scene.centroid.x) / delta
  scene.velocity.y = (scene.nextCentroid.y - scene.centroid.y) / delta
  scene.centroid.x = scene.nextCentroid.x
  scene.centroid.y = scene.nextCentroid.y
}

export function updateScorches(scene: ArmScene, time: number) {
  for (let index = 0; index < scene.scorches.length; index += 1) {
    const scorch = scene.scorches[index]
    if (!scorch.active) continue
    scorch.age = Math.max(0, time - scorch.startedAt)
    if (scorch.age >= scorch.duration) {
      scorch.active = false
      scorch.age = scorch.duration
    }
  }
}

function getSpineAnchor(scene: QuadrupedScene, leg: LegState) {
  const node = scene.spine[leg.spineIndex]
  const perpendicularX = -Math.sin(scene.heading)
  const perpendicularY = Math.cos(scene.heading)
  return {
    x: node.x + perpendicularX * leg.side * scene.bodyRadius,
    y: node.y + perpendicularY * leg.side * scene.bodyRadius,
  }
}

export function getRestFoot(scene: QuadrupedScene, leg: LegState) {
  const anchor = getSpineAnchor(scene, leg)
  const forwardX = Math.cos(scene.heading)
  const forwardY = Math.sin(scene.heading)
  const perpendicularX = -Math.sin(scene.heading)
  const perpendicularY = Math.cos(scene.heading)
  const stride = leg.front ? 8 : -7
  const sideReach = scene.bodyRadius * 1.15

  return {
    x: anchor.x + perpendicularX * leg.side * sideReach + forwardX * stride,
    y: anchor.y + perpendicularY * leg.side * sideReach + forwardY * stride,
  }
}

function startLegStep(
  scene: QuadrupedScene,
  leg: LegState,
  target: IKPoint,
  speedRatio: number,
) {
  leg.stepStart.x = leg.foot.x
  leg.stepStart.y = leg.foot.y
  leg.stepTarget.x = target.x + scene.velocity.x * 0.12
  leg.stepTarget.y = target.y + scene.velocity.y * 0.12
  leg.stepElapsed = 0
  leg.stepDuration = 0.34 - speedRatio * 0.11
  leg.stepping = true
}

function spawnGroundRipple(scene: QuadrupedScene, x: number, y: number) {
  const ripple = scene.ripples[scene.rippleCursor]
  ripple.x = x
  ripple.y = y
  ripple.life = 1
  ripple.duration = 0.72
  ripple.active = true
  ripple.seed = Math.random() * TAU
  ripple.emitted = false
  scene.rippleCursor = (scene.rippleCursor + 1) % scene.ripples.length
  scene.rippleCount += 1
}

export function updateQuadruped(
  scene: QuadrupedScene,
  pointer: IKPoint,
  delta: number,
  time: number,
) {
  scene.pointer.x = pointer.x
  scene.pointer.y = pointer.y

  const steeringX = pointer.x - scene.position.x
  const steeringY = pointer.y - scene.position.y
  const steeringDistance = Math.hypot(steeringX, steeringY)
  const arrival = smoothstep(clamp(steeringDistance / 170, 0, 1))
  const maxSpeed = 78
  const desiredSpeed = steeringDistance < 22 ? 0 : maxSpeed * (0.2 + arrival * 0.8)
  const inverseDistance = steeringDistance > 0.001 ? 1 / steeringDistance : 0
  const desiredVelocityX = steeringX * inverseDistance * desiredSpeed
  const desiredVelocityY = steeringY * inverseDistance * desiredSpeed

  scene.velocity.x = damp(
    scene.velocity.x,
    desiredVelocityX,
    steeringDistance < 24 ? 8 : 4.2,
    delta,
  )
  scene.velocity.y = damp(
    scene.velocity.y,
    desiredVelocityY,
    steeringDistance < 24 ? 8 : 4.2,
    delta,
  )
  scene.position.x = clamp(
    scene.position.x + scene.velocity.x * delta,
    88,
    Math.max(88, scene.width - 88),
  )
  scene.position.y = clamp(
    scene.position.y + scene.velocity.y * delta,
    96,
    Math.max(96, scene.height - 72),
  )

  const speed = Math.hypot(scene.velocity.x, scene.velocity.y)
  if (speed > 4) {
    const targetHeading = Math.atan2(scene.velocity.y, scene.velocity.x)
    scene.heading = angleLerp(scene.heading, targetHeading, 1 - Math.exp(-7 * delta))
  }

  scene.spine[0].x = scene.position.x
  scene.spine[0].y = scene.position.y

  for (let index = 1; index < scene.spine.length; index += 1) {
    const previous = scene.spine[index - 1]
    const node = scene.spine[index]
    const flex = Math.sin(time * 2.8 - index * 0.47) * (2.2 + Math.min(5, speed * 0.065))
    const perpendicularX = -Math.sin(scene.heading)
    const perpendicularY = Math.cos(scene.heading)
    const targetX =
      previous.x - Math.cos(scene.heading) * scene.spineSpacing + perpendicularX * flex
    const targetY =
      previous.y - Math.sin(scene.heading) * scene.spineSpacing + perpendicularY * flex
    const follow = 1 - Math.exp(-13 * delta)
    node.x += (targetX - node.x) * follow
    node.y += (targetY - node.y) * follow

    const offsetX = node.x - previous.x
    const offsetY = node.y - previous.y
    const segmentDistance = Math.hypot(offsetX, offsetY)
    if (segmentDistance > 0.001) {
      const ratio = scene.spineSpacing / segmentDistance
      node.x = previous.x + offsetX * ratio
      node.y = previous.y + offsetY * ratio
    }
  }

  const speedRatio = clamp(speed / maxSpeed, 0, 1)

  for (let index = 0; index < scene.ripples.length; index += 1) {
    const ripple = scene.ripples[index]
    if (!ripple.active) continue
    ripple.life -= delta / ripple.duration
    if (ripple.life <= 0) {
      ripple.life = 0
      ripple.active = false
    }
  }

  for (let index = 0; index < scene.legs.length; index += 1) {
    const leg = scene.legs[index]

    if (leg.stepping) {
      leg.stepElapsed += delta
      const progress = clamp(leg.stepElapsed / leg.stepDuration, 0, 1)
      const eased = smoothstep(progress)
      const lift = Math.sin(progress * Math.PI) * (12 + speedRatio * 8)
      leg.foot.x = leg.stepStart.x + (leg.stepTarget.x - leg.stepStart.x) * eased
      leg.foot.y = leg.stepStart.y + (leg.stepTarget.y - leg.stepStart.y) * eased - lift

      if (progress >= 1) {
        leg.foot.x = leg.stepTarget.x
        leg.foot.y = leg.stepTarget.y
        leg.stepping = false
        spawnGroundRipple(scene, leg.foot.x, leg.foot.y)
      }
    }
  }

  let activeGroupStepping = false
  let maximumGroupDisplacement = 0
  for (let index = 0; index < scene.legs.length; index += 1) {
    const leg = scene.legs[index]
    if (leg.group !== scene.gaitGroup) continue
    if (leg.stepping) activeGroupStepping = true
    maximumGroupDisplacement = Math.max(
      maximumGroupDisplacement,
      distanceBetween(leg.foot, getRestFoot(scene, leg)),
    )
  }

  if (scene.gaitPhase === 'stepping' && !activeGroupStepping) {
    scene.gaitPhase = 'locked'
    scene.gaitLockTimer = GAIT_LOCK_DURATION
  }

  if (scene.gaitPhase === 'locked') {
    scene.gaitLockTimer = Math.max(0, scene.gaitLockTimer - delta)
    if (scene.gaitLockTimer <= 0) {
      scene.gaitGroup = (1 - scene.gaitGroup) as 0 | 1
      scene.gaitPhase = 'idle'
    }
  }

  if (scene.gaitPhase === 'idle') {
    const stepThreshold = 9 + speedRatio * 13
    if (maximumGroupDisplacement > stepThreshold) {
      for (let index = 0; index < scene.legs.length; index += 1) {
        const leg = scene.legs[index]
        if (leg.group !== scene.gaitGroup || leg.stepping) continue
        startLegStep(scene, leg, getRestFoot(scene, leg), speedRatio)
      }
      scene.gaitPhase = 'stepping'
    }
  }

  let maximumError = 0
  let maximumIterations = 0
  for (let index = 0; index < scene.legs.length; index += 1) {
    const leg = scene.legs[index]
    const hip = getSpineAnchor(scene, leg)
    leg.joints[0].x = hip.x
    leg.joints[0].y = hip.y
    leg.joints[2].x = leg.foot.x
    leg.joints[2].y = leg.foot.y
    const legLength =
      Math.hypot(leg.joints[1].x - leg.joints[0].x, leg.joints[1].y - leg.joints[0].y) +
      Math.hypot(leg.joints[2].x - leg.joints[1].x, leg.joints[2].y - leg.joints[1].y)
    const halfLength = legLength * 0.5
    leg.lengths[0] = halfLength
    leg.lengths[1] = halfLength
    leg.result = solveFABRIK(leg.joints, leg.foot, leg.lengths, 0.24, leg.fabrikOptions)
    maximumError = Math.max(maximumError, leg.result.error)
    maximumIterations = Math.max(maximumIterations, leg.result.iterations)
  }

  scene.maxLegError = maximumError
  scene.maxLegIterations = maximumIterations
  scene.centroid.x = 0
  scene.centroid.y = 0
  for (let index = 0; index < scene.spine.length; index += 1) {
    scene.centroid.x += scene.spine[index].x
    scene.centroid.y += scene.spine[index].y
  }
  scene.centroid.x /= scene.spine.length
  scene.centroid.y /= scene.spine.length
}
