import type { Browser, BrowserContext } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import type { AppHarness } from './harness'

export interface WebApp extends AppHarness {
  readonly kind: 'web'
}

interface PickerState {
  openPaths: string[]
  savePath: string | null
  saveCalls: number
}

type PickerWindow = Window & {
  __picker: PickerState
  __readFile(path: string): Promise<string>
  __writeFile(path: string, base64: string): Promise<void>
  __basename(path: string): Promise<string>
}

function installPickerStubs(): void {
  const w = window as unknown as PickerWindow & Record<string, unknown>
  w.__picker = { openPaths: [], savePath: null, saveCalls: 0 }
  const fromBase64 = (data: string): Uint8Array => Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
  const toBase64 = (bytes: Uint8Array): string => {
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  }

  w['showOpenFilePicker'] = async () =>
    Promise.all(
      w.__picker.openPaths.map(async (path) => {
        const name = await w.__basename(path)
        const type = name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'
        const file = new File([fromBase64(await w.__readFile(path)) as BlobPart], name, { type })
        return { kind: 'file', name, getFile: async () => file }
      })
    )

  w['showSaveFilePicker'] = async () => {
    w.__picker.saveCalls += 1
    const path = w.__picker.savePath
    if (path === null) throw new DOMException('The user aborted a request.', 'AbortError')
    return {
      kind: 'file',
      name: await w.__basename(path),
      createWritable: async () => {
        const chunks: Uint8Array[] = []
        return {
          write: async (data: BufferSource) => {
            const view = ArrayBuffer.isView(data) ? data : new Uint8Array(data)
            chunks.push(new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice())
          },
          close: async () => {
            const merged = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
            let offset = 0
            for (const chunk of chunks) {
              merged.set(chunk, offset)
              offset += chunk.length
            }
            await w.__writeFile(path, toBase64(merged))
          }
        }
      }
    }
  }
}

export async function launchWeb(browser: Browser, baseURL: string): Promise<WebApp> {
  const context: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.exposeFunction('__readFile', async (path: string) => (await readFile(path)).toString('base64'))
  await context.exposeFunction('__writeFile', (path: string, base64: string) => writeFile(path, Buffer.from(base64, 'base64')))
  await context.exposeFunction('__basename', (path: string) => basename(path))
  await context.addInitScript(installPickerStubs)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })

  const harness: WebApp = {
    kind: 'web',
    errors,
    page,

    stubOpen: (paths) =>
      harness.page.evaluate((openPaths) => {
        ;(window as unknown as PickerWindow).__picker.openPaths = openPaths
      }, Array.isArray(paths) ? paths : [paths]),

    stubSave: (path) =>
      harness.page.evaluate((savePath) => {
        const picker = (window as unknown as PickerWindow).__picker
        picker.savePath = savePath
        picker.saveCalls = 0
      }, path),

    saveCalls: () => harness.page.evaluate(() => (window as unknown as PickerWindow).__picker.saveCalls),

    async printHtmlToPdf(html) {
      const printPage = await context.newPage()
      await printPage.setContent(html)
      await printPage.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
      const pdf = await printPage.pdf({ preferCSSPageSize: true, printBackground: true })
      await printPage.close()
      return pdf
    },

    async restart() {
      await harness.page.reload()
    },

    async close() {
      await context.close()
    }
  }

  await page.goto(baseURL)
  return harness
}
