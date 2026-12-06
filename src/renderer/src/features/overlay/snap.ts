import type { RectPt, SizePt } from '@shared/geometry'

export type HandleDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface SnapOptions {
  page: SizePt
  targets: RectPt[]
  thresholdPt: number
  marginPt: number
  disabled?: boolean
}

export interface Guides {
  xPt: number[]
  yPt: number[]
}

export interface SnapResult {
  rect: RectPt
  guides: Guides
}

const MATCH_EPSILON = 0.01

export const NO_GUIDES: Guides = { xPt: [], yPt: [] }

function linesFor(
  targets: RectPt[],
  axis: 'x' | 'y',
  pageLength: number,
  marginPt: number
): number[] {
  const lines = [pageLength / 2, marginPt, pageLength - marginPt]
  for (const target of targets) {
    const start = axis === 'x' ? target.xPt : target.yPt
    const length = axis === 'x' ? target.widthPt : target.heightPt
    lines.push(start, start + length / 2, start + length)
  }
  return lines
}

interface AxisSnap {
  delta: number
  guides: number[]
}

function snapAxis(candidates: number[], lines: number[], thresholdPt: number): AxisSnap {
  let best: number | null = null
  for (const candidate of candidates) {
    for (const line of lines) {
      const delta = line - candidate
      if (Math.abs(delta) <= thresholdPt && (best === null || Math.abs(delta) < Math.abs(best))) {
        best = delta
      }
    }
  }
  if (best === null) return { delta: 0, guides: [] }
  const snapped = candidates.map((candidate) => candidate + best)
  const guides = lines.filter((line) =>
    snapped.some((candidate) => Math.abs(candidate - line) < MATCH_EPSILON)
  )
  return { delta: best, guides: [...new Set(guides)] }
}

function axisLines(options: SnapOptions) {
  const { page, targets, marginPt } = options
  return {
    x: linesFor(targets, 'x', page.widthPt, marginPt),
    y: linesFor(targets, 'y', page.heightPt, marginPt)
  }
}

export function snapMove(rect: RectPt, options: SnapOptions): SnapResult {
  if (options.disabled) return { rect, guides: NO_GUIDES }
  const lines = axisLines(options)
  const x = snapAxis(
    [rect.xPt, rect.xPt + rect.widthPt / 2, rect.xPt + rect.widthPt],
    lines.x,
    options.thresholdPt
  )
  const y = snapAxis(
    [rect.yPt, rect.yPt + rect.heightPt / 2, rect.yPt + rect.heightPt],
    lines.y,
    options.thresholdPt
  )
  return {
    rect: { ...rect, xPt: rect.xPt + x.delta, yPt: rect.yPt + y.delta },
    guides: { xPt: x.guides, yPt: y.guides }
  }
}

export function snapResize(rect: RectPt, handle: HandleDir, options: SnapOptions): SnapResult {
  if (options.disabled) return { rect, guides: NO_GUIDES }
  const lines = axisLines(options)
  let { xPt, yPt, widthPt, heightPt } = rect
  let xGuides: number[] = []
  let yGuides: number[] = []

  if (handle.includes('e')) {
    const snap = snapAxis([xPt + widthPt], lines.x, options.thresholdPt)
    widthPt += snap.delta
    xGuides = snap.guides
  } else if (handle.includes('w')) {
    const snap = snapAxis([xPt], lines.x, options.thresholdPt)
    xPt += snap.delta
    widthPt -= snap.delta
    xGuides = snap.guides
  }
  if (handle.includes('s')) {
    const snap = snapAxis([yPt + heightPt], lines.y, options.thresholdPt)
    heightPt += snap.delta
    yGuides = snap.guides
  } else if (handle.includes('n')) {
    const snap = snapAxis([yPt], lines.y, options.thresholdPt)
    yPt += snap.delta
    heightPt -= snap.delta
    yGuides = snap.guides
  }
  return { rect: { xPt, yPt, widthPt, heightPt }, guides: { xPt: xGuides, yPt: yGuides } }
}

export function snapPoint(
  point: { xPt: number; yPt: number },
  options: SnapOptions
): { xPt: number; yPt: number; guides: Guides } {
  if (options.disabled) return { ...point, guides: NO_GUIDES }
  const lines = axisLines(options)
  const x = snapAxis([point.xPt], lines.x, options.thresholdPt)
  const y = snapAxis([point.yPt], lines.y, options.thresholdPt)
  return {
    xPt: point.xPt + x.delta,
    yPt: point.yPt + y.delta,
    guides: { xPt: x.guides, yPt: y.guides }
  }
}

export function resizeByHandle(
  start: RectPt,
  handle: HandleDir,
  dxPt: number,
  dyPt: number,
  minSizePt: number
): RectPt {
  let left = start.xPt
  let top = start.yPt
  let right = start.xPt + start.widthPt
  let bottom = start.yPt + start.heightPt
  if (handle.includes('e')) right = Math.max(left + minSizePt, right + dxPt)
  if (handle.includes('w')) left = Math.min(right - minSizePt, left + dxPt)
  if (handle.includes('s')) bottom = Math.max(top + minSizePt, bottom + dyPt)
  if (handle.includes('n')) top = Math.min(bottom - minSizePt, top + dyPt)
  return { xPt: left, yPt: top, widthPt: right - left, heightPt: bottom - top }
}

export function isCornerHandle(handle: HandleDir): boolean {
  return handle.length === 2
}

export function resizeKeepingAspect(
  start: RectPt,
  handle: HandleDir,
  dxPt: number,
  dyPt: number,
  minSizePt: number
): RectPt {
  const growsRight = handle.includes('e')
  const growsDown = handle.includes('s')
  const widthScale = (start.widthPt + (growsRight ? dxPt : -dxPt)) / start.widthPt
  const heightScale = (start.heightPt + (growsDown ? dyPt : -dyPt)) / start.heightPt
  const minScale = Math.max(minSizePt / start.widthPt, minSizePt / start.heightPt)
  const scale = Math.max(minScale, widthScale, heightScale)
  const widthPt = start.widthPt * scale
  const heightPt = start.heightPt * scale
  return {
    xPt: growsRight ? start.xPt : start.xPt + start.widthPt - widthPt,
    yPt: growsDown ? start.yPt : start.yPt + start.heightPt - heightPt,
    widthPt,
    heightPt
  }
}

export function boundingRect(rects: RectPt[]): RectPt {
  const left = Math.min(...rects.map((r) => r.xPt))
  const top = Math.min(...rects.map((r) => r.yPt))
  const right = Math.max(...rects.map((r) => r.xPt + r.widthPt))
  const bottom = Math.max(...rects.map((r) => r.yPt + r.heightPt))
  return { xPt: left, yPt: top, widthPt: right - left, heightPt: bottom - top }
}
