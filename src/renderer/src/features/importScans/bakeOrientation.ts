import { drawMatrix, orientedSize, type Orientation } from './orientation'

const JPEG_QUALITY = 0.95

export function decodeRaw(bytes: Uint8Array, mime: string): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes.slice()], { type: mime }), { imageOrientation: 'none' })
}

export function drawOriented(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  orientation: Orientation
): void {
  const size = orientedSize(sourceWidth, sourceHeight, orientation)
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is not available.')
  const [a, b, c, d] = drawMatrix(orientation)
  context.setTransform(a, b, c, d, size.width / 2, size.height / 2)
  context.drawImage(source, -sourceWidth / 2, -sourceHeight / 2)
}

function encode(canvas: HTMLCanvasElement, mime: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('The image could not be encoded.'))
        else void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)))
      },
      mime,
      JPEG_QUALITY
    )
  })
}

export async function bakeOrientation(bytes: Uint8Array, mime: string, orientation: Orientation): Promise<Uint8Array> {
  const bitmap = await decodeRaw(bytes, mime)
  try {
    const canvas = document.createElement('canvas')
    drawOriented(canvas, bitmap, bitmap.width, bitmap.height, orientation)
    return await encode(canvas, mime)
  } finally {
    bitmap.close()
  }
}
