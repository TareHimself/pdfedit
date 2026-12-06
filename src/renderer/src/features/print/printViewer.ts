import type { PrintProgress } from '@shared/platform'
import { PrintRouteUnavailable } from './printDialogHook'

const VIEWER_LOAD_TIMEOUT_MS = 10_000

interface ViewerSurface {
  frame: HTMLIFrameElement
  url: string
}

interface BrandedNavigator {
  userAgentData?: { brands: { brand: string }[] }
}

let activeSurface: ViewerSurface | null = null

function disposeSurface(): void {
  if (!activeSurface) return
  URL.revokeObjectURL(activeSurface.url)
  activeSurface.frame.remove()
  activeSurface = null
}

export function chromiumViewerAvailable(): boolean {
  const brands = (navigator as BrandedNavigator).userAgentData?.brands ?? []
  return navigator.pdfViewerEnabled === true && brands.some(({ brand }) => brand === 'Chromium')
}

function createFrame(url: string): { frame: HTMLIFrameElement; loaded: Promise<void> } {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  const loaded = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new PrintRouteUnavailable('PDF viewer did not load')), VIEWER_LOAD_TIMEOUT_MS)
    frame.addEventListener(
      'load',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })
  frame.src = url
  document.body.append(frame)
  return { frame, loaded }
}

export async function printViewer(pdf: Uint8Array, progress: PrintProgress): Promise<void> {
  if (!chromiumViewerAvailable()) throw new PrintRouteUnavailable()
  disposeSurface()
  const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: 'application/pdf' }))
  const { frame, loaded } = createFrame(url)
  activeSurface = { frame, url }
  try {
    await loaded
  } catch (error) {
    disposeSurface()
    throw error instanceof PrintRouteUnavailable ? error : new PrintRouteUnavailable()
  }
  const hook = window.__pdfeditPrintDialogHook
  progress.onDialogOpen()
  if (hook) {
    await hook({ route: 'viewer', pdf, frame })
    return disposeSurface()
  }
  frame.contentWindow!.focus()
  frame.contentWindow!.print()
}
