import type { Page } from '@playwright/test'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createFormPdf } from '../support/fixtures'
import { ptToScreen } from '../support/page'
import { expect, test } from '../support/webTest'

const shotsDir = process.env['PDFEDIT_SCREENSHOT_DIR']

async function chooseTheme(page: Page, name: 'Dark' | 'Light'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name, exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden()
}

test.skip(!shotsDir, 'set PDFEDIT_SCREENSHOT_DIR to capture screenshots')

test('capture the leave confirmation in both themes', async ({ app }) => {
  const { page } = app
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const path = join(workDir, 'rental-application.pdf')
  await writeFile(path, await createFormPdf())
  await mkdir(shotsDir!, { recursive: true })
  await app.stubOpen(path)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, 250, 250)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill('Reviewed by Sam')
  await page.keyboard.press('Escape')

  for (const theme of ['Dark', 'Light'] as const) {
    await chooseTheme(page, theme)
    await page.getByRole('button', { name: 'Back to start' }).click()
    const dialog = page.getByRole('dialog', { name: 'Leave this document?' })
    await expect(dialog).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(shotsDir!, `leave-confirm-${theme.toLowerCase()}.png`) })
    await dialog.getByRole('button', { name: 'Keep editing' }).click()
    await expect(dialog).toBeHidden()
  }
})
