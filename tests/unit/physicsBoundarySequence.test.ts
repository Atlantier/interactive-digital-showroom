import { describe, expect, it } from 'vitest'
import {
  createScene,
  FABRIK_MAX_STEP,
  updateArm,
  updateQuadruped,
} from '../../src/components/sandbox/fabrikModel'
import {
  createSandboxWorld,
  SOLVER_ITERATIONS,
  updateAttachedBadge,
  VERLET_MAX_STEP,
  WIND_AMPLITUDE,
} from '../../src/components/sandbox/verletModel'
import {
  constrainVerletPoints,
  integrateVerlet,
  measureMaxConstraintStrain,
  physicsFrameDelta,
  relaxConstraints,
  type IKPoint,
} from '../../src/utils/mathPhysics'

function makeFrameSequence(seed: number) {
  let state = seed
  const random = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 2 ** 32
  }
  return Array.from({ length: 360 }, (_, frame) => ({
    elapsedMs: frame % 41 === 0 ? 1_500 : 16 + random() * 110,
    target: { x: -900 + random() * 2_700, y: -400 + random() * 1_300 },
    wind: 0.5 + random() * 0.5,
  }))
}

function segmentError(joints: IKPoint[], lengths: readonly number[]) {
  let maximum = 0
  for (let i = 0; i < lengths.length; i++) {
    const a = joints[i]
    const b = joints[i + 1]
    maximum = Math.max(maximum, Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - lengths[i]))
  }
  return maximum
}

function record(name: string, timings: number[], errors: Record<string, number>) {
  if (process.env.SHOWROOM_PHYSICS_METRICS !== '1') return
  const sorted = [...timings].sort((a, b) => a - b)
  console.info(JSON.stringify({
    solver: name,
    frames: timings.length,
    p50Ms: sorted[Math.floor(sorted.length * 0.5)],
    p95Ms: sorted[Math.floor(sorted.length * 0.95)],
    ...errors,
  }))
}

describe('seeded low-frame-rate physics boundaries', () => {
  it('keeps both FABRIK modes finite through far targets and long frame gaps', () => {
    const size = { width: 900, height: 560 }
    const arm = createScene('arm', size, { x: 550, y: 160 })
    const quadruped = createScene('quadruped', size, { x: 650, y: 210 })
    if (arm.kind !== 'arm' || quadruped.kind !== 'quadruped') throw new Error('Wrong scene modes')
    const anchor = { ...arm.base }
    let time = 0
    let maxArmSegmentError = 0
    let maxArmTargetError = 0
    let maxLegTargetError = 0
    const timings: number[] = []
    for (const frame of makeFrameSequence(70_849)) {
      const delta = Math.min(physicsFrameDelta(frame.elapsedMs), FABRIK_MAX_STEP)
      time += delta
      const start = performance.now()
      updateArm(arm, frame.target, delta, time)
      updateQuadruped(quadruped, frame.target, delta, time)
      timings.push(performance.now() - start)
      maxArmSegmentError = Math.max(maxArmSegmentError, segmentError(arm.joints, arm.lengths))
      maxArmTargetError = Math.max(maxArmTargetError, arm.result.error)
      maxLegTargetError = Math.max(maxLegTargetError, quadruped.maxLegError)
      expect(arm.joints[0]).toEqual(anchor)
      expect(Number.isFinite(arm.velocity.x) && Number.isFinite(arm.velocity.y)).toBe(true)
      expect(quadruped.maxLegIterations).toBeLessThanOrEqual(12)
      for (const leg of quadruped.legs) {
        for (const joint of leg.joints) expect(Number.isFinite(joint.x) && Number.isFinite(joint.y)).toBe(true)
      }
    }
    expect(maxArmSegmentError).toBeLessThan(0.0001)
    expect(maxArmTargetError).toBeLessThan(arm.totalLength)
    expect(Number.isFinite(maxLegTargetError)).toBe(true)
    record('FABRIK arm and quadruped', timings, {
      maxArmSegmentErrorPx: maxArmSegmentError,
      maxArmTargetErrorPx: maxArmTargetError,
      maxLegTargetErrorPx: maxLegTargetError,
    })
  })

  it('keeps Verlet lanyard anchors and constraint strain bounded after frame gaps', () => {
    const world = createSandboxWorld(900, 560)
    const anchors = world.lanyards.map(({ points }) => ({ ...points[0] }))
    const timings: number[] = []
    let maxStrain = 0
    for (const frame of makeFrameSequence(41_701)) {
      const delta = Math.min(physicsFrameDelta(frame.elapsedMs), VERLET_MAX_STEP)
      world.time += delta
      const start = performance.now()
      for (const [index, lanyard] of world.lanyards.entries()) {
        integrateVerlet(lanyard.points, delta, 950, world.time, WIND_AMPLITUDE * frame.wind)
        relaxConstraints(lanyard.points, lanyard.constraints, SOLVER_ITERATIONS)
        constrainVerletPoints(lanyard.points, world.width, world.floorY)
        updateAttachedBadge(world.badges[index], lanyard, delta)
      }
      timings.push(performance.now() - start)
      for (const [index, lanyard] of world.lanyards.entries()) {
        expect(lanyard.points[0]).toEqual(anchors[index])
        for (const point of lanyard.points) {
          expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true)
          expect(point.y).toBeLessThanOrEqual(world.floorY)
        }
        maxStrain = Math.max(maxStrain, measureMaxConstraintStrain(lanyard.points, lanyard.constraints))
      }
    }
    expect(maxStrain).toBeLessThan(0.5)
    record('Verlet integration and constraints', timings, { maxRelativeConstraintStrain: maxStrain })
  })
})
