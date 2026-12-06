import { describe, expect, it } from 'vitest'
import { imagePageSizePt, readEmbeddedDpi } from './imagePageSize'

describe('imagePageSizePt', () => {
  it('turns a 300 dpi A4 scan into an A4 page', () => {
    const size = imagePageSizePt(2480, 3508)
    expect(size.widthPt).toBeCloseTo(595.276)
    expect(size.heightPt).toBeCloseTo(841.89)
  })

  it('turns a 200 dpi Letter scan (1700 x 2200) into a Letter page', () => {
    expect(imagePageSizePt(1700, 2200, 72)).toEqual({ widthPt: 612, heightPt: 792 })
  })

  it('keeps landscape scans landscape', () => {
    const size = imagePageSizePt(3508, 2480)
    expect(size.widthPt).toBeGreaterThan(size.heightPt)
    expect(size.widthPt).toBeCloseTo(841.89)
  })

  it('uses an embedded dpi for other sizes and 150 dpi otherwise', () => {
    expect(imagePageSizePt(1000, 500, 200)).toEqual({ widthPt: 360, heightPt: 180 })
    expect(imagePageSizePt(1000, 500)).toEqual({ widthPt: 480, heightPt: 240 })
  })

  it('shrinks huge photos to fit', () => {
    const size = imagePageSizePt(8000, 6000)
    expect(Math.max(size.widthPt, size.heightPt)).toBeLessThanOrEqual(1191)
    expect(size.widthPt / size.heightPt).toBeCloseTo(8 / 6)
  })
})

describe('readEmbeddedDpi', () => {
  it('reads JFIF density in dots per inch', () => {
    const jpeg = new Uint8Array(20)
    const view = new DataView(jpeg.buffer)
    view.setUint16(0, 0xffd8)
    view.setUint16(2, 0xffe0)
    view.setUint32(6, 0x4a464946)
    jpeg[13] = 1
    view.setUint16(14, 300)
    expect(readEmbeddedDpi(jpeg, 'image/jpeg')).toBe(300)
  })

  it('returns undefined when no density is present', () => {
    expect(readEmbeddedDpi(new Uint8Array(30), 'image/jpeg')).toBeUndefined()
    expect(readEmbeddedDpi(new Uint8Array(30), 'image/png')).toBeUndefined()
  })
})
