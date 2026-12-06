import { AnnotationMode } from 'pdfjs-dist'
import type { PrintProgress } from '@shared/platform'
import { getPdfDocument, releasePdfDocument } from '@/features/viewer/pdfSession'
const PRINT_DPI = 300
const PDF_DPI = 72
const MAX_CANVAS_PIXELS = 64_000_000

interface PrintSurface {
  frame: HTMLIFrameElement
  objectUrls: string[]
}

let activeSurface: PrintSurface | null = null

function disposeSurface(surface: PrintSurface): void {
  for (const url of surface.objectUrls) URL.revokeObjectURL(url)
  surface.frame.remove()
  if (activeSurface === surface) activeSurface = null
}

function createFrame(): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  document.body.append(frame)
  return frame
}

function renderScale(widthPt: number, heightPt: number): number {
  const target = PRINT_DPI / PDF_DPI
  return Math.min(target, Math.sqrt(MAX_CANVAS_PIXELS / (widthPt * heightPt)))
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode a page for printing'))), 'image/png')
  )
}

function sizeKey(widthPt: number, heightPt: number): string {
  return `s${Math.round(widthPt * 100)}x${Math.round(heightPt * 100)}`
}

function pageCss(sizes: Map<string, { widthPt: number; heightPt: number }>): string {
  const rules = [...sizes].map(
    ([key, { widthPt, heightPt }]) =>
      `@page ${key}{size:${widthPt.toFixed(2)}pt ${heightPt.toFixed(2)}pt;margin:0}` +
      `.${key}{page:${key};width:${widthPt.toFixed(2)}pt;height:${heightPt.toFixed(2)}pt}`
  )
  return [
    'html,body{margin:0;padding:0;background:#fff}',
    '.sheet{display:block;overflow:hidden;break-inside:avoid;break-after:page;page-break-after:always}',
    '.sheet:last-child{break-after:auto;page-break-after:auto}',
    '.sheet img{display:block;width:100%;height:100%}',
    ...rules
  ].join('\n')
}

async function buildSurface(pdf: Uint8Array, progress: PrintProgress): Promise<PrintSurface> {
  const surface: PrintSurface = { frame: createFrame(), objectUrls: [] }
  const frameDocument = surface.frame.contentDocument!
  const sizes = new Map<string, { widthPt: number; heightPt: number }>()
  const sheets: HTMLElement[] = []

  const source = await getPdfDocument(pdf)
  try {
    for (let number = 1; number <= source.numPages; number += 1) {
      const page = await source.getPage(number)
      const unit = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: renderScale(unit.width, unit.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({
        canvas,
        viewport,
        intent: 'print',
        annotationMode: AnnotationMode.ENABLE_STORAGE,
        background: 'rgb(255,255,255)'
      }).promise
      const blob = await canvasToPng(canvas)
      canvas.width = 0
      canvas.height = 0
      page.cleanup()

      const url = URL.createObjectURL(blob)
      surface.objectUrls.push(url)
      const key = sizeKey(unit.width, unit.height)
      sizes.set(key, { widthPt: unit.width, heightPt: unit.height })
      const image = frameDocument.createElement('img')
      image.src = url
      image.alt = ''
      const sheet = frameDocument.createElement('div')
      sheet.className = `sheet ${key}`
      sheet.append(image)
      sheets.push(sheet)
      progress.onPage(number, source.numPages)
    }
  } finally {
    await releasePdfDocument(pdf)
  }

  const style = frameDocument.createElement('style')
  style.textContent = pageCss(sizes)
  frameDocument.head.append(style)
  frameDocument.body.append(...sheets)
  await Promise.all(sheets.map((sheet) => sheet.querySelector('img')!.decode()))
  return surface
}

function waitForAfterPrint(frameWindow: Window): Promise<void> {
  return new Promise((resolve) => frameWindow.addEventListener('afterprint', () => resolve(), { once: true }))
}

export async function printRaster(pdf: Uint8Array, progress: PrintProgress): Promise<void> {
  if (activeSurface) disposeSurface(activeSurface)
  const surface = await buildSurface(pdf, progress)
  activeSurface = surface
  const hook = window.__pdfeditPrintDialogHook
  try {
    progress.onDialogOpen()
    if (hook) {
      await hook({ route: 'raster', pdf, document: surface.frame.contentDocument! })
      return disposeSurface(surface)
    }
    const frameWindow = surface.frame.contentWindow!
    void waitForAfterPrint(frameWindow).then(() => disposeSurface(surface))
    frameWindow.focus()
    frameWindow.print()
  } catch (error) {
    disposeSurface(surface)
    throw error
  }
}
