export type PointsFromTopLeft = number

export interface RectPt {
  xPt: PointsFromTopLeft
  yPt: PointsFromTopLeft
  widthPt: number
  heightPt: number
}

export interface SizePt {
  widthPt: number
  heightPt: number
}

export const CSS_PX_PER_PT = 96 / 72

export const US_LETTER_PT: SizePt = { widthPt: 612, heightPt: 792 }

export function pxPerPt(zoom: number): number {
  return zoom * CSS_PX_PER_PT
}

export function ptToPx(valuePt: number, zoom: number): number {
  return valuePt * pxPerPt(zoom)
}

export function pxToPt(valuePx: number, zoom: number): number {
  return valuePx / pxPerPt(zoom)
}

export function pdfBottomLeftY(page: SizePt, rect: RectPt): number {
  return page.heightPt - rect.yPt - rect.heightPt
}
