import type { Page } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPng } from '../support/fixtures'
import { pageTexts } from '../support/inspect'
import { dragOnPage, ptToScreen } from '../support/page'
import { expect, test } from '../support/webTest'

async function addText(page: Page, xPt: number, yPt: number, text: string): Promise<void> {
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, xPt, yPt)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill(text)
  await page.keyboard.press('Escape')
}

async function addImage(page: Page, xPt: number, yPt: number, path: string): Promise<void> {
  await page.getByRole('button', { name: 'Image', exact: true }).click()
  const at = await ptToScreen(page, 0, xPt, yPt)
  const chooser = page.waitForEvent('filechooser')
  await page.mouse.click(at.x, at.y)
  await (await chooser).setFiles(path)
  await expect(page.locator('[data-kind="image"]')).toHaveCount(1)
}

async function clearSelection(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('move-tab')).toHaveCount(0)
}

test('markers show on unselected objects, Preview hides them, and the saved PDF has no marker artefacts', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const imagePath = join(workDir, 'logo.png')
  const target = join(workDir, 'markers.pdf')
  await writeFile(imagePath, createPng(120, 60))
  await app.stubSave(target)
  await page.getByRole('button', { name: 'New blank document' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(1)

  await addText(page, 100, 120, 'Marker text')
  await addImage(page, 300, 200, imagePath)
  await page.getByRole('button', { name: 'Form field' }).click()
  await dragOnPage(page, 0, { xPt: 100, yPt: 300 }, { xPt: 250, yPt: 330 })
  await addText(page, 100, 3, 'Top edge')
  await clearSelection(page)

  const markers = page.getByTestId('object-marker')
  const tags = page.getByTestId('object-marker-tag')
  await expect(markers).toHaveCount(4)
  await expect(tags).toHaveCount(4)
  await expect(tags.filter({ hasText: /^Text$/ })).toHaveCount(2)
  await expect(tags.filter({ hasText: /^Image$/ })).toHaveCount(1)
  await expect(tags.filter({ hasText: /^Field · \S+/ })).toHaveCount(1)

  const imageObject = page.locator('[data-kind="image"]')
  const imageBox = (await imageObject.boundingBox())!
  const imageMarker = (await imageObject.getByTestId('object-marker').boundingBox())!
  expect(Math.abs(imageBox.x - imageMarker.x - 5)).toBeLessThanOrEqual(1)
  expect(Math.abs(imageBox.y - imageMarker.y - 5)).toBeLessThanOrEqual(1)
  expect(Math.abs(imageMarker.width - imageBox.width - 10)).toBeLessThanOrEqual(1.5)
  const imageTag = (await imageObject.getByTestId('object-marker-tag').boundingBox())!
  expect(imageTag.y + imageTag.height).toBeLessThanOrEqual(imageBox.y)
  expect(await imageObject.getByTestId('object-marker').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe(
    'none'
  )

  const topObject = page.locator('[data-kind="text"]').filter({ hasText: 'Top edge' })
  const topBox = (await topObject.boundingBox())!
  const topTag = (await topObject.getByTestId('object-marker-tag').boundingBox())!
  expect(topTag.y).toBeGreaterThanOrEqual(topBox.y + topBox.height)

  await test.step('markers do not scale with zoom', async () => {
    await page.getByRole('button', { name: /^Zoom/ }).click()
    await page.getByRole('menuitem', { name: '200%' }).click()
    const zoomedObject = page.locator('[data-kind="image"]')
    const box = (await zoomedObject.boundingBox())!
    const marker = (await zoomedObject.getByTestId('object-marker').boundingBox())!
    expect(Math.abs(box.x - marker.x - 5)).toBeLessThanOrEqual(1)
    expect(await zoomedObject.getByTestId('object-marker-tag').evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      '10px'
    )
    await page.getByRole('button', { name: /^Zoom/ }).click()
    await page.getByRole('menuitem', { name: '100%' }).click()
  })

  await test.step('a selected object shows its frame instead of a marker', async () => {
    const textObject = page.locator('[data-kind="text"]').filter({ hasText: 'Marker text' })
    await textObject.click()
    await expect(page.getByTestId('move-tab')).toBeVisible()
    await expect(markers).toHaveCount(3)
    await expect(textObject.getByTestId('object-marker')).toHaveCount(0)
    await clearSelection(page)
    await expect(markers).toHaveCount(4)
  })

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('No unsaved changes')).toBeVisible()

  await test.step('Preview hides every editing aid and blocks editing', async () => {
    const preview = page.getByRole('button', { name: 'Preview' })
    await preview.hover()
    await expect(page.getByText('Preview (Ctrl+Shift+P)')).toBeVisible()
    const textObject = page.locator('[data-kind="text"]').filter({ hasText: 'Marker text' })
    await textObject.click()
    await expect(page.getByTestId('move-tab')).toBeVisible()

    await preview.click()
    await expect(preview).toHaveAttribute('aria-pressed', 'true')
    await expect(markers).toHaveCount(0)
    await expect(tags).toHaveCount(0)
    await expect(page.locator('[data-handle]')).toHaveCount(0)
    await expect(page.getByTestId('move-tab')).toHaveCount(0)
    await expect(page.getByText('No unsaved changes')).toBeVisible()
    for (const name of ['Select', 'Text', 'Form field', 'Image']) {
      await expect(page.getByRole('button', { name, exact: true })).toBeDisabled()
    }
    await expect(page.locator('input[aria-label="Font"]')).toBeDisabled()

    const before = (await textObject.boundingBox())!
    await dragOnPage(page, 0, { xPt: 105, yPt: 125 }, { xPt: 205, yPt: 225 })
    await page.mouse.dblclick(before.x + 5, before.y + 5)
    await expect(page.getByLabel('Text box')).toHaveCount(0)
    await expect(page.getByTestId('move-tab')).toHaveCount(0)
    expect(await textObject.boundingBox()).toEqual(before)
    await expect(page.getByText('No unsaved changes')).toBeVisible()
  })

  await test.step('form fields stay fillable in Preview and Escape leaves it', async () => {
    const fieldName = (await page.locator('[data-kind="field"]').getByLabel(/./).first().getAttribute('aria-label'))!
    await page.getByLabel(fieldName, { exact: true }).fill('typed in preview')
    await expect(page.getByLabel(fieldName, { exact: true })).toHaveValue('typed in preview')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'false')
    await expect(markers).toHaveCount(4)
  })

  await test.step('Ctrl+Shift+P toggles Preview', async () => {
    await page.locator('body').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('Control+Shift+P')
    await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Control+Shift+P')
    await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'false')
  })

  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  const saved = new Uint8Array(await readFile(target))
  const text = (await pageTexts(saved))[0]!
  expect(text).toContain('Marker text')
  expect(text).not.toMatch(/Field ·|Image|Text(?! )/)
  expect((await PDFDocument.load(saved)).getForm().getFields()).toHaveLength(1)
})
