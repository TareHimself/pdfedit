import { describe, expect, it } from 'vitest'
import { boundingRect, resizeByHandle, resizeKeepingAspect, snapMove, snapPoint, snapResize, type SnapOptions } from './snap'

const page = { widthPt: 600, heightPt: 800 }
const target = { xPt: 100, yPt: 200, widthPt: 100, heightPt: 40 }
const options: SnapOptions = { page, targets: [target], thresholdPt: 5, marginPt: 36 }

describe('snapMove', () => {
  it('snaps left edge to a target left edge and reports the guide', () => {
    const result = snapMove({ xPt: 103, yPt: 500, widthPt: 50, heightPt: 20 }, options)
    expect(result.rect.xPt).toBe(100)
    expect(result.guides.xPt).toContain(100)
    expect(result.rect.yPt).toBe(500)
    expect(result.guides.yPt).toEqual([])
  })

  it('snaps centre to the page centre', () => {
    const result = snapMove({ xPt: 276, yPt: 500, widthPt: 50, heightPt: 20 }, options)
    expect(result.rect.xPt + 25).toBe(300)
    expect(result.guides.xPt).toContain(300)
  })

  it('snaps right edge to the right margin', () => {
    const result = snapMove({ xPt: 510, yPt: 500, widthPt: 50, heightPt: 20 }, options)
    expect(result.rect.xPt + 50).toBe(564)
  })

  it('snaps both axes independently and shows multiple matching guides', () => {
    const result = snapMove({ xPt: 98, yPt: 198, widthPt: 100, heightPt: 40 }, options)
    expect(result.rect).toEqual({ xPt: 100, yPt: 200, widthPt: 100, heightPt: 40 })
    expect(result.guides.xPt).toEqual(expect.arrayContaining([100, 150, 200]))
    expect(result.guides.yPt).toEqual(expect.arrayContaining([200, 220, 240]))
  })

  it('does nothing outside the threshold', () => {
    const rect = { xPt: 140, yPt: 500, widthPt: 50, heightPt: 20 }
    const result = snapMove(rect, options)
    expect(result.rect).toEqual(rect)
    expect(result.guides).toEqual({ xPt: [], yPt: [] })
  })

  it('does nothing when disabled', () => {
    const rect = { xPt: 101, yPt: 201, widthPt: 50, heightPt: 20 }
    expect(snapMove(rect, { ...options, disabled: true }).rect).toEqual(rect)
  })

  it('uses snap rects supplied as targets', () => {
    const extra = { xPt: 400, yPt: 600, widthPt: 80, heightPt: 24 }
    const result = snapMove(
      { xPt: 50, yPt: 603, widthPt: 60, heightPt: 24 },
      { ...options, targets: [extra] }
    )
    expect(result.rect.yPt).toBe(600)
  })
})

describe('snapResize', () => {
  it('moves only the dragged edge', () => {
    const result = snapResize({ xPt: 50, yPt: 300, widthPt: 52, heightPt: 20 }, 'e', options)
    expect(result.rect).toEqual({ xPt: 50, yPt: 300, widthPt: 50, heightPt: 20 })
    expect(result.guides.xPt).toContain(100)
  })

  it('keeps the opposite edge fixed when snapping the west edge', () => {
    const result = snapResize({ xPt: 297, yPt: 300, widthPt: 103, heightPt: 20 }, 'w', options)
    expect(result.rect.xPt).toBe(300)
    expect(result.rect.xPt + result.rect.widthPt).toBe(400)
  })

  it('snaps both edges for a corner handle', () => {
    const result = snapResize({ xPt: 300, yPt: 300, widthPt: 98, heightPt: 18 }, 'se', {
      ...options,
      targets: [{ xPt: 0, yPt: 0, widthPt: 400, heightPt: 320 }]
    })
    expect(result.rect.widthPt).toBe(100)
    expect(result.rect.heightPt).toBe(20)
  })
})

describe('snapPoint', () => {
  it('snaps a point to lines', () => {
    const result = snapPoint({ xPt: 202, yPt: 100 }, options)
    expect(result.xPt).toBe(200)
    expect(result.yPt).toBe(100)
  })
})

describe('resizeByHandle', () => {
  const start = { xPt: 10, yPt: 10, widthPt: 100, heightPt: 50 }

  it('resizes from the south east', () => {
    expect(resizeByHandle(start, 'se', 20, 10, 8)).toEqual({ xPt: 10, yPt: 10, widthPt: 120, heightPt: 60 })
  })

  it('resizes from the north west keeping the far corner', () => {
    expect(resizeByHandle(start, 'nw', 20, 10, 8)).toEqual({ xPt: 30, yPt: 20, widthPt: 80, heightPt: 40 })
  })

  it('enforces a minimum size without flipping', () => {
    const rect = resizeByHandle(start, 'w', 500, 0, 8)
    expect(rect.widthPt).toBe(8)
    expect(rect.xPt + rect.widthPt).toBe(110)
  })
})

describe('boundingRect', () => {
  it('covers all rects', () => {
    expect(
      boundingRect([
        { xPt: 0, yPt: 10, widthPt: 10, heightPt: 10 },
        { xPt: 20, yPt: 0, widthPt: 10, heightPt: 5 }
      ])
    ).toEqual({ xPt: 0, yPt: 0, widthPt: 30, heightPt: 20 })
  })
})

describe('resizeKeepingAspect', () => {
  const image = { xPt: 100, yPt: 100, widthPt: 200, heightPt: 100 }

  it('keeps the ratio and anchors the opposite corner when dragging se', () => {
    const rect = resizeKeepingAspect(image, 'se', 40, 5, 8)
    expect(rect.widthPt / rect.heightPt).toBeCloseTo(2)
    expect(rect.widthPt).toBeCloseTo(240)
    expect(rect.xPt).toBe(100)
    expect(rect.yPt).toBe(100)
  })

  it('anchors the bottom right corner when dragging nw', () => {
    const rect = resizeKeepingAspect(image, 'nw', -40, -10, 8)
    expect(rect.xPt + rect.widthPt).toBeCloseTo(300)
    expect(rect.yPt + rect.heightPt).toBeCloseTo(200)
    expect(rect.widthPt / rect.heightPt).toBeCloseTo(2)
  })

  it('never shrinks below the minimum size', () => {
    const rect = resizeKeepingAspect(image, 'se', -500, -500, 8)
    expect(rect.heightPt).toBeGreaterThanOrEqual(8)
    expect(rect.widthPt / rect.heightPt).toBeCloseTo(2)
  })
})
