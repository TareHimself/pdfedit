import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { SizePt } from '@shared/geometry'

GlobalWorkerOptions.workerSrc = workerUrl

const cMapUrl = new URL('pdfjs/cmaps/', document.baseURI).href
const standardFontDataUrl = new URL('pdfjs/standard_fonts/', document.baseURI).href

const loadingTasks = new WeakMap<Uint8Array, PDFDocumentLoadingTask>()

export function getPdfDocument(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  let task = loadingTasks.get(bytes)
  if (!task) {
    task = getDocument({
      data: bytes.slice(),
      cMapUrl,
      cMapPacked: true,
      standardFontDataUrl
    })
    loadingTasks.set(bytes, task)
  }
  return task.promise
}

export async function releasePdfDocument(bytes: Uint8Array): Promise<void> {
  const task = loadingTasks.get(bytes)
  loadingTasks.delete(bytes)
  await task?.destroy()
}

export async function readPageSizesPt(bytes: Uint8Array): Promise<SizePt[]> {
  const pdf = await getPdfDocument(bytes)
  const sizes: SizePt[] = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const viewport = (await pdf.getPage(pageNumber)).getViewport({ scale: 1 })
    sizes.push({ widthPt: viewport.width, heightPt: viewport.height })
  }
  return sizes
}
