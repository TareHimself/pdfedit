import type { Asset } from '@shared/types'
import { newId, type IncomingPage, type IncomingPages } from '@/store/editorStore'
import { readPageSizesPt } from '../viewer/pdfSession'
import { imagePageSizePt, readEmbeddedDpi } from './imagePageSize'

export interface IncomingFile {
  name: string
  bytes: Uint8Array
}

export type IncomingKind = 'pdf' | 'png' | 'jpeg'

export const INSERT_ACCEPT = 'application/pdf,.pdf,image/png,.png,image/jpeg,.jpg,.jpeg'

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47]
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff]
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46]

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte)
}

export function detectKind(bytes: Uint8Array): IncomingKind | null {
  if (startsWith(bytes, PDF_SIGNATURE)) return 'pdf'
  if (startsWith(bytes, PNG_SIGNATURE)) return 'png'
  if (startsWith(bytes, JPEG_SIGNATURE)) return 'jpeg'
  return null
}

export function sortNaturally<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
}

export async function readIncomingFiles(files: File[]): Promise<IncomingFile[]> {
  return Promise.all(files.map(async (file) => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })))
}

async function readImageSize(bytes: Uint8Array, mime: string): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type: mime }), { imageOrientation: 'none' })
  const size = { width: bitmap.width, height: bitmap.height }
  bitmap.close()
  return size
}

export async function buildIncomingPages(files: IncomingFile[]): Promise<IncomingPages> {
  const assets: Record<string, Asset> = {}
  const pages: IncomingPage[] = []
  for (const file of sortNaturally(files)) {
    const kind = detectKind(file.bytes)
    if (!kind) throw new Error(`${file.name} is not a PDF, PNG or JPEG file.`)
    const assetId = newId()
    try {
      if (kind === 'pdf') {
        const sizes = await readPageSizesPt(file.bytes)
        assets[assetId] = { bytes: file.bytes, mime: 'application/pdf' }
        sizes.forEach((size, sourcePageIndex) =>
          pages.push({ ...size, source: { kind: 'external', assetId, sourcePageIndex } })
        )
      } else {
        const mime = kind === 'png' ? 'image/png' : 'image/jpeg'
        const { width, height } = await readImageSize(file.bytes, mime)
        assets[assetId] = { bytes: file.bytes, mime }
        pages.push({
          ...imagePageSizePt(width, height, readEmbeddedDpi(file.bytes, mime)),
          source: { kind: 'image', assetId }
        })
      }
    } catch {
      throw new Error(`${file.name} could not be read.`)
    }
  }
  return { assets, pages }
}
