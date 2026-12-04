import { describe, expect, it } from 'vitest'
import {
  createScene,
  updateArm,
  updateQuadruped,
} from '../../src/components/sandbox/fabrikModel'
import { createSandboxWorld } from '../../src/components/sandbox/verletModel'

describe('extracted physical scene models', () => {
  it('keeps the arm root fixed and all segment lengths under moving targets', () => {
    const scene = createScene('arm', { width: 900, height: 560 }, { x: 600, y: 200 })
    if (scene.kind !== 'arm') throw new Error('Expected arm')
    const base = { ...scene.base }
    for (let frame = 0; frame < 240; frame += 1) {
      updateArm(
        scene,
        {
          x: 450 + Math.sin(frame / 30) * 500,
          y: 160 + Math.cos(frame / 20) * 130,
        },
        1 / 60,
        frame / 60,
      )
      expect(scene.joints[0]).toEqual(base)
      for (let joint = 1; joint < scene.joints.length; joint += 1) {
        const previous = scene.joints[joint - 1],
          current = scene.joints[joint]
        expect(Math.hypot(current.x - previous.x, current.y - previous.y)).toBeCloseTo(
          scene.lengths[joint - 1],
          4,
        )
      }
      expect(Number.isFinite(scene.velocity.x)).toBe(true)
    }
  })
  it('keeps quadruped legs finite and within solver iterations after steering changes', () => {
    const scene = createScene(
      'quadruped',
      { width: 900, height: 560 },
      { x: 600, y: 200 },
    )
    if (scene.kind !== 'quadruped') throw new Error('Expected quadruped')
    for (let frame = 0; frame < 360; frame += 1) {
      updateQuadruped(scene, { x: frame < 180 ? 750 : 150, y: 250 }, 1 / 60, frame / 60)
      expect(scene.maxLegIterations).toBeLessThanOrEqual(12)
      for (const leg of scene.legs)
        for (const joint of leg.joints) {
          expect(Number.isFinite(joint.x) && Number.isFinite(joint.y)).toBe(true)
        }
    }
  })
  it.each([320, 900, 1440])(
    'creates independent anchored lanyards at width %i',
    (width) => {
      const world = createSandboxWorld(width, 580)
      expect(world.lanyards).toHaveLength(4)
      for (const lanyard of world.lanyards) {
        expect(lanyard.points[0].pinned).toBe(true)
        expect(lanyard.points.slice(1).every((point) => !point.pinned)).toBe(true)
        expect(lanyard.constraints).toHaveLength(lanyard.points.length - 1)
      }
      world.lanyards[0].points[1].x += 80
      expect(world.lanyards[1].points[1].x).not.toBe(world.lanyards[0].points[1].x)
      expect(
        world.badges.every((badge) => badge.centerX > 0 && badge.centerX < width),
      ).toBe(true)
    },
  )
})
