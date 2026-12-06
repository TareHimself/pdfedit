import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf } from '../support/fixtures'
import { pageTexts } from '../support/inspect'
import { dragOnPage, ptToScreen } from '../support/page'
import { expect, test } from '../support/webTest'

test('Save on a new blank document opens the save picker every time', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const target = join(workDir, 'fresh.pdf')
  await app.stubSave(target)
  await page.getByRole('button', { name: 'New blank document' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(1)
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()

  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 100, 100)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill('first save')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  await expect(page.getByText('fresh.pdf')).toBeVisible()
  expect(await app.saveCalls()).toBe(1)
  expect((await stat(target)).size).toBeGreaterThan(0)
  expect((await PDFDocument.load(await readFile(target))).getPageCount()).toBe(1)

  await page.getByRole('button', { name: 'Form field' }).click()
  await dragOnPage(page, 0, { xPt: 100, yPt: 200 }, { xPt: 250, yPt: 230 })
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  expect(await app.saveCalls()).toBe(2)

  const saved = new Uint8Array(await readFile(target))
  expect((await pageTexts(saved))[0]).toContain('first save')
  expect((await PDFDocument.load(saved)).getForm().getFields()).toHaveLength(1)
})

test('dropping a PDF on the start screen opens it', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const dropped = join(workDir, 'dropped.pdf')
  await writeFile(dropped, await createFormPdf())
  const base64 = (await readFile(dropped)).toString('base64')
  await page.getByText('Open a PDF to start editing').waitFor()
  await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    const transfer = new DataTransfer()
    transfer.items.add(new File([bytes], 'dropped.pdf', { type: 'application/pdf' }))
    const zone = document.querySelector('.mantine-Dropzone-root')!
    for (const type of ['dragenter', 'dragover', 'drop']) {
      zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }))
    }
  }, base64)
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await expect(page.getByText('dropped.pdf')).toBeVisible()
  await expect(page.getByLabel('FirstName', { exact: true })).toBeVisible()
})

test('Save on an opened file always asks, never touches the original, and follows the saved name', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const original = join(workDir, 'original.pdf')
  const first = join(workDir, 'first.pdf')
  const second = join(workDir, 'second.pdf')
  const bytes = await createFormPdf()
  await writeFile(original, bytes)
  await app.stubOpen(original)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)

  await page.getByLabel('FirstName', { exact: true }).fill('Ada')
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  await app.stubSave(first)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  await expect(page.getByText('first.pdf')).toBeVisible()
  expect(await app.saveCalls()).toBe(1)
  expect(new Uint8Array(await readFile(original))).toEqual(bytes)

  await page.getByLabel('FirstName', { exact: true }).fill('Grace')
  await app.stubSave(second)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('second.pdf')).toBeVisible()
  expect(await app.saveCalls()).toBe(1)
  expect(new Uint8Array(await readFile(original))).toEqual(bytes)
  expect((await PDFDocument.load(await readFile(first))).getForm().getTextField('FirstName').getText()).toBe('Ada')
  expect((await PDFDocument.load(await readFile(second))).getForm().getTextField('FirstName').getText()).toBe('Grace')
})

test('cancelling the save picker leaves the document unsaved', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const original = join(workDir, 'original.pdf')
  const bytes = await createFormPdf()
  await writeFile(original, bytes)
  await app.stubOpen(original)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await page.getByLabel('FirstName', { exact: true }).fill('Ada')
  await app.stubSave(null)
  await page.keyboard.press('Control+s')
  await expect.poll(() => app.saveCalls()).toBe(1)
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  await expect(page.getByText('original.pdf')).toBeVisible()
  expect(new Uint8Array(await readFile(original))).toEqual(bytes)
})

test('without a save picker the document downloads and counts as saved', async ({ app }) => {
  const { page } = app
  await page.evaluate(() => {
    ;(window as unknown as Record<string, unknown>)['showSaveFilePicker'] = undefined
  })
  await page.getByRole('button', { name: 'New blank document' }).click()
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 100, 100)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill('downloaded')
  await page.keyboard.press('Escape')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Untitled.pdf')
  const saved = new Uint8Array(await readFile((await file.path())!))
  expect((await pageTexts(saved))[0]).toContain('downloaded')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
})

test('without a file picker the browser file chooser opens files', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const path = join(workDir, 'chosen.pdf')
  await writeFile(path, await createFormPdf())
  await page.evaluate(() => {
    ;(window as unknown as Record<string, unknown>)['showOpenFilePicker'] = undefined
  })
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Open files' }).click()
  await (await chooser).setFiles(path)
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await expect(page.getByText('chosen.pdf')).toBeVisible()
})

test('the save picker opens before the PDF is built, and a failed build leaves the file untouched', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const target = join(workDir, 'existing.pdf')
  await writeFile(target, 'previous contents')
  await app.stubSave(target)
  await page.getByRole('button', { name: 'New blank document' }).click()
  await page.evaluate(() => {
    window.Worker = class {
      constructor() {
        throw new Error('worker unavailable')
      }
    } as unknown as typeof Worker
  })

  await page.keyboard.press('Control+s')
  await expect(page.getByText('worker unavailable')).toBeVisible()
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  expect(await app.saveCalls()).toBe(1)
  expect(await readFile(target, 'utf8')).toBe('previous contents')
})

test('editing during a save stays unsaved, and saving again meanwhile opens no second picker', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const target = join(workDir, 'during.pdf')
  await app.stubSave(target)
  await page.evaluate(() => {
    const w = window as unknown as { showSaveFilePicker(): Promise<unknown>; releasePicker(): void }
    const pick = w.showSaveFilePicker
    const released = new Promise<void>((resolve) => {
      w.releasePicker = resolve
    })
    w.showSaveFilePicker = async () => {
      const handle = await pick()
      await released
      return handle
    }
  })
  await page.getByRole('button', { name: 'New blank document' }).click()
  await page.keyboard.press('Control+s')
  await expect.poll(() => app.saveCalls()).toBe(1)

  await page.getByRole('button', { name: 'Form field' }).click()
  await dragOnPage(page, 0, { xPt: 100, yPt: 200 }, { xPt: 250, yPt: 230 })
  await page.keyboard.press('Control+s')
  await page.evaluate(() => (window as unknown as { releasePicker(): void }).releasePicker())

  await expect(page.getByText('during.pdf')).toBeVisible()
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  expect(await app.saveCalls()).toBe(1)
  expect((await PDFDocument.load(await readFile(target))).getForm().getFields()).toHaveLength(0)

  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  expect((await PDFDocument.load(await readFile(target))).getForm().getFields()).toHaveLength(1)
})
