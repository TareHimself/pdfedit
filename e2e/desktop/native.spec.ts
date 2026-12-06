import { expect, test } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchDesktop, saveDialogDefaultPaths } from '../support/desktopHarness'
import { createFormPdf } from '../support/fixtures'
import { embeddedFontNames } from '../support/inspect'
import { ptToScreen } from '../support/page'

async function workDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
}

test('the native save dialog starts in the opened file and follows the saved name', async () => {
  const dir = await workDir()
  const original = join(dir, 'original.pdf')
  const first = join(dir, 'first.pdf')
  const bytes = await createFormPdf()
  await writeFile(original, bytes)
  const app = await launchDesktop()
  try {
    const { page } = app
    await app.stubOpen(original)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await page.getByLabel('FirstName', { exact: true }).fill('Ada')

    await app.stubSave(first)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('first.pdf')).toBeVisible()
    expect((await saveDialogDefaultPaths(app))[0]).toBe(original)

    await page.getByLabel('FirstName', { exact: true }).fill('Grace')
    await app.stubSave(join(dir, 'second.pdf'))
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByText('second.pdf')).toBeVisible()
    expect((await saveDialogDefaultPaths(app))[0]).toBe(first)
    expect(new Uint8Array(await readFile(original))).toEqual(bytes)
  } finally {
    await app.close()
  }
})

test('a new document offers Untitled.pdf in the native save dialog and cancelling leaves it unsaved', async () => {
  const app = await launchDesktop()
  try {
    const { page } = app
    await page.getByRole('button', { name: 'New blank document' }).click()
    await app.stubSave(null)
    await page.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => app.saveCalls()).toBe(1)
    expect(await saveDialogDefaultPaths(app)).toEqual(['Untitled.pdf'])
    await expect(page.getByText('Edited, not saved yet')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('cancelling the native open dialog changes nothing', async () => {
  const app = await launchDesktop()
  try {
    const { page } = app
    await app.electron.evaluate(({ dialog }) => {
      dialog.showOpenDialog = (async () => ({ canceled: true, filePaths: [] })) as typeof dialog.showOpenDialog
    })
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByRole('heading', { name: 'Open a PDF to start editing' })).toBeVisible()
  } finally {
    await app.close()
  }
})

test('a PDF passed on the command line opens at launch', async () => {
  const dir = await workDir()
  const path = join(dir, 'from-shell.pdf')
  await writeFile(path, await createFormPdf())
  const app = await launchDesktop({ args: [path] })
  try {
    const { page } = app
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByText('from-shell.pdf')).toBeVisible()
    await expect(page.getByText('No unsaved changes')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('system fonts are listed, usable and embedded in the saved PDF', async () => {
  const dir = await workDir()
  const target = join(dir, 'fonts.pdf')
  const app = await launchDesktop()
  try {
    const { page } = app
    await app.stubSave(target)
    await page.getByRole('button', { name: 'New blank document' }).click()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const at = await ptToScreen(page, 0, 100, 100)
    await page.mouse.click(at.x, at.y)
    await page.getByLabel('Text box').fill('system font text')
    await page.keyboard.press('Escape')

    const input = page.locator('input[aria-label="Font"]')
    await input.click()
    await input.fill('Arial')
    await page.getByRole('option', { name: 'Arial', exact: true }).click()
    await expect(input).toHaveValue('Arial')
    await page.getByRole('button', { name: 'Bold' }).click()
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].filter((face) => face.family.includes('Arial') && face.status === 'loaded').map((f) => f.weight)
        )
      )
      .toEqual(expect.arrayContaining(['700']))

    await page.keyboard.press('Control+s')
    await expect(page.getByText('fonts.pdf')).toBeVisible()
    const doc = await PDFDocument.load(new Uint8Array(await readFile(target)))
    expect(embeddedFontNames(doc).some((name) => /Arial/i.test(name) && /bold/i.test(name))).toBe(true)
  } finally {
    await app.close()
  }
})
