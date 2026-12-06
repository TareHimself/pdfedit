import { expect, test, type Page } from '@playwright/test'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launchDesktop } from '../support/desktopHarness'
import { createFormPdf, createPng } from '../support/fixtures'
import { dragOnPage, ptToScreen } from '../support/page'

const shotsDir = process.env['PDFEDIT_SCREENSHOT_DIR']

test.skip(!shotsDir, 'set PDFEDIT_SCREENSHOT_DIR to capture screenshots')

async function chooseTheme(page: Page, name: 'Dark' | 'Light'): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name, exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeHidden()
}

async function shot(page: Page, name: string): Promise<void> {
  await mkdir(shotsDir!, { recursive: true })
  await page.screenshot({ path: join(shotsDir!, `${name}.png`) })
}

test('capture start screen, editor, markers and preview in both themes', async () => {
  const workDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const pdfPath = join(workDir, 'Tenancy form.pdf')
  const imagePath = join(workDir, 'logo.png')
  await writeFile(pdfPath, await createFormPdf())
  await writeFile(imagePath, createPng(160, 80))

  const scansDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const scans = [join(scansDir, 'scan1.png'), join(scansDir, 'scan2.png'), join(scansDir, 'scan3.png')]
  for (const scan of scans) await writeFile(scan, createPng(300, 400))

  const app = await launchDesktop()
  try {
    const { page } = app
    await app.stubOpen(pdfPath)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const textAt = await ptToScreen(page, 0, 250, 250)
    await page.mouse.click(textAt.x, textAt.y)
    await page.getByLabel('Text box').fill('Reviewed by Sam')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Image', exact: true }).click()
    const imageAt = await ptToScreen(page, 0, 350, 120)
    const chooser = page.waitForEvent('filechooser')
    await page.mouse.click(imageAt.x, imageAt.y)
    await (await chooser).setFiles(imagePath)
    await page.getByRole('button', { name: 'Form field' }).click()
    await dragOnPage(page, 0, { xPt: 100, yPt: 400 }, { xPt: 280, yPt: 430 })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Back to start' }).click()

    await app.stubOpen(scans)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await page.getByRole('button', { name: 'Back to start' }).click()
    await page.getByRole('button', { name: 'New blank document' }).click()
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    const blankAt = await ptToScreen(page, 0, 100, 100)
    await page.mouse.click(blankAt.x, blankAt.y)
    await page.getByLabel('Text box').fill('Meeting notes')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Back to start' }).click()

    await expect(page.getByTestId('earlier-draft')).toHaveCount(2)
    await expect(page.getByTestId('draft-thumbnail').and(page.locator('[data-has-image="true"]'))).toHaveCount(3)
    await shot(page, 'start-screen-dark')
    await chooseTheme(page, 'Light')
    await shot(page, 'start-screen-light')

    await page.getByRole('button', { name: 'Resume Tenancy form.pdf' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByTestId('object-marker')).toHaveCount(3)
    await shot(page, 'editor-light')
    await chooseTheme(page, 'Dark')
    await shot(page, 'editor-dark')
    await page.getByRole('button', { name: 'Settings' }).click()
    await shot(page, 'settings-dark')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Preview' }).click()
    await expect(page.getByTestId('object-marker')).toHaveCount(0)
    await shot(page, 'preview-dark')
  } finally {
    await app.close()
  }
})
