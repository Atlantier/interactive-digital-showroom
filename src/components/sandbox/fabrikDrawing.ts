import { formatTranslation } from '../../i18n/useI18n'
import { clamp, type IKPoint } from '../../utils/mathPhysics'

import {
  ARM_MAX_BEND,
  LEG_MAX_BEND,
  SPINE_NODE_COUNT,
  TAU,
  ORIGIN_POINT,
  smoothstep,
  colorAlpha,
  getRestFoot,
  type VfxPalette,
  type FabrikDrawCopy,
  type ScorchMark,
  type ArmScene,
  type LegState,
  type QuadrupedScene,
} from './fabrikModel'
function drawCrosshair(
  context: CanvasRenderingContext2D,
  point: IKPoint,
  color: string,
  radius = 10,
) {
  context.save()
  context.translate(point.x, point.y)
  context.strokeStyle = color
  context.lineWidth = 1
  context.globalAlpha = 0.8
  context.beginPath()
  context.arc(0, 0, radius, 0, TAU)
  context.moveTo(-radius - 5, 0)
  context.lineTo(radius + 5, 0)
  context.moveTo(0, -radius - 5)
  context.lineTo(0, radius + 5)
  context.stroke()
  context.fillStyle = color
  context.beginPath()
  context.arc(0, 0, 1.8, 0, TAU)
  context.fill()
  context.restore()
}

function drawArrow(
  context: CanvasRenderingContext2D,
  point: IKPoint,
  velocityX: number,
  velocityY: number,
  color: string,
) {
  const speed = Math.hypot(velocityX, velocityY)
  if (speed < 0.5) return
  const scale = Math.min(72, speed * 0.42)
  const directionX = velocityX / speed
  const directionY = velocityY / speed
  const endX = point.x + directionX * scale
  const endY = point.y + directionY * scale

  context.save()
  context.strokeStyle = color
  context.fillStyle = color
  context.lineWidth = 1.2
  context.beginPath()
  context.moveTo(point.x, point.y)
  context.lineTo(endX, endY)
  context.stroke()
  context.translate(endX, endY)
  context.rotate(Math.atan2(directionY, directionX))
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(-8, -3.5)
  context.lineTo(-8, 3.5)
  context.closePath()
  context.fill()
  context.restore()
}

function drawEnergyConduit(
  context: CanvasRenderingContext2D,
  start: IKPoint,
  end: IKPoint,
  time: number,
  phase: number,
  palette: VfxPalette,
) {
  const deltaX = end.x - start.x
  const deltaY = end.y - start.y
  const length = Math.hypot(deltaX, deltaY)
  if (length < 0.001) return
  const perpendicularX = -deltaY / length
  const perpendicularY = deltaX / length
  const samples = 10

  context.save()
  context.globalCompositeOperation = 'lighter'
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(start.x, start.y)
  for (let sample = 1; sample <= samples; sample += 1) {
    const progress = sample / samples
    const envelope = Math.sin(progress * Math.PI)
    const wave = Math.sin(progress * Math.PI * 2.4 - time * 8.5 + phase) * 1.45 * envelope
    context.lineTo(
      start.x + deltaX * progress + perpendicularX * wave,
      start.y + deltaY * progress + perpendicularY * wave,
    )
  }

  context.globalAlpha = 0.24
  context.strokeStyle = palette.primary
  context.lineWidth = 5
  context.stroke()

  context.globalAlpha = 0.94
  context.strokeStyle = palette.tertiary
  context.lineWidth = 1.35
  context.setLineDash([6, 8])
  context.lineDashOffset = -time * 86 - phase * 7
  context.stroke()

  context.globalAlpha = 0.5
  context.strokeStyle = palette.secondary
  context.lineWidth = 2.2
  context.setLineDash([2, 13])
  context.lineDashOffset = time * 42 + phase * 4
  context.stroke()
  context.restore()
}

function drawHolographicJointRings(
  context: CanvasRenderingContext2D,
  joint: IKPoint,
  radius: number,
  time: number,
  phase: number,
  palette: VfxPalette,
) {
  context.save()
  context.translate(joint.x, joint.y)
  context.globalCompositeOperation = 'lighter'

  for (let ring = 0; ring < 3; ring += 1) {
    const ringRadius = radius + 4 + ring * 3.4
    const spin = time * (ring % 2 === 0 ? 1.35 : -1.05) + phase
    const tilt = 0.22 + ring * 0.11 + Math.sin(time * 1.7 + phase + ring) * 0.08
    context.save()
    context.rotate(spin + ring * 0.62)
    context.scale(1, tilt)
    context.beginPath()
    context.arc(0, 0, ringRadius, 0, TAU)
    context.globalAlpha = (ring === 0 ? 0.58 : 0.34) + 0.09 * Math.sin(time * 4 + ring)
    context.strokeStyle = ring % 2 === 0 ? palette.primary : palette.secondary
    context.lineWidth = ring === 0 ? 1.2 : 0.75
    context.setLineDash(ring === 0 ? [7, 5] : [2, 7])
    context.lineDashOffset = -time * (21 + ring * 13)
    context.stroke()
    context.restore()
  }

  context.globalAlpha = 0.1
  context.fillStyle = palette.primary
  context.beginPath()
  context.arc(0, 0, radius + 9, 0, TAU)
  context.fill()
  context.globalAlpha = 0.24
  context.beginPath()
  context.arc(0, 0, Math.max(0.5, radius * 0.34), 0, TAU)
  context.fill()
  context.restore()
}

function drawScorchMarks(
  context: CanvasRenderingContext2D,
  scorches: ScorchMark[],
  time: number,
) {
  context.save()
  for (let index = 0; index < scorches.length; index += 1) {
    const scorch = scorches[index]
    if (!scorch.active) continue
    const lifeRatio = clamp(1 - scorch.age / scorch.duration, 0, 1)
    const heat = lifeRatio * lifeRatio
    const radius = 18 + (1 - lifeRatio) * 12
    const red = Math.round(72 + heat * 183)
    const green = Math.round(8 + heat * 76)
    const blue = Math.round(4 + heat * 20)

    context.save()
    context.translate(scorch.x, scorch.y)
    context.rotate(scorch.angle)
    context.globalCompositeOperation = 'lighter'
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, radius)
    glow.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${0.8 * lifeRatio})`)
    glow.addColorStop(
      0.24,
      `rgba(${red}, ${Math.round(green * 0.74)}, ${blue}, ${0.42 * lifeRatio})`,
    )
    glow.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`)
    context.fillStyle = glow
    context.beginPath()
    context.arc(0, 0, radius, 0, TAU)
    context.fill()

    context.globalAlpha = lifeRatio * 0.62
    context.strokeStyle = `rgb(${red} ${green} ${blue})`
    context.lineCap = 'round'
    context.lineWidth = 1.1 + heat * 2.2
    context.beginPath()
    for (let segment = 0; segment <= 7; segment += 1) {
      const progress = segment / 7
      const trailX = -progress * (22 + heat * 18)
      const trailY =
        Math.sin(scorch.seed + progress * 19 + time * 1.2) * (2.4 + progress * 4)
      if (segment === 0) context.moveTo(trailX, trailY)
      else context.lineTo(trailX, trailY)
    }
    context.stroke()

    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 0.4 * lifeRatio
    context.fillStyle = '#100705'
    context.beginPath()
    context.ellipse(0, 0, 5 + heat * 4, 3.5 + heat * 3, time * 0.05, 0, TAU)
    context.fill()
    context.restore()
  }
  context.restore()
}

function drawAngleCones(
  context: CanvasRenderingContext2D,
  joints: IKPoint[],
  maxAngle: number,
  radius: number,
  palette: VfxPalette,
) {
  context.save()
  for (let index = 1; index < joints.length - 1; index += 1) {
    const previous = joints[index - 1]
    const joint = joints[index]
    const incoming = Math.atan2(joint.y - previous.y, joint.x - previous.x)
    context.beginPath()
    context.moveTo(joint.x, joint.y)
    context.arc(joint.x, joint.y, radius, incoming - maxAngle, incoming + maxAngle)
    context.closePath()
    context.fillStyle = colorAlpha(palette.primary, 0.04)
    context.fill()
    context.strokeStyle = colorAlpha(palette.primary, 0.26)
    context.lineWidth = 0.7
    context.stroke()
  }
  context.restore()
}

export function drawArm(
  context: CanvasRenderingContext2D,
  scene: ArmScene,
  time: number,
  debug: boolean,
  palette: VfxPalette,
  copy: FabrikDrawCopy,
) {
  const { base, joints } = scene
  drawScorchMarks(context, scene.scorches, time)

  context.save()
  context.strokeStyle = colorAlpha(palette.primary, 0.11)
  context.lineWidth = 1
  context.beginPath()
  context.ellipse(base.x, base.y + 16, 76, 20, 0, 0, TAU)
  context.stroke()
  context.fillStyle = colorAlpha(palette.primary, 0.028)
  context.fill()

  context.fillStyle = '#071016'
  context.strokeStyle = '#25353c'
  context.lineWidth = 1
  context.beginPath()
  context.roundRect(base.x - 35, base.y - 13, 70, 42, 8)
  context.fill()
  context.stroke()
  context.fillStyle = '#101920'
  context.beginPath()
  context.roundRect(base.x - 25, base.y - 24, 50, 27, 6)
  context.fill()
  context.stroke()

  for (let index = 0; index < joints.length - 1; index += 1) {
    const start = joints[index]
    const end = joints[index + 1]
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.strokeStyle = 'rgba(0, 0, 0, 0.8)'
    context.lineWidth = 16
    context.stroke()

    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.strokeStyle = index < 2 ? '#788a91' : '#4c5c63'
    context.lineWidth = 10
    context.stroke()

    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.strokeStyle = '#c5d4d8'
    context.lineWidth = 5.5
    context.stroke()

    context.beginPath()
    context.moveTo(start.x - 0.8, start.y - 1.2)
    context.lineTo(end.x - 0.8, end.y - 1.2)
    context.strokeStyle = 'rgba(245, 252, 255, 0.72)'
    context.lineWidth = 1.2
    context.stroke()
    drawEnergyConduit(context, start, end, time, index * 1.37, palette)
  }

  for (let index = 0; index < joints.length; index += 1) {
    const joint = joints[index]
    const radius = index === 0 ? 13 : index === joints.length - 1 ? 8 : 10
    const gradient = context.createRadialGradient(
      joint.x - radius * 0.35,
      joint.y - radius * 0.45,
      1,
      joint.x,
      joint.y,
      radius,
    )
    gradient.addColorStop(0, '#ecf8fa')
    gradient.addColorStop(0.22, '#798a91')
    gradient.addColorStop(0.62, '#1b272d')
    gradient.addColorStop(1, '#070b0e')
    context.fillStyle = gradient
    context.strokeStyle = colorAlpha(
      index % 2 === 0 ? palette.primary : palette.secondary,
      0.52,
    )
    context.lineWidth = 1
    context.beginPath()
    context.arc(joint.x, joint.y, radius, 0, TAU)
    context.fill()
    context.stroke()
    context.fillStyle = index % 2 === 0 ? palette.primary : palette.secondary
    context.beginPath()
    context.arc(joint.x, joint.y, 1.6, 0, TAU)
    context.fill()
    drawHolographicJointRings(context, joint, radius, time, index * 0.83, palette)
  }

  const endpoint = joints[joints.length - 1]
  const previousPoint = joints[joints.length - 2]
  const tipAngle = Math.atan2(endpoint.y - previousPoint.y, endpoint.x - previousPoint.x)
  context.save()
  context.translate(endpoint.x, endpoint.y)
  context.rotate(tipAngle)
  context.strokeStyle = '#c9d9dc'
  context.lineCap = 'round'
  context.lineWidth = 3
  context.beginPath()
  context.moveTo(1, 0)
  context.lineTo(16, -8)
  context.lineTo(23, -4)
  context.moveTo(1, 0)
  context.lineTo(16, 8)
  context.lineTo(23, 4)
  context.stroke()
  context.strokeStyle = colorAlpha(palette.primary, 0.52)
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(17, -5)
  context.lineTo(20, 0)
  context.lineTo(17, 5)
  context.stroke()
  context.restore()

  if (scene.laser.life > 0) {
    const alpha = smoothstep(scene.laser.life)
    context.save()
    context.globalCompositeOperation = 'screen'
    context.lineCap = 'round'
    context.strokeStyle = colorAlpha(palette.secondary, alpha * 0.3)
    context.lineWidth = 18
    context.shadowBlur = 34 * alpha
    context.shadowColor = palette.secondary
    context.beginPath()
    context.moveTo(scene.laser.startX, scene.laser.startY)
    context.lineTo(scene.laser.endX, scene.laser.endY)
    context.stroke()

    const beamX = scene.laser.endX - scene.laser.startX
    const beamY = scene.laser.endY - scene.laser.startY
    const beamLength = Math.max(1, Math.hypot(beamX, beamY))
    const beamNormalX = -beamY / beamLength
    const beamNormalY = beamX / beamLength
    for (let filament = 0; filament < 2; filament += 1) {
      context.beginPath()
      for (let segment = 0; segment <= 15; segment += 1) {
        const progress = segment / 15
        const envelope = Math.sin(progress * Math.PI)
        const offset =
          Math.sin(progress * 43 + time * (28 + filament * 11) + filament * 4.7) *
          (1.8 + filament * 1.2) *
          envelope
        const pointX = scene.laser.startX + beamX * progress + beamNormalX * offset
        const pointY = scene.laser.startY + beamY * progress + beamNormalY * offset
        if (segment === 0) context.moveTo(pointX, pointY)
        else context.lineTo(pointX, pointY)
      }
      context.strokeStyle =
        filament === 0
          ? colorAlpha(palette.primary, alpha * 0.7)
          : colorAlpha(palette.secondary, alpha * 0.62)
      context.lineWidth = 0.75 + filament * 0.45
      context.shadowBlur = 8 * alpha
      context.stroke()
    }

    context.beginPath()
    context.moveTo(scene.laser.startX, scene.laser.startY)
    context.lineTo(scene.laser.endX, scene.laser.endY)
    context.strokeStyle = colorAlpha(palette.secondary, alpha * 0.62)
    context.lineWidth = 7
    context.shadowBlur = 22 * alpha
    context.shadowColor = palette.primary
    context.stroke()

    context.strokeStyle = colorAlpha(palette.tertiary, alpha * 0.42)
    context.lineWidth = 3.8
    context.shadowBlur = 10 * alpha
    context.stroke()

    context.strokeStyle = `rgba(255, 255, 255, ${alpha})`
    context.lineWidth = 1.8
    context.shadowBlur = 10 * alpha
    context.stroke()

    context.globalAlpha = alpha * 0.62
    context.strokeStyle = '#ffffff'
    context.lineWidth = 0.65
    context.shadowBlur = 0
    context.stroke()
    context.restore()

    drawCrosshair(
      context,
      {
        x: scene.laser.endX,
        y: scene.laser.endY,
      },
      palette.tertiary,
      8 + alpha * 5,
    )
  }

  if (debug) {
    drawAngleCones(context, joints, ARM_MAX_BEND, 28, palette)
    drawCrosshair(context, scene.target, palette.secondary, 11)
    drawArrow(
      context,
      scene.centroid,
      scene.velocity.x,
      scene.velocity.y,
      palette.primary,
    )

    for (let index = 0; index < joints.length; index += 1) {
      const joint = joints[index]
      context.fillStyle = 'rgba(230, 245, 247, 0.5)'
      context.font = '8px "JetBrains Mono Variable", monospace'
      context.fillText(
        formatTranslation(copy.joint, { index }),
        joint.x + 13,
        joint.y - 9,
      )
    }

    context.fillStyle = palette.primary
    context.font = '9px "JetBrains Mono Variable", monospace'
    context.fillText(
      formatTranslation(copy.error, {
        error: scene.result.error.toFixed(2),
      }),
      22,
      118,
    )
    context.fillStyle = 'rgba(230, 245, 247, 0.42)'
    context.fillText(
      formatTranslation(copy.iterations, {
        current: scene.result.iterations,
        max: 12,
      }),
      22,
      133,
    )
  }

  context.fillStyle = 'rgba(230, 245, 247, 0.36)'
  context.font = '8px "JetBrains Mono Variable", monospace'
  context.fillText(
    formatTranslation(copy.armState, {
      state: Math.sin(time * 1.4) > 0 ? copy.tracking : copy.locked,
    }),
    base.x - 34,
    base.y + 48,
  )
  context.restore()
}

function drawSpine(
  context: CanvasRenderingContext2D,
  spine: IKPoint[],
  bodyRadius: number,
  time: number,
  palette: VfxPalette,
) {
  context.save()
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(spine[0].x, spine[0].y)

  for (let index = 1; index < spine.length - 1; index += 1) {
    const point = spine[index]
    const next = spine[index + 1]
    context.quadraticCurveTo(
      point.x,
      point.y,
      (point.x + next.x) * 0.5,
      (point.y + next.y) * 0.5,
    )
  }

  const tail = spine[spine.length - 1]
  context.lineTo(tail.x, tail.y)
  context.strokeStyle = 'rgba(0, 0, 0, 0.9)'
  context.lineWidth = bodyRadius * 2 + 9
  context.stroke()
  context.strokeStyle = '#586970'
  context.lineWidth = bodyRadius * 2 + 2
  context.stroke()
  context.strokeStyle = '#111a1f'
  context.lineWidth = bodyRadius * 1.55
  context.stroke()

  context.globalCompositeOperation = 'lighter'
  context.globalAlpha = 0.64
  context.strokeStyle = palette.primary
  context.lineWidth = 1.2
  context.setLineDash([7, 12])
  context.lineDashOffset = -time * 78
  context.stroke()
  context.globalAlpha = 0.28
  context.strokeStyle = palette.secondary
  context.lineWidth = 3.5
  context.setLineDash([2, 18])
  context.lineDashOffset = time * 42
  context.stroke()
  context.restore()
}

function drawLeg(
  context: CanvasRenderingContext2D,
  leg: LegState,
  time: number,
  palette: VfxPalette,
) {
  const joints = leg.joints
  context.save()
  context.lineCap = 'round'

  for (let index = 0; index < joints.length - 1; index += 1) {
    const start = joints[index]
    const end = joints[index + 1]
    context.beginPath()
    context.moveTo(start.x, start.y)
    context.lineTo(end.x, end.y)
    context.strokeStyle = '#020405'
    context.lineWidth = 8
    context.stroke()
    context.strokeStyle = index === 0 ? '#7a8b90' : '#53646a'
    context.lineWidth = 4.5
    context.stroke()
    context.strokeStyle = 'rgba(221, 238, 240, 0.72)'
    context.lineWidth = 1
    context.stroke()
    drawEnergyConduit(context, start, end, time, index * 1.9, palette)
  }

  for (let index = 0; index < joints.length; index += 1) {
    const joint = joints[index]
    context.fillStyle = '#091116'
    context.strokeStyle =
      index === 1
        ? colorAlpha(palette.primary, 0.45 + Math.sin(time * 3) * 0.12)
        : '#87989d'
    context.lineWidth = 1
    context.beginPath()
    context.arc(joint.x, joint.y, index === 0 ? 5 : 3.5, 0, TAU)
    context.fill()
    context.stroke()
    drawHolographicJointRings(
      context,
      joint,
      index === 0 ? 6 : 4.5,
      time + leg.group * 0.4,
      index * 0.73,
      palette,
    )
  }

  const foot = joints[joints.length - 1]
  context.fillStyle = leg.stepping ? palette.primary : '#9eacb0'
  context.shadowBlur = leg.stepping ? 9 : 0
  context.shadowColor = palette.primary
  context.beginPath()
  context.ellipse(foot.x, foot.y, 5.2, 2.4, 0, 0, TAU)
  context.fill()
  context.restore()
}

function traceHexagon(context: CanvasRenderingContext2D, radius: number) {
  context.beginPath()
  for (let side = 0; side < 6; side += 1) {
    const angle = -Math.PI / 2 + (side / 6) * TAU
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (side === 0) context.moveTo(x, y)
    else context.lineTo(x, y)
  }
  context.closePath()
}

function drawGroundRipples(
  context: CanvasRenderingContext2D,
  scene: QuadrupedScene,
  palette: VfxPalette,
) {
  context.save()
  context.globalCompositeOperation = 'lighter'

  for (let index = 0; index < scene.ripples.length; index += 1) {
    const ripple = scene.ripples[index]
    if (!ripple.active) continue
    const progress = 1 - ripple.life
    const alpha = Math.pow(ripple.life, 1.3)

    context.save()
    context.translate(ripple.x, ripple.y + 2)
    context.scale(1, 0.55)
    context.rotate(ripple.seed * 0.07 + progress * (0.12 + (ripple.seed % 1) * 0.08))

    for (let ring = 0; ring < 2; ring += 1) {
      const ringProgress = clamp(progress * 1.22 - ring * 0.16, 0, 1)
      if (ringProgress <= 0) continue
      const radius = 10 + ringProgress * 64 - ring * 7
      const ringAlpha = Math.pow(1 - ringProgress, 1.45) * alpha * (ring === 0 ? 1 : 0.72)

      traceHexagon(context, radius)
      context.fillStyle =
        ring === 0
          ? colorAlpha(palette.primary, ringAlpha * 0.08)
          : colorAlpha(palette.secondary, ringAlpha * 0.06)
      context.fill()
      context.strokeStyle =
        ring === 0
          ? colorAlpha(palette.tertiary, ringAlpha)
          : colorAlpha(palette.secondary, ringAlpha * 0.86)
      context.lineWidth = (ring === 0 ? 2.1 : 1.25) + alpha * 1.1
      context.shadowBlur = 18 * ringAlpha
      context.shadowColor = ring === 0 ? palette.primary : palette.secondary
      context.stroke()
    }

    const gridRadius = 10 + progress * 64
    context.shadowBlur = 11 * alpha
    context.shadowColor = palette.primary
    context.strokeStyle = colorAlpha(palette.primary, alpha * 0.34)
    context.lineWidth = 0.72
    context.beginPath()
    for (let spoke = 0; spoke < 6; spoke += 1) {
      const angle = -Math.PI / 2 + (spoke / 6) * TAU
      context.moveTo(
        Math.cos(angle) * gridRadius * 0.22,
        Math.sin(angle) * gridRadius * 0.22,
      )
      context.lineTo(Math.cos(angle) * gridRadius, Math.sin(angle) * gridRadius)
    }
    context.stroke()

    const innerRadius = Math.max(2, gridRadius * 0.57)
    traceHexagon(context, innerRadius)
    context.setLineDash([4, 5])
    context.lineDashOffset = -progress * 34
    context.strokeStyle = colorAlpha(palette.tertiary, alpha * 0.55)
    context.stroke()
    context.setLineDash([])

    context.fillStyle = colorAlpha(palette.tertiary, alpha * 0.78)
    for (let node = 0; node < 6; node += 1) {
      const angle = -Math.PI / 2 + (node / 6) * TAU
      context.beginPath()
      context.arc(
        Math.cos(angle) * gridRadius,
        Math.sin(angle) * gridRadius,
        1.35 + alpha * 1.2,
        0,
        TAU,
      )
      context.fill()
    }
    context.restore()
  }

  context.restore()
}

export function drawQuadruped(
  context: CanvasRenderingContext2D,
  scene: QuadrupedScene,
  time: number,
  debug: boolean,
  palette: VfxPalette,
  copy: FabrikDrawCopy,
) {
  drawGroundRipples(context, scene, palette)
  drawSpine(context, scene.spine, scene.bodyRadius, time, palette)

  for (let index = 0; index < scene.legs.length; index += 1) {
    drawLeg(context, scene.legs[index], time + index, palette)
  }

  context.save()
  for (let index = 1; index < scene.spine.length - 1; index += 2) {
    const point = scene.spine[index]
    const previous = scene.spine[index - 1]
    const angle = Math.atan2(point.y - previous.y, point.x - previous.x)
    context.save()
    context.translate(point.x, point.y)
    context.rotate(angle)
    context.fillStyle = '#0a1116'
    context.strokeStyle = colorAlpha(
      index % 3 === 0 ? palette.primary : palette.secondary,
      0.3,
    )
    context.lineWidth = 0.8
    context.beginPath()
    context.roundRect(-5, -scene.bodyRadius * 0.7, 10, scene.bodyRadius * 1.4, 3)
    context.fill()
    context.stroke()
    drawHolographicJointRings(
      context,
      ORIGIN_POINT,
      scene.bodyRadius * 0.44,
      time,
      index * 0.51,
      palette,
    )
    context.restore()
  }

  const head = scene.spine[0]
  const headScale = clamp(scene.bodyRadius / 20, 0.72, 1.55)
  context.save()
  context.translate(head.x, head.y)
  context.rotate(scene.heading)
  context.scale(headScale, headScale)
  context.fillStyle = '#0a1217'
  context.strokeStyle = '#99abb0'
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(20, 0)
  context.lineTo(8, -13)
  context.lineTo(-8, -10)
  context.lineTo(-9, 10)
  context.lineTo(8, 13)
  context.closePath()
  context.fill()
  context.stroke()
  const eyeGlow = 0.58 + Math.sin(time * 3.2) * 0.16
  context.fillStyle = colorAlpha(palette.primary, eyeGlow)
  context.shadowBlur = 10
  context.shadowColor = palette.primary
  context.beginPath()
  context.arc(8, 0, 2.4, 0, TAU)
  context.fill()
  context.restore()

  const tail = scene.spine[scene.spine.length - 1]
  context.save()
  context.strokeStyle = colorAlpha(palette.primary, 0.52)
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(tail.x, tail.y)
  context.lineTo(
    tail.x - Math.cos(scene.heading) * 18,
    tail.y - Math.sin(scene.heading) * 18 + Math.sin(time * 2.1) * 5,
  )
  context.stroke()
  context.restore()

  if (debug) {
    for (let index = 0; index < scene.legs.length; index += 1) {
      const leg = scene.legs[index]
      const rest = getRestFoot(scene, leg)
      drawAngleCones(context, leg.joints, LEG_MAX_BEND, 18, palette)
      drawCrosshair(context, rest, palette.secondary, 8)
      context.save()
      context.strokeStyle = leg.stepping
        ? colorAlpha(palette.primary, 0.58)
        : colorAlpha(palette.primary, 0.2)
      context.setLineDash([3, 4])
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(leg.joints[0].x, leg.joints[0].y)
      context.lineTo(rest.x, rest.y)
      context.stroke()
      context.restore()
    }

    drawArrow(
      context,
      scene.centroid,
      scene.velocity.x,
      scene.velocity.y,
      palette.primary,
    )
    drawCrosshair(context, scene.pointer, palette.primary, 7)

    context.fillStyle = palette.primary
    context.font = '9px "JetBrains Mono Variable", monospace'
    context.fillText(
      formatTranslation(copy.legError, {
        error: scene.maxLegError.toFixed(2),
      }),
      22,
      118,
    )
    context.fillStyle = 'rgba(230, 245, 247, 0.42)'
    context.fillText(
      formatTranslation(copy.legIterations, {
        current: scene.maxLegIterations,
        max: 9,
      }),
      22,
      133,
    )
    context.fillStyle = 'rgba(230, 245, 247, 0.34)'
    context.fillText(
      formatTranslation(copy.gait, {
        spine: SPINE_NODE_COUNT,
        group: scene.gaitGroup === 0 ? 'A' : 'B',
        phase: copy.gaitStates[scene.gaitPhase],
      }),
      22,
      148,
    )
  }
}
