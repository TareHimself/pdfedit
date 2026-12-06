import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf, createPng } from '../support/fixtures'
import { imageCount, pageTexts } from '../support/inspect'
import { renderJpeg } from '../support/page'
import { expect, test } from '../support/webTest'
import { acceptImportReview } from '../support/importReview'

async function createExtraPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const label of ['EXTRA-1', 'EXTRA-2']) {
    doc.addPage([612, 792]).drawText(label, { x: 72, y: 700, size: 18, font })
  }
  return doc.save()
}

test('insert a PDF and two images in one go, then arrange them in the sidebar', async ({ app }) => {
  const { page, errors } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const formPath = join(workDir, 'form.pdf')
  await writeFile(formPath, await createFormPdf())
  await writeFile(join(workDir, 'a-extra.pdf'), await createExtraPdf())
  await writeFile(join(workDir, 'scan2.png'), createPng(1000, 500))
  const jpeg = await renderJpeg(page, 2480, 3508)
  await writeFile(join(workDir, 'scan10.jpg'), jpeg)

  await app.stubOpen(formPath)
  await app.stubSave(formPath)
  await page.getByRole('button', { name: 'Open files' }).click()
  const thumbnails = page.getByTestId('page-thumbnail')
  await expect(thumbnails).toHaveCount(3)

  await page.getByTestId('page-thumbnail').nth(2).hover()
  await page.getByRole('button', { name: 'Insert page after page 3' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('menuitem', { name: 'Pages from files' }).click()
  await (await chooser).setFiles([join(workDir, 'scan10.jpg'), join(workDir, 'scan2.png'), join(workDir, 'a-extra.pdf')])
  await acceptImportReview(page)
  await expect(thumbnails).toHaveCount(7)
  await expect(page.getByText('4 of 7 selected')).toBeVisible()
  await expect(page.locator('[data-testid="page-thumbnail"][aria-selected="true"]')).toHaveCount(4)

  await thumbnails.nth(3).click()
  await thumbnails.nth(4).click({ modifiers: ['Shift'] })
  await expect(page.getByText('2 of 7 selected')).toBeVisible()
  await page.keyboard.press('Delete')
  await expect(thumbnails).toHaveCount(5)

  await thumbnails.nth(3).click()
  await thumbnails.nth(4).click({ modifiers: ['Control'] })
  await expect(page.getByText('2 of 5 selected')).toBeVisible()
  await page.getByRole('navigation', { name: 'Pages' }).evaluate((element) => {
    element.scrollTop = 0
  })
  const moving = (await thumbnails.nth(3).boundingBox())!
  const target = (await thumbnails.nth(1).boundingBox())!
  const from = { x: moving.x + moving.width / 2, y: moving.y + moving.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y - 20, { steps: 4 })
  await page.mouse.move(from.x, target.y + target.height / 2, { steps: 10 })
  await page.mouse.up()
  await expect(page.getByText('2 of 5 selected')).toBeVisible()

  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()

  const saved = new Uint8Array(await readFile(formPath))
  const doc = await PDFDocument.load(saved)
  expect(doc.getPageCount()).toBe(5)
  const texts = await pageTexts(saved)
  expect(texts[0]).toContain('ORIG-PAGE-1')
  expect(texts[1]!.trim()).toBe('')
  expect(texts[2]!.trim()).toBe('')
  expect(texts[3]).toContain('ORIG-PAGE-2')
  expect(texts[4]).toContain('ORIG-PAGE-3')

  const pages = doc.getPages()
  expect(pages[1]!.getSize().width).toBeCloseTo(480, 0)
  expect(pages[2]!.getSize().width).toBeCloseTo(595.276, 0)
  expect(pages[2]!.getSize().height).toBeCloseTo(841.89, 0)
  expect(imageCount(pages[1]!)).toBe(1)
  expect(imageCount(pages[2]!)).toBe(1)
  expect(Buffer.from(saved).includes(jpeg)).toBe(true)
  expect(errors).toEqual([])
})

test('several images on the start screen become a new unsaved document', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const target = join(workDir, 'scans.pdf')
  await writeFile(join(workDir, 'scan2.png'), createPng(1000, 500))
  await writeFile(join(workDir, 'scan10.jpg'), await renderJpeg(page, 1700, 2200))
  await app.stubOpen([join(workDir, 'scan10.jpg'), join(workDir, 'scan2.png')])
  await app.stubSave(target)
  await page.getByRole('button', { name: 'Open files' }).click()

  await expect(page.getByTestId('page-thumbnail')).toHaveCount(2)
  await expect(page.getByText('Untitled.pdf')).toBeVisible()
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()

  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  await expect(page.getByText('scans.pdf')).toBeVisible()

  const doc = await PDFDocument.load(new Uint8Array(await readFile(target)))
  expect(doc.getPageCount()).toBe(2)
  const [first, second] = doc.getPages()
  expect(first!.getSize().width).toBeCloseTo(480, 0)
  expect(second!.getSize()).toEqual({ width: 612, height: 792 })
})
