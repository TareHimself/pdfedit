import type { Page } from '@playwright/test'

interface RasterDetails {
  imageWidths: number[]
  sheetCount: number
  sheetClasses: string[]
  pageCss: string
  html: string
}

export type CapturedPrint =
  | ({ route: 'raster'; pdf: Buffer } & RasterDetails)
  | { route: 'viewer'; pdf: Buffer; viewerPdf: Buffer; frameSrc: string; frameHidden: boolean }

interface RawCapture extends Partial<RasterDetails> {
  route: 'raster' | 'viewer'
  pdf: string
  viewerPdf?: string
  frameSrc?: string
  frameHidden?: boolean
}

interface CaptureWindow {
  __pdfeditPrintDialogHook?: (request: {
    route: 'raster' | 'viewer'
    pdf: Uint8Array
    document?: Document
    frame?: HTMLIFrameElement
  }) => Promise<void>
  __captured?: RawCapture[]
  __releasePrint?: () => void
}

export async function stubPrintDialog(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as CaptureWindow
    const toBase64 = (bytes: Uint8Array): string => {
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return btoa(binary)
    }
    w.__captured = []
    w.__pdfeditPrintDialogHook = async (request) => {
      if (request.route === 'viewer') {
        const frame = request.frame!
        const response = await fetch(frame.src)
        w.__captured!.push({
          route: 'viewer',
          pdf: toBase64(request.pdf),
          viewerPdf: toBase64(new Uint8Array(await response.arrayBuffer())),
          frameSrc: frame.src,
          frameHidden: getComputedStyle(frame).visibility === 'hidden'
        })
        return
      }
      const document = request.document!
      const clone = document.documentElement.cloneNode(true) as HTMLElement
      const originals = [...document.querySelectorAll('img')]
      const copies = [...clone.querySelectorAll('img')]
      originals.forEach((original, index) => {
        const canvas = window.document.createElement('canvas')
        canvas.width = original.naturalWidth
        canvas.height = original.naturalHeight
        canvas.getContext('2d')!.drawImage(original, 0, 0)
        copies[index]!.src = canvas.toDataURL('image/png')
      })
      const sheets = [...document.querySelectorAll('.sheet')]
      w.__captured!.push({
        route: 'raster',
        pdf: toBase64(request.pdf),
        imageWidths: originals.map((image) => image.naturalWidth),
        sheetCount: sheets.length,
        sheetClasses: sheets.map((sheet) => sheet.className),
        pageCss: document.querySelector('style')!.textContent!,
        html: '<!doctype html>' + clone.outerHTML
      })
    }
  })
}

export async function holdRasterPreparation(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    ;(window as unknown as CaptureWindow).__releasePrint = release
    const original = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (callback, ...rest) {
      void gate.then(() => original.call(this, callback, ...rest))
    }
  })
  return () => page.evaluate(() => (window as unknown as CaptureWindow).__releasePrint!())
}

export async function holdViewerPreparation(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(() => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    ;(window as unknown as CaptureWindow).__releasePrint = release
    const original = HTMLIFrameElement.prototype.addEventListener
    HTMLIFrameElement.prototype.addEventListener = function (
      this: HTMLIFrameElement,
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) {
      if (type !== 'load') return original.call(this, type, listener, options)
      const delayed = (event: Event): void => {
        void gate.then(() => (typeof listener === 'function' ? listener(event) : listener.handleEvent(event)))
      }
      return original.call(this, type, delayed, options)
    } as typeof original
  })
  return () => page.evaluate(() => (window as unknown as CaptureWindow).__releasePrint!())
}

export async function capturedPrints(page: Page): Promise<CapturedPrint[]> {
  const raw = await page.evaluate(() => (window as unknown as CaptureWindow).__captured ?? [])
  return raw.map((entry): CapturedPrint => {
    if (entry.route === 'viewer') {
      return {
        route: 'viewer',
        pdf: Buffer.from(entry.pdf, 'base64'),
        viewerPdf: Buffer.from(entry.viewerPdf!, 'base64'),
        frameSrc: entry.frameSrc!,
        frameHidden: entry.frameHidden!
      }
    }
    return { ...(entry as RasterDetails), route: 'raster', pdf: Buffer.from(entry.pdf, 'base64') }
  })
}
