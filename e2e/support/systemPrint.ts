import type { DesktopApp } from './desktopHarness'

interface RawSystemPrint {
  pdf: string
  url: string
  visible: boolean
  scratchFiles: string[]
}

export interface SystemPrint {
  pdf: Buffer
  url: string
  visible: boolean
  scratchFiles: string[]
}

interface SystemPrintState {
  systemPrints: RawSystemPrint[]
  releaseViewerLoad: () => void
}

export async function stubSystemPrint(app: DesktopApp, outcome: 'printed' | 'cancelled'): Promise<void> {
  await app.electron.evaluate(({ app: electronApp, BrowserWindow, webContents }, mode) => {
    const fs = process.getBuiltinModule('fs')
    const path = process.getBuiltinModule('path')
    const state = globalThis as unknown as SystemPrintState
    state.systemPrints = []
    const prototype = Object.getPrototypeOf(webContents.getAllWebContents()[0]!)
    prototype.print = function (
      this: Electron.WebContents,
      _options: unknown,
      callback?: (success: boolean, reason: string) => void
    ) {
      const scratchFiles = fs.readdirSync(path.join(electronApp.getPath('userData'), 'print'))
      if (mode === 'cancelled') {
        callback?.(false, 'Print job canceled')
        return
      }
      const visible = BrowserWindow.fromWebContents(this)?.isVisible() ?? true
      void this.printToPDF({ preferCSSPageSize: true }).then((data) => {
        state.systemPrints.push({ pdf: data.toString('base64'), url: this.getURL(), visible, scratchFiles })
        callback?.(true, '')
      })
    }
  }, outcome)
}

export async function systemPrints(app: DesktopApp): Promise<SystemPrint[]> {
  const raw = await app.electron.evaluate(() => (globalThis as unknown as SystemPrintState).systemPrints ?? [])
  return raw.map((entry) => ({ ...entry, pdf: Buffer.from(entry.pdf, 'base64') }))
}

export function printScratchFiles(app: DesktopApp): Promise<string[]> {
  return app.electron.evaluate(({ app: electronApp }) => {
    const fs = process.getBuiltinModule('fs')
    const path = process.getBuiltinModule('path')
    return fs.readdirSync(path.join(electronApp.getPath('userData'), 'print'))
  })
}

export function windowCount(app: DesktopApp): Promise<number> {
  return app.electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
}

export async function holdViewerLoad(app: DesktopApp): Promise<() => Promise<void>> {
  await app.electron.evaluate(({ BrowserWindow }) => {
    const state = globalThis as unknown as SystemPrintState
    const gate = new Promise<void>((resolve) => {
      state.releaseViewerLoad = resolve
    })
    const original = BrowserWindow.prototype.loadFile
    BrowserWindow.prototype.loadFile = async function (this: Electron.BrowserWindow, ...args: Parameters<typeof original>) {
      await gate
      return original.apply(this, args)
    }
  })
  return () => app.electron.evaluate(() => (globalThis as unknown as SystemPrintState).releaseViewerLoad())
}

export async function failViewerLoad(app: DesktopApp): Promise<void> {
  await app.electron.evaluate(({ BrowserWindow }) => {
    BrowserWindow.prototype.loadFile = () => Promise.reject(new Error('PDF viewer unavailable'))
  })
}
