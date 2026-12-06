import { expect, type Locator } from '@playwright/test'
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DesktopApp } from './desktopHarness'
import { createFormPdf } from './fixtures'
import type { AppHarness } from './harness'
import { pageTexts } from './inspect'
import { dragOnPage, ptToScreen } from './page'
import { capturedPrints, holdRasterPreparation, holdViewerPreparation, stubPrintDialog } from './printCapture'
import { failViewerLoad, holdViewerLoad, printScratchFiles, stubSystemPrint, systemPrints, windowCount } from './systemPrint'
import { acceptImportReview } from './importReview'

const PRINT_TEXT = 'PRINTED-TEXT-BOX'
const EXPECTED_SIZES = [
  [612, 792],
  [842, 595],
  [300, 400],
  [612, 792],
  [612, 792]
]
const APP_UI_TEXT = /Edited, not saved yet|Open files|Preparing \d+ pages/

interface KeyLog {
  __keyDefaultPrevented: boolean[]
}

interface EditedDocument {
  formPath: string
  formBytes: Uint8Array
  printButton: Locator
}

async function createMixedSizePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  doc.addPage([842, 595]).drawText('EXTRA-LANDSCAPE', { x: 72, y: 500, size: 24, font })
  doc.addPage([300, 400]).drawText('EXTRA-SMALL', { x: 30, y: 350, size: 18, font })
  return doc.save()
}

function sizesOf(doc: PDFDocument): number[][] {
  return doc.getPages().map((page) => [Math.round(page.getWidth()), Math.round(page.getHeight())])
}

async function editDocument(app: AppHarness): Promise<EditedDocument> {
  const { page } = app
  const dir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const formPath = join(dir, 'form.pdf')
  const extraPath = join(dir, 'extra.pdf')
  const formBytes = await createFormPdf()
  await writeFile(formPath, formBytes)
  await writeFile(extraPath, await createMixedSizePdf())

  await app.stubOpen(formPath)
  await app.stubSave(join(dir, 'never-saved.pdf'))
  await page.getByRole('button', { name: 'Open files' }).click()
  const thumbnails = page.getByTestId('page-thumbnail')
  await expect(thumbnails).toHaveCount(3)

  await page.getByLabel('FirstName', { exact: true }).fill('Ada')
  await page.getByRole('button', { name: 'Form field' }).click()
  await dragOnPage(page, 0, { xPt: 72, yPt: 300 }, { xPt: 272, yPt: 324 })
  await expect(page.getByLabel('Field name')).toHaveValue('Field1')
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 200, 400)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill(PRINT_TEXT)
  await page.keyboard.press('Escape')

  await thumbnails.nth(0).hover()
  await page.getByRole('button', { name: 'Insert page after page 1' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('menuitem', { name: 'Pages from files' }).click()
  await (await chooser).setFiles(extraPath)
  await acceptImportReview(page)
  await expect(thumbnails).toHaveCount(5)
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()

  await page.evaluate(() => {
    const log = window as unknown as KeyLog
    log.__keyDefaultPrevented = []
    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey && event.key === 'p') log.__keyDefaultPrevented.push(event.defaultPrevented)
    })
  })

  const printButton = page.getByRole('button', { name: 'Print' })
  await expect(printButton).toBeEnabled()
  await printButton.hover()
  await expect(page.getByRole('tooltip').filter({ hasText: 'Ctrl+P' })).toBeVisible()
  return { formPath, formBytes, printButton }
}

async function printWhilePreparing(app: AppHarness, edited: EditedDocument, release: () => Promise<void>): Promise<void> {
  const { page } = app
  await page.mouse.click(5, 300)
  await page.keyboard.press('Control+p')
  const notice = page.getByRole('status').filter({ hasText: 'Preparing 5 pages to print' })
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('Your edits are included. Nothing is saved to the file.')
  await expect(edited.printButton).toBeDisabled()
  await release()
  await expect(notice).toHaveCount(0)
  await expect(edited.printButton).toBeEnabled()
  expect(await page.evaluate(() => (window as unknown as KeyLog).__keyDefaultPrevented)).toEqual([true])
}

async function expectBakedDocument(bytes: Uint8Array): Promise<void> {
  const doc = await PDFDocument.load(bytes)
  expect(sizesOf(doc)).toEqual(EXPECTED_SIZES)
  expect(doc.getForm().getTextField('FirstName').getText()).toBe('Ada')
  expect(doc.getForm().getTextField('Field1').acroField.getWidgets()).toHaveLength(1)
  const texts = await pageTexts(bytes)
  expect(texts[0]).toContain('ORIG-PAGE-1')
  expect(texts[0]).toContain(PRINT_TEXT)
  expect(texts[1]).toContain('EXTRA-LANDSCAPE')
  expect(texts[2]).toContain('EXTRA-SMALL')
  expect(texts[3]).toContain('ORIG-PAGE-2')
  expect(texts[4]).toContain('ORIG-PAGE-3')
  expect(texts.join(' ')).not.toMatch(/Field\s*·|\bText\s+PRINTED/)
}

async function expectUntouched(app: AppHarness, edited: EditedDocument): Promise<void> {
  const { page } = app
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  expect(await app.saveCalls()).toBe(0)
  expect(Buffer.from(await readFile(edited.formPath)).equals(Buffer.from(edited.formBytes))).toBe(true)
}

export async function rasterPrintJourney(app: AppHarness): Promise<void> {
  const { page } = app
  const edited = await editDocument(app)
  await stubPrintDialog(page)
  await printWhilePreparing(app, edited, await holdRasterPreparation(page))

  await expect.poll(async () => (await capturedPrints(page)).length).toBe(1)
  const prints = await capturedPrints(page)
  expect(prints).toHaveLength(1)
  const printed = prints[0]!
  if (printed.route !== 'raster') throw new Error('Expected the raster route')

  await expectBakedDocument(new Uint8Array(printed.pdf))
  expect(printed.sheetCount).toBe(5)
  expect(printed.imageWidths[0]).toBeGreaterThanOrEqual((612 / 72) * 200)
  expect(printed.pageCss).toContain('margin:0')
  await expectUntouched(app, edited)

  const preview = page.getByRole('button', { name: 'Preview' })
  await preview.click()
  await expect(preview).toHaveAttribute('aria-pressed', 'true')
  await edited.printButton.click()
  await expect.poll(async () => (await capturedPrints(page)).length).toBe(2)
  await preview.click()

  const real = await PDFDocument.load(await app.printHtmlToPdf(printed.html))
  expect(sizesOf(real)).toEqual(EXPECTED_SIZES)
}

export async function viewerPrintJourney(app: AppHarness): Promise<void> {
  const { page } = app
  expect(await page.evaluate(() => navigator.pdfViewerEnabled)).toBe(true)
  const edited = await editDocument(app)
  await stubPrintDialog(page)
  await printWhilePreparing(app, edited, await holdViewerPreparation(page))

  await expect.poll(async () => (await capturedPrints(page)).length).toBe(1)
  const printed = (await capturedPrints(page))[0]!
  if (printed.route !== 'viewer') throw new Error('Expected the viewer route')

  expect(printed.frameSrc).toMatch(/^blob:/)
  expect(printed.frameHidden).toBe(true)
  expect(Buffer.from(printed.viewerPdf).equals(Buffer.from(printed.pdf))).toBe(true)
  await expectBakedDocument(new Uint8Array(printed.viewerPdf))
  await expect(page.locator('iframe')).toHaveCount(0)
  await expectUntouched(app, edited)

  await edited.printButton.click()
  await expect.poll(async () => (await capturedPrints(page)).length).toBe(2)
}

export async function systemPrintJourney(app: DesktopApp): Promise<void> {
  const { page } = app
  const edited = await editDocument(app)
  await stubSystemPrint(app, 'printed')
  const windowsBefore = await windowCount(app)
  await printWhilePreparing(app, edited, await holdViewerLoad(app))

  await expect.poll(async () => (await systemPrints(app)).length).toBe(1)
  const printed = (await systemPrints(app))[0]!
  expect(printed.url).toMatch(/\/print\/[0-9a-f-]+\.pdf$/)
  expect(printed.visible).toBe(false)
  expect(printed.scratchFiles).toHaveLength(1)

  const output = new Uint8Array(printed.pdf)
  expect(sizesOf(await PDFDocument.load(output))).toEqual(EXPECTED_SIZES)
  const texts = await pageTexts(output)
  expect(texts).toHaveLength(5)
  for (const text of texts) expect(text.trim().length).toBeGreaterThan(0)
  expect(texts[0]).toContain('ORIG-PAGE-1')
  expect(texts[0]).toContain('Ada')
  expect(texts[0]).toContain(PRINT_TEXT)
  expect(texts[1]).toContain('EXTRA-LANDSCAPE')
  expect(texts[2]).toContain('EXTRA-SMALL')
  expect(texts[3]).toContain('ORIG-PAGE-2')
  expect(texts[4]).toContain('ORIG-PAGE-3')
  expect(texts.join(' ')).not.toMatch(APP_UI_TEXT)

  await expect.poll(() => printScratchFiles(app)).toEqual([])
  await expect.poll(() => windowCount(app)).toBe(windowsBefore)
  expect(await page.evaluate(() => document.querySelectorAll('iframe').length)).toBe(0)
  await expectUntouched(app, edited)

  await stubSystemPrint(app, 'cancelled')
  await edited.printButton.click()
  await expect(edited.printButton).toBeEnabled()
  await expect.poll(() => printScratchFiles(app)).toEqual([])
  await expect.poll(() => windowCount(app)).toBe(windowsBefore)
  await expect(page.getByRole('status').filter({ hasText: 'Preparing' })).toHaveCount(0)
  await expectUntouched(app, edited)
}

export async function fallbackPrintJourney(app: DesktopApp): Promise<void> {
  const { page } = app
  const edited = await editDocument(app)
  await failViewerLoad(app)
  await stubPrintDialog(page)
  await printWhilePreparing(app, edited, await holdRasterPreparation(page))

  await expect.poll(async () => (await capturedPrints(page)).length).toBe(1)
  const printed = (await capturedPrints(page))[0]!
  expect(printed.route).toBe('raster')
  await expectBakedDocument(new Uint8Array(printed.pdf))
  await expect.poll(() => printScratchFiles(app)).toEqual([])
  await expectUntouched(app, edited)
}
