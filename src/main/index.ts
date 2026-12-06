import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { IpcChannel, type BridgeFile } from '@shared/ipc'
import type { DraftWrite, FileFingerprint } from '@shared/drafts'
import type { FontInfo } from '@shared/platform'
import { createDraftStore } from './draftStore'
import { createPrintService } from './printService'
import { scanSystemFonts } from './systemFonts'

const devUrl = process.env['ELECTRON_RENDERER_URL']
const pdfFilter = { name: 'PDF', extensions: ['pdf'] }
const imageFilter = { name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }
const knownPaths = new Set<string>()
const systemFontPaths = new Set<string>()

let mainWindow: BrowserWindow | null = null
let rendererAcceptsOpenRequests = false
const pendingOpenPaths: string[] = []

function pdfPathFromArgs(args: string[]): string | undefined {
  return args.find((arg) => extname(arg).toLowerCase() === '.pdf')
}

const FLUSH_TIMEOUT_MS = 5000

let draftStore: ReturnType<typeof createDraftStore>
let printService: ReturnType<typeof createPrintService>
let closeFlushed = false
let closing = false

async function fingerprintOf(path: string): Promise<FileFingerprint> {
  const info = await stat(path)
  return { size: info.size, mtimeMs: info.mtimeMs }
}

async function readBridgeFile(path: string): Promise<BridgeFile> {
  const bytes = await readFile(path)
  knownPaths.add(path)
  return { name: basename(path), bytes: new Uint8Array(bytes), path, fingerprint: await fingerprintOf(path) }
}

function requestRendererFlush(window: BrowserWindow): Promise<void> {
  return new Promise((resolve) => {
    const finish = (): void => {
      clearTimeout(timer)
      ipcMain.removeListener(IpcChannel.draftsFlushed, finish)
      resolve()
    }
    const timer = setTimeout(finish, FLUSH_TIMEOUT_MS)
    ipcMain.once(IpcChannel.draftsFlushed, finish)
    window.webContents.send(IpcChannel.draftsFlushRequest)
  })
}

async function writeDraft(draft: DraftWrite<string>): Promise<void> {
  const trusted = draft.handle !== null && (knownPaths.has(draft.handle) || (await draftStore.originPath(draft.id)) === draft.handle)
  await draftStore.write({ ...draft, handle: trusted ? draft.handle : null })
}

async function readDraft(id: string) {
  const record = await draftStore.read(id)
  if (record?.handle && !record.originalChanged) knownPaths.add(record.handle)
  return record
}

async function sendOpenRequest(path: string): Promise<void> {
  if (!mainWindow || !rendererAcceptsOpenRequests) {
    pendingOpenPaths.push(path)
    return
  }
  mainWindow.webContents.send(IpcChannel.openRequest, await readBridgeFile(path))
}

let systemFontsPromise: Promise<FontInfo[]> | null = null

function listSystemFonts(): Promise<FontInfo[]> {
  systemFontsPromise ??= scanSystemFonts(join(app.getPath('userData'), 'system-fonts.json')).then((fonts) => {
    for (const font of fonts) systemFontPaths.add(font.id)
    return fonts
  })
  return systemFontsPromise
}

function registerIpc(): void {
  ipcMain.on(IpcChannel.openRequestReady, () => {
    rendererAcceptsOpenRequests = true
    for (const path of pendingOpenPaths.splice(0)) void sendOpenRequest(path)
  })

  ipcMain.handle(IpcChannel.openFiles, async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [pdfFilter, imageFilter]
    })
    return result.canceled ? [] : Promise.all(result.filePaths.map(readBridgeFile))
  })

  ipcMain.handle(
    IpcChannel.saveFile,
    async (_event, bytes: Uint8Array, suggestedName: string, startPath: string | null) => {
      const name = basename(suggestedName)
      const result = await dialog.showSaveDialog({
        defaultPath: startPath ? join(dirname(startPath), name) : name,
        filters: [pdfFilter]
      })
      if (result.canceled || !result.filePath) return null
      await writeFile(result.filePath, bytes)
      knownPaths.add(result.filePath)
      return {
        name: basename(result.filePath),
        bytes,
        path: result.filePath,
        fingerprint: await fingerprintOf(result.filePath)
      } satisfies BridgeFile
    }
  )

  ipcMain.handle(IpcChannel.draftsList, () => draftStore.list())
  ipcMain.handle(IpcChannel.draftsWrite, (_event, draft: DraftWrite<string>) => writeDraft(draft))
  ipcMain.handle(IpcChannel.draftsRead, (_event, id: string) => readDraft(id))
  ipcMain.handle(IpcChannel.draftsDelete, (_event, id: string) => draftStore.remove(id))

  ipcMain.handle(IpcChannel.printPdf, (_event, bytes: Uint8Array) => printService.print(bytes))

  ipcMain.handle(IpcChannel.listFonts, listSystemFonts)

  ipcMain.handle(IpcChannel.loadFont, async (_event, fontId: string) => {
    if (!systemFontPaths.has(fontId)) throw new Error('Unknown font')
    return new Uint8Array(await readFile(fontId))
  })
}

function applyContentSecurityPolicy(): void {
  if (devUrl) return
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self'"
        ]
      }
    })
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#15171c',
    show: false,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault())
  mainWindow.on('close', (event) => {
    if (closeFlushed || !mainWindow || mainWindow.webContents.isCrashed()) return
    event.preventDefault()
    if (closing) return
    closing = true
    const window = mainWindow
    void requestRendererFlush(window).then(() => {
      closeFlushed = true
      if (!window.isDestroyed()) window.close()
    })
  })
  mainWindow.on('closed', () => {
    mainWindow = null
    rendererAcceptsOpenRequests = false
    void printService.dispose()
  })

  if (devUrl) void mainWindow.loadURL(devUrl)
  else void mainWindow.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow?.isMinimized()) mainWindow.restore()
    mainWindow?.focus()
    const path = pdfPathFromArgs(argv.slice(1))
    if (path) void sendOpenRequest(path)
  })

  void app.whenReady().then(() => {
    draftStore = createDraftStore(join(app.getPath('userData'), 'drafts'))
    printService = createPrintService(join(app.getPath('userData'), 'print'))
    void printService.reset()
    registerIpc()
    applyContentSecurityPolicy()
    const initialPath = pdfPathFromArgs(process.argv.slice(1))
    if (initialPath) pendingOpenPaths.push(initialPath)
    createWindow()
  })

  app.on('window-all-closed', () => app.quit())
}
