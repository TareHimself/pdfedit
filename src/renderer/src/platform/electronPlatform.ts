import type { DraftsApi } from '@shared/drafts'
import type { BridgeFile, PdfEditBridge } from '@shared/ipc'
import { PrintRouteUnavailable } from '@/features/print/printDialogHook'
import { printRaster } from '@/features/print/printRaster'
import { printWithFallback, type PrintRoute } from '@/features/print/printWithFallback'
import type { OpenedFile, Platform } from '@shared/platform'

function toOpenedFile(file: BridgeFile): OpenedFile {
  return { name: file.name, bytes: file.bytes, handle: file.path, fingerprint: file.fingerprint }
}

function pathOrNull(handle: unknown): string | null {
  return typeof handle === 'string' ? handle : null
}

function createDrafts(bridge: PdfEditBridge): DraftsApi {
  return {
    list: () => bridge.drafts.list(),
    write: (draft) => bridge.drafts.write({ ...draft, handle: pathOrNull(draft.handle) }),
    read: (id) => bridge.drafts.read(id),
    delete: (id) => bridge.drafts.delete(id),
    onFlushRequest: (handler) => bridge.drafts.onFlushRequest(handler)
  }
}

function systemViewerRoute(bridge: PdfEditBridge): PrintRoute {
  return async (pdf, progress) => {
    try {
      await bridge.printPdf(pdf)
    } catch {
      throw new PrintRouteUnavailable()
    }
    progress.onDialogOpen()
  }
}

export function createElectronPlatform(bridge: PdfEditBridge): Platform {
  return {
    capabilities: { systemFonts: true, recentFiles: false, nativeMenus: false, drafts: true },
    drafts: createDrafts(bridge),

    async openFiles() {
      return (await bridge.openFiles()).map(toOpenedFile)
    },

    async save(buildPdf, suggestedName, startHandle) {
      const file = await bridge.saveFile(await buildPdf(), suggestedName, pathOrNull(startHandle))
      return file && toOpenedFile(file)
    },

    print: (pdf, progress) => printWithFallback({ vector: systemViewerRoute(bridge), raster: printRaster }, pdf, progress),

    listFonts: () => bridge.listFonts(),
    loadFont: (font) => bridge.loadFont(font.id),

    onOpenRequest(handler) {
      bridge.onOpenRequest((file) => handler(toOpenedFile(file)))
    }
  }
}
