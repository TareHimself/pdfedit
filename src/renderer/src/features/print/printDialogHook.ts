export type PrintDialogRequest =
  | { route: 'raster'; pdf: Uint8Array; document: Document }
  | { route: 'viewer'; pdf: Uint8Array; frame: HTMLIFrameElement }

export type PrintDialogHook = (request: PrintDialogRequest) => Promise<void>

declare global {
  interface Window {
    __pdfeditPrintDialogHook?: PrintDialogHook
  }
}

export class PrintRouteUnavailable extends Error {
  constructor(message = 'Print route unavailable') {
    super(message)
  }
}
