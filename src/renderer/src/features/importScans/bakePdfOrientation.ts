import { degrees, PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, type PDFPage } from '@cantoo/pdf-lib'
import { isChanged, type Orientation } from './orientation'

export interface PageBox {
  x: number
  y: number
  width: number
  height: number
}

export type PdfMatrix = [number, number, number, number, number, number]

function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360
}

export function mirrorMatrix(box: PageBox, rotationDegrees: number): PdfMatrix {
  const acrossY = normalizeAngle(rotationDegrees) % 180 !== 0
  return acrossY ? [1, 0, 0, -1, 0, 2 * box.y + box.height] : [-1, 0, 0, 1, 2 * box.x + box.width, 0]
}

function mirrorAnnotations(page: PDFPage, matrix: PdfMatrix): void {
  const annotations = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
  if (!annotations) return
  const [a, , , , e, f] = matrix
  for (let index = 0; index < annotations.size(); index += 1) {
    const annotation = annotations.lookupMaybe(index, PDFDict)
    const rect = annotation?.lookupMaybe(PDFName.of('Rect'), PDFArray)
    if (!annotation || !rect || rect.size() !== 4) continue
    const [x1, y1, x2, y2] = [0, 1, 2, 3].map((position) => rect.lookup(position, PDFNumber).asNumber()) as [
      number,
      number,
      number,
      number
    ]
    const mirrored = a === -1 ? [e - x2, y1, e - x1, y2] : [x1, f - y2, x2, f - y1]
    annotation.set(PDFName.of('Rect'), page.doc.context.obj(mirrored))
  }
}

function mirrorPage(page: PDFPage): void {
  const context = page.doc.context
  const matrix = mirrorMatrix(page.getCropBox(), page.getRotation().angle)
  const before = context.register(context.stream(`q ${matrix.join(' ')} cm\n`))
  const after = context.register(context.stream('\nQ'))
  const key = PDFName.of('Contents')
  const raw = page.node.get(key)
  const resolved = page.node.lookup(key)
  const existing = resolved instanceof PDFArray ? resolved.asArray() : raw ? [raw] : []
  page.node.set(key, context.obj([before, ...existing, after]))
  mirrorAnnotations(page, matrix)
}

export async function bakePdfOrientations(bytes: Uint8Array, orientations: Orientation[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes)
  doc.getPages().forEach((page, index) => {
    const orientation = orientations[index]
    if (!orientation || !isChanged(orientation)) return
    const rotation = page.getRotation().angle
    if (orientation.mirrored) mirrorPage(page)
    page.setRotation(degrees(normalizeAngle(rotation + orientation.turns * 90)))
  })
  return doc.save()
}
