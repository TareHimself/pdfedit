import type { Page } from '@playwright/test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { contrastRatio } from '../support/contrast'
import { createFormPdf } from '../support/fixtures'
import { expect, test } from '../support/webTest'

const MIN_TEXT_CONTRAST = 4.5

async function chooseTheme(page: Page, name: 'Dark' | 'Light' | 'System'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await expect(dialog.getByText('Theme')).toBeVisible()
  await dialog.getByRole('button', { name, exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
}

function scheme(page: Page): Promise<string | null> {
  return page.evaluate(() => document.documentElement.getAttribute('data-mantine-color-scheme'))
}

test('the app starts dark and the settings popover lists Dark, Light, System in order', async ({ app }) => {
  const { page } = app
  expect(await scheme(page)).toBe('dark')
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(21, 23, 28)')
  await page.getByRole('button', { name: 'Settings' }).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await expect(dialog.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(dialog.getByRole('button')).toHaveText(['Dark', 'Light', 'System'])
  await expect(dialog.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
})

test('the chosen theme persists across reloads and is applied before the app renders', async ({ app }) => {
  await chooseTheme(app.page, 'Light')
  expect(await scheme(app.page)).toBe('light')

  await app.restart()
  const { page } = app
  expect(await scheme(page)).toBe('light')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await chooseTheme(page, 'System')
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible()
})

for (const themeName of ['Dark', 'Light'] as const) {
  test(`text meets 4.5:1 contrast in ${themeName}`, async ({ app }) => {
    const { page } = app
    const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
    const pdfPath = join(workDir, 'form.pdf')
    await writeFile(pdfPath, await createFormPdf())
    await chooseTheme(page, themeName)
    const startScreenText = [
      page.getByRole('heading', { name: 'Open a PDF to start editing' }),
      page.getByText('Drop PDFs or images here'),
      page.getByText('Files are opened and saved on this device'),
      page.getByRole('button', { name: 'Open files' }),
      page.getByRole('button', { name: 'New blank document' })
    ]
    for (const locator of startScreenText) {
      expect(await contrastRatio(locator), await locator.innerText()).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    }

    await page.getByRole('button', { name: 'Settings' }).click()
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    for (const locator of [dialog.getByText('Theme'), dialog.getByRole('button', { name: 'Light' })]) {
      expect(await contrastRatio(locator)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    }
    expect(await contrastRatio(dialog.getByRole('button', { name: themeName, exact: true }))).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST
    )
    await page.keyboard.press('Escape')

    await app.stubOpen(pdfPath)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    const editorText = [
      page.getByRole('button', { name: 'Select', exact: true }),
      page.getByRole('button', { name: 'Text', exact: true }),
      page.getByText('No unsaved changes'),
      page.getByRole('button', { name: 'Save' }),
      page.getByRole('button', { name: 'Preview' }),
      page.getByText('Select an object to edit its properties.')
    ]
    for (const locator of editorText) {
      expect(await contrastRatio(locator), await locator.innerText()).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    }
    await page.getByRole('button', { name: 'Preview' }).click()
    const disabledTool = page.getByRole('button', { name: 'Text', exact: true })
    await expect(disabledTool).toBeDisabled()
    expect(await contrastRatio(disabledTool), 'disabled button').toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    await page.getByRole('button', { name: 'Preview' }).click()
    await page.getByRole('button', { name: /^Zoom/ }).click()
    const menuItem = page.getByRole('menuitem', { name: '100%' })
    expect(await contrastRatio(menuItem)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
}
