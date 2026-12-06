import { ptToPx, pxToPt, type RectPt } from '@shared/geometry'
import type { TextBox } from '@shared/types'

export const LINE_HEIGHT = 1.2
const CARET_ROOM_PX = 2
const REFIT_TOLERANCE_PT = 1

let mirror: HTMLDivElement | null = null

function getMirror(): HTMLDivElement {
  if (!mirror) {
    mirror = document.createElement('div')
    Object.assign(mirror.style, {
      position: 'fixed',
      left: '-100000px',
      top: '0',
      visibility: 'hidden',
      pointerEvents: 'none',
      margin: '0',
      padding: '0',
      border: '0',
      overflowWrap: 'anywhere',
      lineHeight: String(LINE_HEIGHT)
    })
    document.body.appendChild(mirror)
  }
  return mirror
}

export function fitTextRect(
  box: Pick<TextBox, 'text' | 'style' | 'rectPt' | 'autoWidth'>,
  zoom: number,
  pageWidthPt: number
): RectPt {
  const element = getMirror()
  const { style } = box
  element.style.fontFamily = `"${style.fontFamily}", sans-serif`
  element.style.fontSize = `${ptToPx(style.fontSizePt, zoom)}px`
  element.style.fontWeight = style.bold ? '700' : '400'
  element.style.fontStyle = style.italic ? 'italic' : 'normal'
  element.textContent = box.text.endsWith('\n') ? `${box.text}​` : box.text

  let widthPt = box.rectPt.widthPt
  if (box.autoWidth) {
    element.style.whiteSpace = 'pre'
    element.style.width = 'max-content'
    const naturalPt = pxToPt(element.getBoundingClientRect().width + CARET_ROOM_PX, zoom)
    widthPt = Math.max(Math.min(naturalPt, pageWidthPt - box.rectPt.xPt), style.fontSizePt)
  }
  element.style.whiteSpace = 'pre-wrap'
  element.style.width = `${ptToPx(widthPt, zoom)}px`
  const oneLinePx = ptToPx(style.fontSizePt * LINE_HEIGHT, zoom)
  const heightPt = pxToPt(Math.max(element.getBoundingClientRect().height, oneLinePx), zoom)
  return { ...box.rectPt, widthPt, heightPt }
}

export function rectsDiffer(a: RectPt, b: RectPt): boolean {
  return (
    Math.abs(a.widthPt - b.widthPt) > REFIT_TOLERANCE_PT || Math.abs(a.heightPt - b.heightPt) > REFIT_TOLERANCE_PT
  )
}
