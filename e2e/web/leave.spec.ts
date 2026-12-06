import type { Page } from '@playwright/test'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf } from '../support/fixtures'
import { pageTexts } from '../support/inspect'
import { ptToScreen } from '../support/page'
import type { WebApp } from '../support/webHarness'
import { expect, test } from '../support/webTest'

async function workFile(): Promise<{ dir: string; path: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const path = join(dir, 'form.pdf')
  await writeFile(path, await createFormPdf())
  return { dir, path }
}

async function openForm(app: WebApp, path: string): Promise<void> {
  await app.stubOpen(path)
  await app.page.getByRole('button', { name: 'Open files' }).click()
  await expect(app.page.getByTestId('page-thumbnail')).toHaveCount(3)
}

async function addText(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 200, 400)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill(text)
  await page.keyboard.press('Escape')
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
}

const startScreen = (page: Page) => page.getByRole('heading', { name: 'Open a PDF to start editing' })
const leaveDialog = (page: Page) => page.getByRole('dialog', { name: 'Leave this document?' })

test('Back with no unsaved changes leaves at once without a dialog', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await page.getByRole('button', { name: 'Back to start' }).click()
  await expect(startScreen(page)).toBeVisible()
  await expect(leaveDialog(page)).toHaveCount(0)
})

test('Back with unsaved changes asks, and Keep editing stays in the document', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await addText(page, 'keep me')
  await page.getByRole('button', { name: 'Back to start' }).click()
  await expect(leaveDialog(page)).toBeVisible()
  await expect(leaveDialog(page)).toContainText('form.pdf has changes that are not saved')
  await leaveDialog(page).getByRole('button', { name: 'Keep editing' }).click()
  await expect(leaveDialog(page)).toBeHidden()
  await expect(page.locator('[data-kind="text"]')).toContainText('keep me')
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
})

test('the leave dialog focuses Keep editing and Escape keeps editing', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await addText(page, 'still here')
  await page.getByRole('button', { name: 'Back to start' }).click()
  await expect(leaveDialog(page).getByRole('button', { name: 'Keep editing' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(leaveDialog(page)).toBeHidden()
  await expect(page.locator('[data-kind="text"]')).toContainText('still here')
})

test('Leave without saving discards the edits and returns to the start screen', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await addText(page, 'gone')
  await page.getByRole('button', { name: 'Back to start' }).click()
  await leaveDialog(page).getByRole('button', { name: 'Leave without saving' }).click()
  await expect(startScreen(page)).toBeVisible()
})

test('Save, then leave saves through the picker and leaves only when it succeeded', async ({ app }) => {
  const { page } = app
  const { dir, path } = await workFile()
  const target = join(dir, 'kept.pdf')
  await openForm(app, path)
  await addText(page, 'keep this text')

  await app.stubSave(null)
  await page.getByRole('button', { name: 'Back to start' }).click()
  await leaveDialog(page).getByRole('button', { name: 'Save, then leave' }).click()
  await expect.poll(() => app.saveCalls()).toBe(1)
  await expect(leaveDialog(page)).toBeHidden()
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  await expect(startScreen(page)).toHaveCount(0)

  await app.stubSave(target)
  await page.getByRole('button', { name: 'Back to start' }).click()
  await leaveDialog(page).getByRole('button', { name: 'Save, then leave' }).click()
  await expect(startScreen(page)).toBeVisible()
  expect((await pageTexts(new Uint8Array(await readFile(target))))[0]).toContain('keep this text')
})

test('the next document starts with clean editor state after leaving', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await addText(page, 'first document')
  await page.getByRole('button', { name: 'Preview' }).click()
  await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Back to start' }).click()
  await leaveDialog(page).getByRole('button', { name: 'Leave without saving' }).click()
  await expect(startScreen(page)).toBeVisible()

  await openForm(app, (await workFile()).path)
  await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled()
  await expect(page.locator('[data-kind="text"]')).toHaveCount(0)
  await expect(page.getByText('No unsaved changes')).toBeVisible()
  await expect(page.getByText('Select an object to edit its properties.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('closing the tab with unsaved changes is guarded by the browser', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  await addText(page, 'unsaved')
  const prompted = page.waitForEvent('dialog')
  void page.close({ runBeforeUnload: true })
  const dialog = await prompted
  expect(dialog.type()).toBe('beforeunload')
  await dialog.dismiss()
  expect(page.isClosed()).toBe(false)
})

test('closing the tab with nothing unsaved is not guarded', async ({ app }) => {
  const { page } = app
  await openForm(app, (await workFile()).path)
  let prompted = false
  page.on('dialog', () => {
    prompted = true
  })
  await page.close({ runBeforeUnload: true })
  expect(prompted).toBe(false)
})
