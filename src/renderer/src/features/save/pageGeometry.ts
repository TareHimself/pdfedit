import { degrees, rgb, type Color, type PDFPage } from '@cantoo/pdf-lib'

export interface PageFrame {
  originX: number
  originY: number
  width: number
  height: number
  rotation: number
}

export interface UserPoint {
  x: number
  y: number
}

export function frameOf(page: PDFPage): PageFrame {
  const box = page.getCropBox()
  const rotation = ((page.getRotation().angle % 360) + 360) % 360
  return { originX: box.x, originY: box.y, width: box.width, height: box.height, rotation }
}

export function toUserSpace(frame: PageFrame, u: number, v: number): UserPoint {
  const { originX: cx, originY: cy, width: w, height: h } = frame
  switch (frame.rotation) {
    case 90:
      return { x: cx + v, y: cy + u }
    case 180:
      return { x: cx + w - u, y: cy + v }
    case 270:
      return { x: cx + w - v, y: cy + h - u }
    default:
      return { x: cx + u, y: cy + h - v }
  }
}

export function rotationOf(frame: PageFrame) {
  return degrees(frame.rotation)
}

export function userBounds(
  frame: PageFrame,
  rect: { xPt: number; yPt: number; widthPt: number; heightPt: number }
): { x: number; y: number; width: number; height: number } {
  const a = toUserSpace(frame, rect.xPt, rect.yPt)
  const b = toUserSpace(frame, rect.xPt + rect.widthPt, rect.yPt + rect.heightPt)
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y)
  }
}

export function hexToColor(hex: string): Color {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return rgb(0, 0, 0)
  const value = parseInt(match[1]!, 16)
  return rgb(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}
