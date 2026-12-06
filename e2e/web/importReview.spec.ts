import { PDFDocument } from '@cantoo/pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf, createPng } from '../support/fixtures'
import { importReviewDialog } from '../support/importReview'
import { expect, test } from '../support/webTest'
import type { WebApp } from '../support/webHarness'

async function workDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
}

async function redAtEdges(bytes: Uint8Array, pageNumber: number): Promise<{ left: number; right: number }> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 })
  const pdf = await task.promise
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1 })
  const factory = pdf.canvasFactory as {
    create(width: number, height: number): { canvas: unknown; context: CanvasRenderingContext2D }
  }
  const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({ canvasContext: context, canvas: canvas as HTMLCanvasElement, viewport }).promise
  const row = Math.floor(viewport.height / 2)
  const left = context.getImageData(4, row, 1, 1).data[0]!
  const right = context.getImageData(Math.floor(viewport.width) - 5, row, 1, 1).data[0]!
  await task.destroy()
  return { left, right }
}

async function openForm(app: WebApp, dir: string): Promise<string> {
  const form = join(dir, 'form.pdf')
  await writeFile(form, await createFormPdf())
  await app.stubOpen(form)
  await app.stubSave(form)
  await app.page.getByRole('button', { name: 'Open files' }).click()
  await expect(app.page.getByTestId('page-thumbnail')).toHaveCount(3)
  return form
}

async function chooseInsertFiles(app: WebApp, files: string[]): Promise<void> {
  const { page } = app
  await page.getByTestId('page-thumbnail').nth(2).hover()
  await page.getByRole('button', { name: 'Insert page after page 3' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('menuitem', { name: 'Pages from files' }).click()
  await (await chooser).setFiles(files)
}

async function savedPages(form: string): Promise<ReturnType<PDFDocument['getPages']>> {
  return (await PDFDocument.load(new Uint8Array(await readFile(form)))).getPages()
}

test('opening a document shows no review dialog', async ({ app }) => {
  const dir = await workDir()
  await openForm(app, dir)
  await expect(importReviewDialog(app.page)).toHaveCount(0)
})

test('creating a document from images shows no review dialog', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  await writeFile(join(dir, 'a.png'), createPng(300, 400))
  await writeFile(join(dir, 'b.png'), createPng(300, 400))
  await app.stubOpen([join(dir, 'a.png'), join(dir, 'b.png')])
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(2)
  await expect(importReviewDialog(page)).toHaveCount(0)
})

test('a PDF-only insert goes through the review and Escape cancels it', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  const form = await openForm(app, dir)
  await chooseInsertFiles(app, [form])

  const dialog = importReviewDialog(page)
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'form.pdf · page 2' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Add 3 pages' })).toBeFocused()
  await expect(dialog.getByText('1 of 3 selected')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Reset all' })).toBeDisabled()

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
})

test('rotating one scan swaps its page size and leaves the other untouched', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  const form = await openForm(app, dir)
  await writeFile(join(dir, 'a.png'), createPng(1000, 500))
  await writeFile(join(dir, 'b.png'), createPng(300, 400))
  await chooseInsertFiles(app, [join(dir, 'a.png'), join(dir, 'b.png')])

  const dialog = importReviewDialog(page)
  await expect(dialog.getByRole('button', { name: 'a.png' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('button', { name: 'b.png' })).toHaveAttribute('aria-pressed', 'false')
  await dialog.getByRole('button', { name: 'Rotate right' }).click()
  await expect(dialog.getByText('Rotated right', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'a.png, rotated right' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Reset all' })).toBeEnabled()
  await dialog.getByRole('button', { name: 'Add 2 pages' }).click()

  await expect(page.getByTestId('page-thumbnail')).toHaveCount(5)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  const pages = await savedPages(form)
  expect(pages[3]!.getSize().width).toBeCloseTo(240, 0)
  expect(pages[3]!.getSize().height).toBeCloseTo(480, 0)
  expect(pages[4]!.getSize().width).toBeCloseTo(144, 0)
  expect(pages[4]!.getSize().height).toBeCloseTo(192, 0)
})

test('flipping a scan mirrors its pixels, and Reset all restores the original', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  const form = await openForm(app, dir)
  await writeFile(join(dir, 'a.png'), createPng(1000, 500))
  await chooseInsertFiles(app, [join(dir, 'a.png')])

  const dialog = importReviewDialog(page)
  await dialog.getByRole('button', { name: 'Flip horizontally' }).click()
  await expect(dialog.getByText('Flipped', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Reset all' }).click()
  await expect(dialog.getByText('Flipped', { exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Flip horizontally' }).click()
  await dialog.getByRole('button', { name: 'Add 1 page' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(4)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()

  const flipped = await redAtEdges(new Uint8Array(await readFile(form)), 4)
  expect(flipped.left).toBeGreaterThan(flipped.right + 100)
})

test('an unchanged scan keeps its original orientation', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  const form = await openForm(app, dir)
  await writeFile(join(dir, 'a.png'), createPng(1000, 500))
  await chooseInsertFiles(app, [join(dir, 'a.png')])
  await importReviewDialog(page).getByRole('button', { name: 'Add 1 page' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(4)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  const plain = await redAtEdges(new Uint8Array(await readFile(form)), 4)
  expect(plain.right).toBeGreaterThan(plain.left + 100)
})

test('Cancel inserts nothing and a mixed pick lists every page', async ({ app }) => {
  const { page } = app
  const dir = await workDir()
  const form = await openForm(app, dir)
  await writeFile(join(dir, 'scan.png'), createPng(300, 400))
  const thumbnails = page.getByTestId('page-thumbnail')

  await chooseInsertFiles(app, [join(dir, 'scan.png'), form])
  const dialog = importReviewDialog(page)
  await expect(dialog.locator('[data-testid="import-review-grid"] button')).toHaveCount(4)
  await expect(dialog.getByRole('button', { name: 'Add 4 pages' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Rotate left' }).click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(thumbnails).toHaveCount(3)

  await chooseInsertFiles(app, [join(dir, 'scan.png'), form])
  await dialog.getByRole('button', { name: 'Select all' }).click()
  await expect(dialog.getByText('4 of 4 selected')).toBeVisible()
  await dialog.getByRole('button', { name: 'Rotate right' }).click()
  await dialog.getByRole('button', { name: 'Add 4 pages' }).click()
  await expect(thumbnails).toHaveCount(7)
})
