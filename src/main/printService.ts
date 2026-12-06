import { BrowserWindow } from 'electron'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'

const VIEWER_LOAD_TIMEOUT_MS = 15_000
const VIEWER_POLL_MS = 25
const VIEWER_ORIGIN = 'chrome-extension://'
const VIEWER_LOADED_PROBE = "document.querySelector('pdf-viewer')?.loadState_ === 'success'"

interface ActivePrint {
  window: BrowserWindow
  file: string
}

function viewerLoaded(window: BrowserWindow): Promise<boolean> {
  const frame = window.webContents.mainFrame.framesInSubtree.find((candidate) => candidate.url.startsWith(VIEWER_ORIGIN))
  return frame ? frame.executeJavaScript(VIEWER_LOADED_PROBE).then((loaded) => loaded === true, () => false) : Promise.resolve(false)
}

async function waitForViewer(window: BrowserWindow): Promise<void> {
  const deadline = Date.now() + VIEWER_LOAD_TIMEOUT_MS
  while (!(await viewerLoaded(window))) {
    if (window.isDestroyed() || Date.now() > deadline) throw new Error('PDF viewer did not finish loading')
    await new Promise((resolve) => setTimeout(resolve, VIEWER_POLL_MS))
  }
}

function createViewerWindow(): BrowserWindow {
  const window = new BrowserWindow({ show: false, webPreferences: { plugins: true, sandbox: true, partition: 'print-viewer' } })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  return window
}

export function createPrintService(scratchDir: string) {
  let active: ActivePrint | null = null

  async function finish(print: ActivePrint): Promise<void> {
    if (active === print) active = null
    if (!print.window.isDestroyed()) print.window.destroy()
    await rm(print.file, { force: true })
  }

  async function reset(): Promise<void> {
    if (active) await finish(active)
    await rm(scratchDir, { recursive: true, force: true })
    await mkdir(scratchDir, { recursive: true })
  }

  async function print(bytes: Uint8Array): Promise<void> {
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) throw new Error('Nothing to print')
    if (active) await finish(active)
    await mkdir(scratchDir, { recursive: true })
    const file = join(scratchDir, `${randomUUID()}.pdf`)
    await writeFile(file, bytes)
    const entry: ActivePrint = { window: createViewerWindow(), file }
    active = entry
    try {
      await entry.window.loadFile(file)
      await waitForViewer(entry.window)
    } catch (error) {
      await finish(entry)
      throw error
    }
    entry.window.webContents.print({ printBackground: true }, () => void finish(entry))
  }

  return { print, reset, dispose: () => (active ? finish(active) : Promise.resolve()) }
}
