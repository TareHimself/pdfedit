import type { SizePt } from '@shared/geometry'

const PAPER_SIZES: SizePt[] = [
  { widthPt: 595.276, heightPt: 841.89 },
  { widthPt: 612, heightPt: 792 }
]
const SCAN_DPIS = [72, 96, 100, 150, 200, 220, 240, 300, 400, 600]
const PAPER_TOLERANCE = 0.04
const DEFAULT_DPI = 150
const MIN_EMBEDDED_DPI = 100
const MAX_EMBEDDED_DPI = 1200
const MAX_SIDE_PT = 1191

function relativeError(size: SizePt, paper: SizePt): number {
  return Math.max(
    Math.abs(size.widthPt - paper.widthPt) / paper.widthPt,
    Math.abs(size.heightPt - paper.heightPt) / paper.heightPt
  )
}

function matchPaper(widthPx: number, heightPx: number): SizePt | null {
  let best: { paper: SizePt; error: number } | null = null
  for (const dpi of SCAN_DPIS) {
    const scale = 72 / dpi
    const size = { widthPt: widthPx * scale, heightPt: heightPx * scale }
    for (const paper of PAPER_SIZES) {
      for (const candidate of [paper, { widthPt: paper.heightPt, heightPt: paper.widthPt }]) {
        const error = relativeError(size, candidate)
        if (error < PAPER_TOLERANCE && (!best || error < best.error)) best = { paper: candidate, error }
      }
    }
  }
  return best?.paper ?? null
}

export function imagePageSizePt(widthPx: number, heightPx: number, embeddedDpi?: number): SizePt {
  const paper = matchPaper(widthPx, heightPx)
  if (paper) return { ...paper }
  const usable = embeddedDpi !== undefined && embeddedDpi >= MIN_EMBEDDED_DPI && embeddedDpi <= MAX_EMBEDDED_DPI
  const scale = 72 / (usable ? embeddedDpi : DEFAULT_DPI)
  const fit = Math.min(1, MAX_SIDE_PT / (Math.max(widthPx, heightPx) * scale))
  return { widthPt: widthPx * scale * fit, heightPt: heightPx * scale * fit }
}

export function readEmbeddedDpi(bytes: Uint8Array, mime: 'image/png' | 'image/jpeg'): number | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (mime === 'image/jpeg') {
    const isJfif = bytes.length > 18 && view.getUint16(2) === 0xffe0 && view.getUint32(6) === 0x4a464946
    if (!isJfif) return undefined
    const units = view.getUint8(13)
    const density = view.getUint16(14)
    if (units === 1) return density
    return units === 2 ? density * 2.54 : undefined
  }
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset)
    const type = view.getUint32(offset + 4)
    if (type === 0x70485973 && view.getUint8(offset + 16) === 1) return view.getUint32(offset + 8) * 0.0254
    if (type === 0x49444154) return undefined
    offset += 12 + length
  }
  return undefined
}
