import { detectKind, type IncomingFile } from '../insert/incoming'
import { getPdfDocument } from '../viewer/pdfSession'
import { bakeOrientation } from './bakeOrientation'
import { bakePdfOrientations } from './bakePdfOrientation'
import { isChanged, type Orientation } from './orientation'

export interface ReviewTile<T extends IncomingFile = IncomingFile> {
  key: string
  file: T
  kind: 'image' | 'pdf'
  mime: string
  pageIndex: number
  label: string
}

export async function buildReviewTiles<T extends IncomingFile>(files: T[]): Promise<ReviewTile<T>[]> {
  const tiles: ReviewTile<T>[] = []
  for (const [fileIndex, file] of files.entries()) {
    const kind = detectKind(file.bytes)
    if (!kind) throw new Error(`${file.name} is not a PDF, PNG or JPEG file.`)
    if (kind === 'pdf') {
      let pageCount: number
      try {
        pageCount = (await getPdfDocument(file.bytes)).numPages
      } catch {
        throw new Error(`${file.name} could not be read.`)
      }
      for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
        tiles.push({
          key: `${fileIndex}:${pageIndex}`,
          file,
          kind: 'pdf',
          mime: 'application/pdf',
          pageIndex,
          label: pageCount === 1 ? file.name : `${file.name} · page ${pageIndex + 1}`
        })
      }
    } else {
      tiles.push({
        key: `${fileIndex}:0`,
        file,
        kind: 'image',
        mime: kind === 'png' ? 'image/png' : 'image/jpeg',
        pageIndex: 0,
        label: file.name
      })
    }
  }
  return tiles
}

export async function applyOrientations<T extends IncomingFile>(
  files: T[],
  tiles: ReviewTile<T>[],
  orientations: Orientation[]
): Promise<T[]> {
  const byFile = new Map<T, Orientation[]>()
  tiles.forEach((tile, index) => {
    const list = byFile.get(tile.file) ?? []
    list[tile.pageIndex] = orientations[index]!
    byFile.set(tile.file, list)
  })
  return Promise.all(
    files.map(async (file) => {
      const list = byFile.get(file) ?? []
      const first = tiles.find((tile) => tile.file === file)
      if (!first || !list.some((orientation) => orientation && isChanged(orientation))) return file
      const bytes =
        first.kind === 'pdf'
          ? await bakePdfOrientations(file.bytes, list)
          : await bakeOrientation(file.bytes, first.mime, list[0]!)
      return { ...file, bytes }
    })
  )
}
