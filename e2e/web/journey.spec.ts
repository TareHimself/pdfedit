import { expect, test } from '@playwright/test'
import type { Browser, Locator, Page } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf, createPng, PAGE_HEIGHT_PT } from '../support/fixtures'
import { embeddedFontNames, fieldPageIndex, imageCount, pageTexts, widgetRect, type WidgetRect } from '../support/inspect'
import { blurActiveElement, dragOnPage, pageBox, ptToScreen } from '../support/page'
import { WEB_URL } from '../support/webUrl'
import { launchWeb, type WebApp } from '../support/webHarness'

const NOTHING_SELECTED = 'Select an object to edit its properties.'
const LINE_ONE = 'Hello e2e'
const LINE_TWO = 'second line'
const TEXT_BOX_EDITED = 'Hello edited'

let app: WebApp
let page: Page
let errors: string[]
let workDir: string
let pdfPath: string
let imagePath: string
let firstName: WidgetRect
let agree: WidgetRect

test.beforeAll(async ({ browser }: { browser: Browser }) => {
  workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  pdfPath = join(workDir, 'form.pdf')
  imagePath = join(workDir, 'logo.png')
  const fixture = await createFormPdf()
  await writeFile(pdfPath, fixture)
  firstName = await widgetRect(fixture, 'FirstName')
  agree = await widgetRect(fixture, 'Agree')
  await writeFile(imagePath, createPng(200, 100))
  ;app = await launchWeb(browser, WEB_URL)
  ;({ page, errors } = app)
})

test.afterAll(async () => {
  await app?.close()
})

async function objectBox(kind: string) {
  const box = await page.locator(`[data-kind="${kind}"]`).first().boundingBox()
  if (!box) throw new Error(`No ${kind} object on screen`)
  return box
}

async function openPageInView(number: number): Promise<void> {
  await page.getByTestId('page-thumbnail').nth(number - 1).click()
  await expect(page.locator('[data-page-id]').first()).toBeVisible()
}

async function chooseFont(family: string): Promise<void> {
  const input = page.locator('input[aria-label="Font"]')
  await input.click()
  await input.fill(family)
  await page.getByRole('option', { name: family, exact: true }).click()
  await expect(input).toHaveValue(family)
}

async function dragCentre(locator: Locator, dx: number, dy: number): Promise<void> {
  const box = (await locator.boundingBox())!
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 })
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 })
  await page.mouse.up()
}

function near(actual: number, expected: number, tolerance = 1.5): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance)
}

async function waitForSaved(): Promise<void> {
  await expect(page.getByText('No unsaved changes')).toBeVisible()
}

test('open, edit, save and reopen a form PDF', async () => {
  await test.step('open the PDF through the stubbed picker', async () => {
    await app.stubOpen(pdfPath)
    await app.stubSave(pdfPath)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByLabel('FirstName', { exact: true })).toBeVisible()
    await expect(page.getByText('No unsaved changes')).toBeVisible()
  })

  await test.step('Alt disables snapping while drawing a field', async () => {
    await page.getByRole('button', { name: 'Form field' }).click()
    await dragOnPage(page, 0, { xPt: 74, yPt: 300 }, { xPt: 180, yPt: 340 }, 'Alt')
    const pageRect = (await pageBox(page, 0).boundingBox())!
    const unsnapped = await objectBox('field')
    expect(unsnapped.x - pageRect.x).toBeCloseTo((74 * 96) / 72, 0)
    await page.keyboard.press('Delete')
    await expect(page.locator('[data-kind="field"]')).toHaveCount(0)
  })

  await test.step('a clicked text box has a frame and handles at once and grows while typing', async () => {
    await chooseFont('Inter')
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const at = await ptToScreen(page, 0, 330, 420)
    await page.mouse.click(at.x, at.y)
    const editor = page.getByLabel('Text box')
    await expect(editor).toBeFocused()
    await expect(page.locator('[data-handle]')).toHaveCount(6)
    await expect(page.getByTestId('move-tab')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toBeVisible()

    const empty = await objectBox('text')
    await page.keyboard.type(LINE_ONE)
    const oneLine = await objectBox('text')
    expect(oneLine.width).toBeGreaterThan(empty.width + 20)
    await expect(page.locator('[data-handle]')).toHaveCount(6)

    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type(LINE_TWO)
    await expect(editor).toHaveValue(`${LINE_ONE}\n${LINE_TWO}`)
    const twoLines = await objectBox('text')
    expect(twoLines.height).toBeGreaterThan(oneLine.height * 1.7)
    expect(await editor.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
  })

  await test.step('moving by the grip during editing keeps the caret', async () => {
    const editor = page.getByLabel('Text box')
    const before = await objectBox('text')
    await dragCentre(page.getByRole('button', { name: 'Drag to move' }), 60, 40)
    const after = await objectBox('text')
    near(after.x - before.x, 60, 3)
    near(after.y - before.y, 40, 3)
    await expect(editor).toBeFocused()
    await page.keyboard.type('!')
    await expect(editor).toHaveValue(`${LINE_ONE}\n${LINE_TWO}!`)

    const border = (await page.locator('[data-handle="e"]').boundingBox())!
    const handleGrip = { x: border.x + border.width / 2, y: border.y + border.height / 2 }
    await page.mouse.move(handleGrip.x, handleGrip.y)
    await page.mouse.down()
    await page.mouse.move(handleGrip.x - 30, handleGrip.y, { steps: 4 })
    await page.mouse.up()
    const narrower = await objectBox('text')
    expect(narrower.width).toBeLessThan(after.width - 15)
    await expect(editor).toBeFocused()
    await page.keyboard.press('Backspace')
    await expect(editor).toHaveValue(`${LINE_ONE}\n${LINE_TWO}`)
  })

  await test.step('Enter confirms, the box stays selected and moves by its body', async () => {
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Text box')).toHaveCount(0)
    await expect(page.locator('[data-kind="text"]')).toContainText(LINE_ONE)
    await expect(page.locator('[data-kind="text"]')).toContainText(LINE_TWO)
    await expect(page.locator('[data-handle]')).toHaveCount(6)
    await expect(page.getByTestId('move-tab')).toBeVisible()

    const before = await objectBox('text')
    await dragCentre(page.locator('[data-kind="text"]'), 30, 20)
    const after = await objectBox('text')
    near(after.x - before.x, 30, 3)
    near(after.y - before.y, 20, 3)
  })

  await test.step('the whole editing session is one undo step', async () => {
    await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator('[data-kind="text"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Redo' }).click()
    await page.getByRole('button', { name: 'Redo' }).click()
    await expect(page.locator('[data-kind="text"]')).toContainText(LINE_TWO)
  })

  await test.step('re-edit with a double click and confirm with Escape', async () => {
    await page.locator('[data-kind="text"]').dblclick()
    const editor = page.getByLabel('Text box')
    await expect(editor).toHaveValue(`${LINE_ONE}\n${LINE_TWO}`)
    await editor.fill(`${TEXT_BOX_EDITED}\n${LINE_TWO}`)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-kind="text"]')).toContainText(TEXT_BOX_EDITED)
    await expect(page.locator('[data-kind="text"]')).toContainText(LINE_TWO)
  })

  await test.step('typing keys do not leak to the object and an empty box is discarded', async () => {
    await page.locator('[data-kind="text"]').dblclick()
    await page.keyboard.press('Control+End')
    await page.keyboard.press('Delete')
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('[data-kind="text"]')).toHaveCount(1)
    await page.keyboard.press('Enter')

    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const at = await ptToScreen(page, 0, 100, 450)
    await page.mouse.click(at.x, at.y)
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-kind="text"]')).toHaveCount(1)
  })

  await test.step('the move tab deletes an element as one undo step', async () => {
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const at = await ptToScreen(page, 0, 100, 450)
    await page.mouse.click(at.x, at.y)
    await page.keyboard.type('temporary')
    await page.keyboard.press('Enter')
    await expect(page.locator('[data-kind="text"]')).toHaveCount(2)
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(page.locator('[data-kind="text"]')).toHaveCount(1)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator('[data-kind="text"]')).toHaveCount(2)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator('[data-kind="text"]')).toHaveCount(1)
  })

  await test.step('clicking an existing PDF input deselects and still fills it', async () => {
    await page.locator('[data-kind="text"]').click()
    await expect(page.getByText(NOTHING_SELECTED)).toBeHidden()
    await page.getByLabel('FirstName', { exact: true }).click()
    await expect(page.getByText(NOTHING_SELECTED)).toBeVisible()
    await page.getByLabel('FirstName', { exact: true }).fill('Ada')
    await page.getByLabel('Agree', { exact: true }).check()
    await expect(page.getByLabel('Agree', { exact: true })).toBeChecked()
  })

  await test.step('Escape deselects and empty space deselects', async () => {
    await page.locator('[data-kind="text"]').click()
    await expect(page.getByText(NOTHING_SELECTED)).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(page.getByText(NOTHING_SELECTED)).toBeVisible()

    await page.locator('[data-kind="text"]').click()
    const empty = await ptToScreen(page, 0, 450, 320)
    await page.mouse.click(empty.x, empty.y)
    await expect(page.getByText(NOTHING_SELECTED)).toBeVisible()
  })

  await test.step('add an image and keep its aspect ratio from a corner', async () => {
    await page.getByRole('button', { name: 'Image', exact: true }).click()
    const at = await ptToScreen(page, 0, 330, 250)
    const chooser = page.waitForEvent('filechooser')
    await page.mouse.click(at.x, at.y)
    await (await chooser).setFiles(imagePath)
    await expect(page.locator('[data-kind="image"]')).toHaveCount(1)
    await expect(page.locator('[data-handle]')).toHaveCount(4)
    await expect(page.getByTestId('move-tab')).toBeVisible()

    const before = await objectBox('image')
    expect(before.width / before.height).toBeCloseTo(2, 1)
    const handle = (await page.locator('[data-handle="se"]').boundingBox())!
    const grip = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }
    await page.mouse.move(grip.x, grip.y)
    await page.mouse.down()
    await page.mouse.move(grip.x + 30, grip.y + 8, { steps: 5 })
    await page.mouse.up()
    const after = await objectBox('image')
    expect(after.width).toBeGreaterThan(before.width + 10)
    expect(after.width / after.height).toBeCloseTo(2, 1)

    const freeHandle = (await page.locator('[data-handle="se"]').boundingBox())!
    const freeGrip = { x: freeHandle.x + freeHandle.width / 2, y: freeHandle.y + freeHandle.height / 2 }
    await page.keyboard.down('Shift')
    await page.mouse.move(freeGrip.x, freeGrip.y)
    await page.mouse.down()
    await page.mouse.move(freeGrip.x, freeGrip.y + 24, { steps: 5 })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    const free = await objectBox('image')
    expect(free.width / free.height).toBeLessThan(1.9)
  })

  await test.step('draw a field that snaps to existing fields', async () => {
    await page.getByRole('button', { name: 'Form field' }).click()
    await dragOnPage(page, 0, { xPt: 75, yPt: 197 }, { xPt: 269, yPt: 232 })
    const field = await objectBox('field')
    const pageRect = (await pageBox(page, 0).boundingBox())!
    const pxPerPt = 96 / 72
    near(field.x - pageRect.x, firstName.x * pxPerPt, 0.6)
    near(field.width, firstName.width * pxPerPt, 0.6)
    near(field.y - pageRect.y, (PAGE_HEIGHT_PT - agree.y - agree.height) * pxPerPt, 0.6)
    await expect(page.getByLabel('Field name')).toHaveValue('Field1')
    await expect(page.locator('[data-handle]')).toHaveCount(8)
  })

  await test.step('set required, multiple lines and a bundled font from the toolbar', async () => {
    await page.getByLabel('Required').check()
    await page.getByLabel('Multiple lines').check()

    await chooseFont('Noto Sans')
    await page.getByRole('button', { name: 'Bold' }).click()

    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].filter((face) => face.family.includes('Noto Sans') && face.status === 'loaded').map((f) => f.weight)
        )
      )
      .toEqual(expect.arrayContaining(['700']))
  })

  await test.step('insert a blank page and reorder', async () => {
    await page.getByTestId('page-thumbnail').first().hover()
    await page.getByRole('button', { name: 'Insert page after page 1' }).click()
    await page.getByRole('menuitem', { name: 'Blank page' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(4)

    const thumbnails = page.getByTestId('page-thumbnail')
    const moving = (await thumbnails.nth(2).boundingBox())!
    const target = (await thumbnails.nth(3).boundingBox())!
    const from = { x: moving.x + moving.width / 2, y: moving.y + moving.height / 2 }
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(from.x, from.y + 20, { steps: 4 })
    await page.mouse.move(from.x, target.y + target.height / 2, { steps: 10 })
    await page.mouse.up()
  })

  await test.step('undo and redo a filled form value with the keyboard', async () => {
    await openPageInView(4)
    const email = page.getByLabel('Email', { exact: true })
    await expect(email).toBeVisible()
    await email.fill('ada@example.com')
    await blurActiveElement(page)
    await page.keyboard.press('Control+z')
    await expect(email).toHaveValue('')
    await page.keyboard.press('Control+y')
    await expect(email).toHaveValue('ada@example.com')
    await page.keyboard.press('Control+z')
    await expect(email).toHaveValue('')
    await page.keyboard.press('Control+Shift+z')
    await expect(email).toHaveValue('ada@example.com')
  })

  await test.step('undo and redo structural edits from the toolbar', async () => {
    const thumbnails = page.getByTestId('page-thumbnail')
    await page.getByRole('button', { name: 'Undo' }).click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(thumbnails).toHaveCount(4)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(thumbnails).toHaveCount(3)
    await page.getByRole('button', { name: 'Redo' }).click()
    await expect(thumbnails).toHaveCount(4)
    await page.getByRole('button', { name: 'Redo' }).click()
    await page.getByRole('button', { name: 'Redo' }).click()
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('ada@example.com')
  })

  await test.step('Ctrl+S opens the save picker and clears the dirty flag', async () => {
    await expect(page.getByText('Edited, not saved yet')).toBeVisible()
    await blurActiveElement(page)
    await page.keyboard.press('Control+s')
    await waitForSaved()
  })

  await test.step('the saved file has everything', async () => {
    const bytes = new Uint8Array(await readFile(pdfPath))
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(4)

    const texts = await pageTexts(bytes)
    expect(texts[0]).toContain('ORIG-PAGE-1')
    expect(texts[0]).toContain(TEXT_BOX_EDITED)
    expect(texts[0]).toContain(LINE_TWO)
    expect(texts[1].trim()).toBe('')
    expect(texts[2]).toContain('ORIG-PAGE-3')
    expect(texts[3]).toContain('ORIG-PAGE-2')
    expect(texts.slice(1).join(' ')).not.toContain(TEXT_BOX_EDITED)

    const pages = doc.getPages()
    expect(imageCount(pages[0]!)).toBe(1)
    expect(pages.slice(1).map(imageCount)).toEqual([0, 0, 0])

    const form = doc.getForm()
    expect(form.getTextField('FirstName').getText()).toBe('Ada')
    expect(form.getCheckBox('Agree').isChecked()).toBe(true)
    expect(form.getTextField('Email').getText()).toBe('ada@example.com')
    expect(fieldPageIndex(doc, 'Email')).toBe(3)

    const field = form.getTextField('Field1')
    expect(fieldPageIndex(doc, 'Field1')).toBe(0)
    expect(field.isRequired()).toBe(true)
    expect(field.isMultiline()).toBe(true)
    const rect = field.acroField.getWidgets()[0]!.getRectangle()
    near(rect.x, firstName.x)
    near(rect.width, firstName.width)
    near(rect.y + rect.height, agree.y + agree.height)

    const fontNames = embeddedFontNames(doc)
    expect(fontNames.some((name) => /Noto/i.test(name) && /bold/i.test(name))).toBe(true)
    expect(fontNames.some((name) => /Inter/i.test(name))).toBe(true)
  })

  await test.step('reopen the saved file, render it and fill the new field', async () => {
    await app.stubOpen(pdfPath)
    await blurActiveElement(page)
    await page.keyboard.press('Control+o')
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(4)
    await expect(page.getByText('No unsaved changes')).toBeVisible()

    await openPageInView(1)
    const painted = await page.locator('canvas').first().evaluate(async (canvas: HTMLCanvasElement) => {
      await new Promise((resolve) => setTimeout(resolve, 500))
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let dark = 0
      for (let index = 0; index < data.length; index += 4) if (data[index]! < 128) dark += 1
      return dark
    })
    expect(painted).toBeGreaterThan(100)

    const newField = page.getByLabel('Field1', { exact: true })
    await expect(newField).toBeVisible()
    await newField.fill('second pass')
    await expect(newField).toHaveValue('second pass')
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')
    await expect(page.getByLabel('Agree', { exact: true })).toBeChecked()
  })

  expect(errors).toEqual([])
})
