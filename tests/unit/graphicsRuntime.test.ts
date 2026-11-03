import { describe, expect, it } from 'vitest'
import { parseGraphicsRuntimeSnapshot } from '../../src/utils/graphicsRuntime'

describe('graphics runtime fallback state', () => {
  it('defaults to WebGL enabled when storage is empty or malformed', () => {
    expect(parseGraphicsRuntimeSnapshot(null)).toEqual({
      disabled: false,
      reason: null,
    })
    expect(parseGraphicsRuntimeSnapshot('{')).toEqual({
      disabled: false,
      reason: null,
    })
    expect(
      parseGraphicsRuntimeSnapshot('{"disabled":false}'),
    ).toEqual({
      disabled: false,
      reason: null,
    })
  })

  it('restores known fallback reasons', () => {
    expect(
      parseGraphicsRuntimeSnapshot(
        '{"disabled":true,"reason":"context-loss"}',
      ),
    ).toEqual({
      disabled: true,
      reason: 'context-loss',
    })
  })

  it('normalizes unknown fallback reasons to manual mode', () => {
    expect(
      parseGraphicsRuntimeSnapshot(
        '{"disabled":true,"reason":"unexpected"}',
      ),
    ).toEqual({
      disabled: true,
      reason: 'manual',
    })
  })
})
