import { expect, test, type Page } from '@playwright/test'
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { contrastRatio } from '../support/contrast'
import { launchDesktop, type DesktopApp } from '../support/desktopHarness'
import { createFormPdf, createPng } from '../support/fixtures'
import { pageTexts } from '../support/inspect'
import { ptToScreen } from '../support/page'

const DRAFT_TEXT = 'draft survives'
const MIN_TEXT_CONTRAST = 4.5

const backButton = (page: Page) => page.getByRole('button', { name: 'Back to start' })
const latest = (page: Page) => page.getByTestId('latest-draft')
const earlier = (page: Page) => page.getByTestId('earlier-draft')

async function draftFolders(userDataDir: string): Promise<string[]> {
  try {
    return await readdir(join(userDataDir, 'drafts'))
  } catch {
    return []
  }
}

async function makeForm(): Promise<{ dir: string; path: string; bytes: Uint8Array }> {
  const dir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const path = join(dir, 'form.pdf')
  const bytes = await createFormPdf()
  await writeFile(path, bytes)
  return { dir, path, bytes }
}

async function addText(page: Page, text: string, xPt = 200, yPt = 400): Promise<void> {
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  const at = await ptToScreen(page, 0, xPt, yPt)
  await page.mouse.click(at.x, at.y)
  await page.getByLabel('Text box').fill(text)
  await page.keyboard.press('Escape')
}

async function openAndEdit(app: DesktopApp, path: string): Promise<void> {
  const { page } = app
  await app.stubOpen(path)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
  await page.getByLabel('FirstName', { exact: true }).fill('Ada')
  await addText(page, DRAFT_TEXT)
  await expect(page.getByText('Edited, not saved yet')).toBeVisible()
}

async function thumbnailHasInk(scope: ReturnType<typeof latest>): Promise<boolean> {
  const image = scope.getByTestId('draft-thumbnail').locator('img')
  await expect(image).toBeVisible()
  return image.evaluate((element: HTMLImageElement) => {
    const canvas = document.createElement('canvas')
    canvas.width = element.naturalWidth
    canvas.height = element.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(element, 0, 0)
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    for (let index = 0; index < data.length; index += 4) if (data[index]! < 100) return true
    return false
  })
}

async function createThreeDrafts(app: DesktopApp, form: { dir: string; path: string }): Promise<string> {
  const { page } = app
  await openAndEdit(app, form.path)
  await backButton(page).click()
  await expect(latest(page)).toContainText('form.pdf')

  const imagesDir = await mkdtemp(join(tmpdir(), 'pdfedit-e2e-'))
  const images = [join(imagesDir, 'scan1.png'), join(imagesDir, 'scan2.png')]
  for (const image of images) await writeFile(image, createPng(300, 400))
  await app.stubOpen(images)
  await page.getByRole('button', { name: 'Open files' }).click()
  await expect(page.getByTestId('page-thumbnail')).toHaveCount(2)
  await addText(page, 'from scans', 20, 20)
  await backButton(page).click()
  await expect(latest(page)).toContainText('Untitled.pdf')

  await page.getByRole('button', { name: 'New blank document' }).click()
  await addText(page, 'blank text')
  await backButton(page).click()
  await expect(earlier(page)).toHaveCount(2)
  return imagesDir
}

test('autosave writes a draft with a thumbnail and never touches the original file', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    await openAndEdit(app, form.path)
    await expect.poll(() => draftFolders(app.userDataDir), { timeout: 10_000 }).toHaveLength(1)
    const [id] = await draftFolders(app.userDataDir)
    await expect
      .poll(async () => (await readdir(join(app.userDataDir, 'drafts', id!))).sort())
      .toEqual(['manifest.json', 'original.bin', 'thumbnail.png'])
    expect(new Uint8Array(await readFile(form.path))).toEqual(form.bytes)
    const manifest = JSON.parse(await readFile(join(app.userDataDir, 'drafts', id!, 'manifest.json'), 'utf8'))
    expect(manifest.edit.formValues).toEqual({ FirstName: 'Ada' })
  } finally {
    await app.close()
  }
  expect(new Uint8Array(await readFile(form.path))).toEqual(form.bytes)
})

test('the thumbnail is only captured again when page one changes', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await openAndEdit(app, form.path)
    await expect.poll(() => draftFolders(app.userDataDir), { timeout: 10_000 }).toHaveLength(1)
    const [id] = await draftFolders(app.userDataDir)
    const thumbnail = join(app.userDataDir, 'drafts', id!, 'thumbnail.png')
    await expect.poll(() => stat(thumbnail).then(() => true, () => false), { timeout: 10_000 }).toBe(true)
    const first = (await stat(thumbnail)).mtimeMs
    const manifestPath = join(app.userDataDir, 'drafts', id!, 'manifest.json')
    const manifestBefore = (await stat(manifestPath)).mtimeMs

    await page.getByLabel('Email', { exact: true }).fill('ada@example.com')
    await expect.poll(async () => (await stat(manifestPath)).mtimeMs, { timeout: 10_000 }).toBeGreaterThan(manifestBefore)
    expect((await stat(thumbnail)).mtimeMs).toBe(first)

    await addText(page, 'second note', 200, 500)
    await expect.poll(async () => (await stat(thumbnail)).mtimeMs, { timeout: 10_000 }).toBeGreaterThan(first)
  } finally {
    await app.close()
  }
})

test('closing with unsaved edits keeps a draft that resumes intact, and saving removes it', async () => {
  const form = await makeForm()
  const first = await launchDesktop()
  try {
    await openAndEdit(first, form.path)
  } finally {
    await first.close()
  }
  expect(await draftFolders(first.userDataDir)).toHaveLength(1)
  expect(new Uint8Array(await readFile(form.path))).toEqual(form.bytes)

  const second = await launchDesktop({ userDataDir: first.userDataDir })
  try {
    const { page } = second
    await expect(page.getByRole('heading', { name: 'Pick up where you left off' })).toBeVisible()
    const card = latest(page)
    await expect(card).toContainText('form.pdf')
    await expect(card).toContainText('Most recent')
    await expect(card).toContainText(/Edited (just now|1 minute ago)/)
    await expect(card).toContainText(/^[\s\S]*From /)
    await expect(card).not.toContainText(process.env['USERPROFILE'] ?? 'no-home')
    expect(await thumbnailHasInk(card)).toBe(true)
    await expect(earlier(page)).toHaveCount(0)

    await card.getByRole('button', { name: 'Resume form.pdf' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByText('Edited, not saved yet')).toBeVisible()
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')
    await expect(page.locator('[data-kind="text"]')).toContainText(DRAFT_TEXT)

    await second.stubSave(null)
    await page.keyboard.press('Control+s')
    await expect.poll(() => second.saveCalls()).toBe(1)
    await expect(page.getByText('Edited, not saved yet')).toBeVisible()
    expect(await draftFolders(first.userDataDir)).toHaveLength(1)

    const target = join(form.dir, 'saved.pdf')
    await second.stubSave(target)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('No unsaved changes')).toBeVisible()
    await expect(page.getByText('saved.pdf')).toBeVisible()
    await expect.poll(() => draftFolders(first.userDataDir)).toHaveLength(0)
    expect(new Uint8Array(await readFile(form.path))).toEqual(form.bytes)

    const saved = new Uint8Array(await readFile(target))
    expect((await pageTexts(saved))[0]).toContain(DRAFT_TEXT)
    expect((await PDFDocument.load(saved)).getForm().getTextField('FirstName').getText()).toBe('Ada')
  } finally {
    await second.close()
  }

  const third = await launchDesktop({ userDataDir: first.userDataDir })
  try {
    await expect(third.page.getByText('Open a PDF to start editing')).toBeVisible()
    await expect(third.page.getByTestId('latest-draft')).toHaveCount(0)
  } finally {
    await third.close()
  }
})

test('drafts list newest first, describe where they came from, and resume from every row', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await createThreeDrafts(app, form)

    await expect(latest(page)).toContainText('Untitled.pdf')
    await expect(latest(page)).toContainText('New blank document')
    await expect(latest(page)).toContainText('Most recent')
    const rows = earlier(page)
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0)).toContainText('Untitled.pdf')
    await expect(rows.nth(0)).toContainText('New document from 2 scanned images')
    await expect(rows.nth(0)).toContainText('just now')
    await expect(rows.nth(1)).toContainText('form.pdf')
    await expect(rows.nth(1)).toContainText(/From .+ › pdfedit-e2e-/)
    await expect(rows.nth(1)).not.toContainText(process.env['USERPROFILE'] ?? 'no-home')
    await expect(page.getByTestId('draft-thumbnail').and(page.locator('[data-has-image="true"]'))).toHaveCount(3)

    await rows.nth(1).getByRole('button', { name: 'Resume form.pdf' }).click()
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')
    await backButton(page).click()
    await expect(latest(page)).toContainText('form.pdf')
    await expect(earlier(page)).toHaveCount(2)

    await earlier(page).nth(0).getByRole('button', { name: 'Resume Untitled.pdf' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(1)
    await expect(page.locator('[data-kind="text"]')).toContainText('blank text')
    await backButton(page).click()

    await latest(page).getByRole('button', { name: /^Resume / }).click()
    await expect(page.locator('[data-kind="text"]')).toHaveCount(1)
    expect(app.errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('discarding asks first, removes the row in place, and the last discard returns to the landing screen', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await createThreeDrafts(app, form)
    const folders = await draftFolders(app.userDataDir)
    expect(folders).toHaveLength(3)

    await page.getByRole('button', { name: 'Discard draft of form.pdf' }).click()
    await page.getByRole('button', { name: 'Keep draft' }).click()
    await expect(earlier(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Discard draft of form.pdf' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Discard draft', exact: true }).click()
    await expect(earlier(page)).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Pick up where you left off' })).toBeVisible()
    expect(await draftFolders(app.userDataDir)).toHaveLength(2)

    await latest(page).getByRole('button', { name: /^Discard draft of / }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Discard draft', exact: true }).click()
    await expect(earlier(page)).toHaveCount(0)
    await expect(latest(page)).toContainText('Untitled.pdf')

    await latest(page).getByRole('button', { name: /^Discard draft of / }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Discard draft', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Open a PDF to start editing' })).toBeVisible()
    await expect(latest(page)).toHaveCount(0)
    expect(await draftFolders(app.userDataDir)).toHaveLength(0)
  } finally {
    await app.close()
  }
})

test('the Start something else strip opens files and a blank document, and accepts dropped files', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await openAndEdit(app, form.path)
    await backButton(page).click()
    const strip = page.locator('.mantine-Dropzone-root')
    await expect(strip).toContainText('Start something else')

    await app.stubOpen(form.path)
    await strip.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByRole('dialog', { name: 'Unsaved draft found' })).toBeVisible()
    await page.getByRole('button', { name: 'Resume draft' }).click()
    await expect(page.locator('[data-kind="text"]')).toContainText(DRAFT_TEXT)
    await backButton(page).click()
    await expect(strip).toBeVisible()

    const base64 = (await readFile(form.path)).toString('base64')
    await page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([bytes], 'dropped.pdf', { type: 'application/pdf' }))
      const zone = document.querySelector('.mantine-Dropzone-root')!
      for (const type of ['dragenter', 'dragover', 'drop']) {
        zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }))
      }
    }, base64)
    await expect(page.getByText('dropped.pdf')).toBeVisible()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await backButton(page).click()

    await page.getByRole('button', { name: 'New blank document' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(1)
  } finally {
    await app.close()
  }
})

test('opening a file that has a draft offers resume or the saved file', async () => {
  const form = await makeForm()
  const first = await launchDesktop()
  try {
    await openAndEdit(first, form.path)
  } finally {
    await first.close()
  }

  const second = await launchDesktop({ userDataDir: first.userDataDir })
  try {
    const { page } = second
    await second.stubOpen(form.path)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByRole('dialog', { name: 'Unsaved draft found' })).toBeVisible()
    await page.getByRole('button', { name: 'Open saved file' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByText('No unsaved changes')).toBeVisible()
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('')
    await expect.poll(() => draftFolders(first.userDataDir)).toHaveLength(0)
  } finally {
    await second.close()
  }
})

test('resuming after the original changed on disk warns and still saves through the save dialog', async () => {
  const form = await makeForm()
  const first = await launchDesktop()
  try {
    await openAndEdit(first, form.path)
  } finally {
    await first.close()
  }

  const newer = await (async () => {
    const doc = await PDFDocument.create()
    doc.addPage([300, 300])
    return doc.save()
  })()
  await writeFile(form.path, newer)
  const target = join(form.dir, 'resumed.pdf')

  const second = await launchDesktop({ userDataDir: first.userDataDir })
  try {
    const { page } = second
    await expect(latest(page)).toContainText('original file has changed')
    await page.getByRole('button', { name: 'Resume form.pdf' }).click()
    await expect(page.getByRole('dialog', { name: 'The original file changed' })).toBeVisible()
    await page.getByRole('button', { name: 'Resume anyway' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')

    await second.stubSave(target)
    await page.keyboard.press('Control+s')
    await expect(page.getByText('No unsaved changes')).toBeVisible()
    expect(await second.saveCalls()).toBe(1)
    expect(new Uint8Array(await readFile(form.path))).toEqual(newer)
    expect((await PDFDocument.load(await readFile(target))).getPageCount()).toBe(3)
  } finally {
    await second.close()
  }
})

test('Back to start keeps the work as the most recent draft without asking anything', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await openAndEdit(app, form.path)
    await backButton(page).hover()
    await expect(page.getByRole('tooltip', { name: 'Back to start' })).toBeVisible()
    await backButton(page).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Pick up where you left off' })).toBeVisible()
    await expect(latest(page)).toContainText('form.pdf')
    await expect(latest(page)).toContainText('Edited just now')
    expect(await draftFolders(app.userDataDir)).toHaveLength(1)

    await latest(page).getByRole('button', { name: 'Resume form.pdf' }).click()
    await expect(page.getByLabel('FirstName', { exact: true })).toHaveValue('Ada')
    await expect(page.locator('[data-kind="text"]')).toContainText(DRAFT_TEXT)
  } finally {
    await app.close()
  }
})

test('Back to start with no changes leaves no draft, and the next document starts clean', async () => {
  const form = await makeForm()
  const app = await launchDesktop()
  try {
    const { page } = app
    await app.stubOpen(form.path)
    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await page.getByRole('button', { name: 'Preview' }).click()
    await backButton(page).click()
    await expect(page.getByRole('heading', { name: 'Open a PDF to start editing' })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await draftFolders(app.userDataDir)).toHaveLength(0)

    await page.getByRole('button', { name: 'Open files' }).click()
    await expect(page.getByTestId('page-thumbnail')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Preview' })).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
    await expect(page.getByText('No unsaved changes')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await app.close()
  }
})

for (const themeName of ['Dark', 'Light'] as const) {
  test(`the drafts start screen meets 4.5:1 contrast in ${themeName}`, async () => {
    const form = await makeForm()
    const app = await launchDesktop()
    try {
      const { page } = app
      await createThreeDrafts(app, form)
      await page.getByRole('button', { name: 'Settings' }).click()
      await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: themeName, exact: true }).click()
      await page.keyboard.press('Escape')
      const texts = [
        page.getByRole('heading', { name: 'Pick up where you left off' }),
        page.getByText('Unsaved work is kept on this device'),
        latest(page).getByText('Most recent'),
        latest(page).getByText(/^Edited /),
        latest(page).getByRole('button', { name: /^Resume / }),
        latest(page).getByRole('button', { name: /^Discard draft of / }),
        earlier(page).first().getByText(/^New document from/),
        earlier(page).first().getByRole('button', { name: /^Resume / }),
        page.getByText('Start something else'),
        page.getByText('Drop PDFs or images here'),
        page.locator('.mantine-Dropzone-root').getByRole('button', { name: 'Open files' })
      ]
      for (const locator of texts) {
        expect(await contrastRatio(locator), await locator.innerText()).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
      }
    } finally {
      await app.close()
    }
  })
}
