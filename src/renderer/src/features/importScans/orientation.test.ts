import { describe, expect, it } from 'vitest'
import {
  drawMatrix,
  flipHorizontally,
  flipVertically,
  isChanged,
  ORIGINAL,
  orientationLabel,
  orientedSize,
  rotate,
  type Orientation
} from './orientation'

function mapPoint(orientation: Orientation, x: number, y: number): [number, number] {
  const [a, b, c, d] = drawMatrix(orientation)
  return [a * x + c * y + 0, b * x + d * y + 0]
}

describe('rotate', () => {
  it('turns right and left in quarter steps', () => {
    expect(rotate(ORIGINAL, 1).turns).toBe(1)
    expect(rotate(ORIGINAL, -1).turns).toBe(3)
    expect(rotate(rotate(ORIGINAL, 1), 1).turns).toBe(2)
  })

  it('returns to the original after four turns', () => {
    let state = ORIGINAL
    for (let step = 0; step < 4; step += 1) state = rotate(state, 1)
    expect(state).toEqual(ORIGINAL)
  })
})

describe('flips', () => {
  it('are their own inverse', () => {
    for (const mirrored of [false, true]) {
      for (const turns of [0, 1, 2, 3] as const) {
        const state = { mirrored, turns }
        expect(flipHorizontally(flipHorizontally(state))).toEqual(state)
        expect(flipVertically(flipVertically(state))).toEqual(state)
      }
    }
  })

  it('make a half turn when combined', () => {
    expect(flipVertically(flipHorizontally(ORIGINAL))).toEqual({ mirrored: false, turns: 2 })
  })

  it('mirror the displayed result horizontally after any rotation', () => {
    for (const mirrored of [false, true]) {
      for (const turns of [0, 1, 2, 3] as const) {
        const before = { mirrored, turns }
        const [shownX, shownY] = mapPoint(before, 3, 1)
        expect(mapPoint(flipHorizontally(before), 3, 1)).toEqual([-shownX + 0, shownY])
      }
    }
  })

  it('mirror the displayed result vertically after any rotation', () => {
    for (const mirrored of [false, true]) {
      for (const turns of [0, 1, 2, 3] as const) {
        const before = { mirrored, turns }
        const [shownX, shownY] = mapPoint(before, 3, 1)
        expect(mapPoint(flipVertically(before), 3, 1)).toEqual([shownX, -shownY + 0])
      }
    }
  })
})

describe('drawMatrix', () => {
  it('is the identity for the original orientation', () => {
    expect(drawMatrix(ORIGINAL)).toEqual([1, 0, 0, 1])
  })

  it('sends the right edge to the bottom when turned right', () => {
    expect(mapPoint({ mirrored: false, turns: 1 }, 1, 0)).toEqual([0, 1])
  })

  it('sends the right edge to the left when mirrored', () => {
    expect(mapPoint({ mirrored: true, turns: 0 }, 1, 0)).toEqual([-1, 0])
  })
})

describe('orientedSize', () => {
  it('swaps the sides for odd turns only', () => {
    expect(orientedSize(300, 400, { mirrored: false, turns: 1 })).toEqual({ width: 400, height: 300 })
    expect(orientedSize(300, 400, { mirrored: true, turns: 3 })).toEqual({ width: 400, height: 300 })
    expect(orientedSize(300, 400, { mirrored: true, turns: 2 })).toEqual({ width: 300, height: 400 })
  })
})

describe('orientationLabel and isChanged', () => {
  it('has no label for the original', () => {
    expect(orientationLabel(ORIGINAL)).toBeNull()
    expect(isChanged(ORIGINAL)).toBe(false)
  })

  it('describes each state', () => {
    expect(orientationLabel({ mirrored: false, turns: 1 })).toBe('Rotated right')
    expect(orientationLabel({ mirrored: false, turns: 3 })).toBe('Rotated left')
    expect(orientationLabel({ mirrored: false, turns: 2 })).toBe('Upside down')
    expect(orientationLabel(flipHorizontally(ORIGINAL))).toBe('Flipped')
    expect(orientationLabel(flipVertically(ORIGINAL))).toBe('Flipped')
    expect(orientationLabel({ mirrored: true, turns: 1 })).toBe('Flipped, rotated right')
    expect(orientationLabel({ mirrored: true, turns: 3 })).toBe('Flipped, rotated left')
  })

  it('flags every non-original state as changed', () => {
    expect(isChanged({ mirrored: false, turns: 2 })).toBe(true)
    expect(isChanged({ mirrored: true, turns: 0 })).toBe(true)
  })
})
