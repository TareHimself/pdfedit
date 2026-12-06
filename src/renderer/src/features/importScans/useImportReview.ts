import { useCallback, useState } from 'react'
import { sortNaturally, type IncomingFile } from '../insert/incoming'
import { releasePdfDocument } from '../viewer/pdfSession'
import type { Orientation } from './orientation'
import { applyOrientations, buildReviewTiles, type ReviewTile } from './reviewTiles'

export interface ImportReviewRequest {
  tiles: ReviewTile[]
  settle(orientations: Orientation[] | null): void
}

export interface ImportReview {
  request: ImportReviewRequest | null
  review<T extends IncomingFile>(files: T[]): Promise<T[] | null>
}

export function useImportReview(): ImportReview {
  const [request, setRequest] = useState<ImportReviewRequest | null>(null)

  const review = useCallback(async <T extends IncomingFile>(files: T[]) => {
    const tiles = await buildReviewTiles(sortNaturally(files))
    const orientations = await new Promise<Orientation[] | null>((resolve) => {
      setRequest({
        tiles,
        settle: (result) => {
          setRequest(null)
          resolve(result)
        }
      })
    })
    if (!orientations) {
      for (const file of files) void releasePdfDocument(file.bytes)
      return null
    }
    const result = await applyOrientations(files, tiles as ReviewTile<T>[], orientations)
    result.forEach((file, index) => {
      if (file !== files[index]) void releasePdfDocument(files[index]!.bytes)
    })
    return result
  }, [])

  return { request, review }
}
