import { expect } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf } from './fixtures'
import type { AppHarness } from './harness'
import { pageTexts } from './inspect'
import { blurActiveElement, ptToScreen } from './page'

export async function openEditSaveReopen(app: AppHarness): Promise<void> {
  const { page } = app
  const dir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const source = join(dir, 'form.pdf')
  const target = join(dir, 'smoke.pdf')
  await writeFile(source, await createFormPdf())

  await app.stubOpen(source)
  await app.stubSave(target)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)

  await page.getByLabel('FirstName', { exact: true }).fill('Ada')
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 200, 400)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill('smoke test')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()

  await blurActiveElement(page)
  await page.keyboard.press('Control+s')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  await expect(page.getByText('smoke.pdf')).toBeVisible()

  const saved = new Uint8Array(await readFile(target))
  expect((await pageTexts(saved))[0]).toContain('smoke test')
  expect((await PDFDocument.load(saved)).getForm().getTextField('FirstName').getText()).toBe('Ada')

  await app.stubOpen(target)
  await blurActiveElement(page)
  await page.keyboard.press('Control+o')
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  expect(app.errors).toEqual([])
}
