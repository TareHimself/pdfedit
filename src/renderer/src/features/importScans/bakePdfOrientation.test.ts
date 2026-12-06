import { degrees, PDFDocument, rgb } from '@cantoo/pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import { bakePdfOrientations, mirrorMatrix } from './bakePdfOrientation'
import { drawMatrix, orientedSize, type Orientation, type QuarterTurns } from './orientation'

async function createPdf(sourceRotation: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([200, 100])
  page.drawRectangle({ x: 10, y: 50, width: 30, height: 30, color: rgb(1, 0, 0) })
  page.drawRectangle({ x: 150, y: 10, width: 40, height: 10, color: rgb(0, 0, 1) })
  page.setRotation(degrees(sourceRotation))
  return doc.save()
}

interface Rendered {
  width: number
  height: number
  red: { x: number; y: number }
}

async function render(bytes: Uint8Array): Promise<Rendered> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 })
  const pdf = await task.promise
  const page = await pdf.getPage(1)
  const viewport = page.getViewport({ scale: 1 })
  const factory = pdf.canvasFactory as { create(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } }
  const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({ canvasContext: context, canvas, viewport }).promise
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
  let count = 0
  let sumX = 0
  let sumY = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4
      if (data[at]! > 200 && data[at + 1]! < 60 && data[at + 2]! < 60) {
        count += 1
        sumX += x
        sumY += y
      }
    }
  }
  await task.destroy()
  return { width, height, red: { x: sumX / count + 0.5, y: sumY / count + 0.5 } }
}

describe('mirrorMatrix', () => {
  it('mirrors across the box centre along the displayed horizontal axis', () => {
    const box = { x: 10, y: 20, width: 200, height: 100 }
    expect(mirrorMatrix(box, 0)).toEqual([-1, 0, 0, 1, 220, 0])
    expect(mirrorMatrix(box, 180)).toEqual([-1, 0, 0, 1, 220, 0])
    expect(mirrorMatrix(box, 90)).toEqual([1, 0, 0, -1, 0, 140])
    expect(mirrorMatrix(box, 270)).toEqual([1, 0, 0, -1, 0, 140])
  })
})

describe('bakePdfOrientations', () => {
  it('adds the quarter turns to the page rotation and swaps its size', async () => {
    const baked = await PDFDocument.load(await bakePdfOrientations(await createPdf(90), [{ mirrored: false, turns: 1 }]))
    expect(baked.getPage(0).getRotation().angle).toBe(180)
    const size = await render(await bakePdfOrientations(await createPdf(0), [{ mirrored: false, turns: 3 }]))
    expect([size.width, size.height]).toEqual([100, 200])
  })

  it('leaves unchanged pages alone', async () => {
    const source = await createPdf(0)
    const baked = await PDFDocument.load(await bakePdfOrientations(source, [{ mirrored: false, turns: 0 }]))
    expect(baked.getPage(0).getRotation().angle).toBe(0)
  })

  for (const sourceRotation of [0, 90, 180, 270]) {
    for (const mirrored of [false, true]) {
      for (const turns of [0, 1, 2, 3] as QuarterTurns[]) {
        const orientation: Orientation = { mirrored, turns }
        it(`renders like the preview for source rotation ${sourceRotation}, ${JSON.stringify(orientation)}`, async () => {
          const source = await createPdf(sourceRotation)
          const before = await render(source)
          const after = await render(await bakePdfOrientations(source, [orientation]))
          const size = orientedSize(before.width, before.height, orientation)
          expect([after.width, after.height]).toEqual([size.width, size.height])
          const [a, b, c, d] = drawMatrix(orientation)
          const x = before.red.x - before.width / 2
          const y = before.red.y - before.height / 2
          expect(after.red.x).toBeCloseTo(a * x + c * y + size.width / 2, 0)
          expect(after.red.y).toBeCloseTo(b * x + d * y + size.height / 2, 0)
        })
      }
    }
  }
})
