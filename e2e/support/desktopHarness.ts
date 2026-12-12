import { _electron as electron, type ElectronApplication } from '@playwright/test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AppHarness } from './harness'

export interface DesktopApp extends AppHarness {
  readonly kind: 'desktop'
  electron: ElectronApplication
  userDataDir: string
}

interface SaveDialogState {
  saveDialogCalls: number
  saveDialogDefaultPaths: string[]
}

export async function launchDesktop(options: { userDataDir?: string; args?: string[] } = {}): Promise<DesktopApp> {
  const userDataDir = options.userDataDir ?? (await mkdtemp(join(tmpdir(), 'pdfedit-e2e-profile-')))
  const env = { ...process.env } as Record<string, string>
  delete env['ELECTRON_RUN_AS_NODE']

  const packagedExecutable = process.env['PDFEDIT_E2E_EXECUTABLE']
  const appArgs = packagedExecutable ? [] : ['.']

  async function start(): Promise<void> {
    harness.electron = await electron.launch({
      executablePath: packagedExecutable,
      args: [...appArgs, `--user-data-dir=${userDataDir}`, ...(options.args ?? [])],
      env
    })
    const page = await harness.electron.firstWindow()
    page.on('pageerror', (error) => harness.errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') harness.errors.push(message.text())
    })
    await page.waitForLoadState('domcontentloaded')
    harness.page = page
  }

  const harness: DesktopApp = {
    kind: 'desktop',
    errors: [],
    userDataDir,
    electron: undefined as unknown as ElectronApplication,
    page: undefined as never,

    async stubOpen(paths) {
      await harness.electron.evaluate(({ dialog }, filePaths) => {
        dialog.showOpenDialog = (async () => ({ canceled: false, filePaths })) as typeof dialog.showOpenDialog
      }, Array.isArray(paths) ? paths : [paths])
    },

    async stubSave(path) {
      await harness.electron.evaluate(({ dialog }, filePath) => {
        const state = globalThis as unknown as SaveDialogState
        state.saveDialogCalls = 0
        state.saveDialogDefaultPaths = []
        dialog.showSaveDialog = (async (options: { defaultPath?: string }) => {
          state.saveDialogCalls += 1
          state.saveDialogDefaultPaths.push(options.defaultPath ?? '')
          return filePath === null ? { canceled: true } : { canceled: false, filePath }
        }) as unknown as typeof dialog.showSaveDialog
      }, path)
    },

    saveCalls: () => harness.electron.evaluate(() => (globalThis as unknown as SaveDialogState).saveDialogCalls),

    async printHtmlToPdf(html) {
      const base64 = await harness.electron.evaluate(async ({ BrowserWindow }, source) => {
        const window = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
        await window.loadURL(`data:text/html;base64,${source}`)
        await window.webContents.executeJavaScript(
          'Promise.all([...document.images].map((image) => image.decode())).then(() => true)'
        )
        const data = await window.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true })
        window.destroy()
        return data.toString('base64')
      }, Buffer.from(html).toString('base64'))
      return Buffer.from(base64, 'base64')
    },

    async restart() {
      await harness.close()
      await start()
    },

    async close() {
      await harness.electron.close()
    }
  }

  await start()
  return harness
}

export function saveDialogDefaultPaths(app: DesktopApp): Promise<string[]> {
  return app.electron.evaluate(() => (globalThis as unknown as SaveDialogState).saveDialogDefaultPaths)
}
