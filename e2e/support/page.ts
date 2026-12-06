import type { Locator, Page } from '@playwright/test'

const PX_PER_PT = 96 / 72

export function pageBox(page: Page, pageIndex: number): Locator {
  return page.locator('[data-page-id]').nth(pageIndex)
}

export async function ptToScreen(
  page: Page,
  pageIndex: number,
  xPt: number,
  yPt: number
): Promise<{ x: number; y: number }> {
  const box = await pageBox(page, pageIndex).boundingBox()
  if (!box) throw new Error('Page is not visible')
  return { x: box.x + xPt * PX_PER_PT, y: box.y + yPt * PX_PER_PT }
}

export async function dragOnPage(
  page: Page,
  pageIndex: number,
  from: { xPt: number; yPt: number },
  to: { xPt: number; yPt: number },
  modifier?: 'Alt' | 'Shift'
): Promise<void> {
  const start = await ptToScreen(page, pageIndex, from.xPt, from.yPt)
  const end = await ptToScreen(page, pageIndex, to.xPt, to.yPt)
  if (modifier) await page.keyboard.down(modifier)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 4 })
  await page.mouse.move(end.x, end.y, { steps: 4 })
  await page.mouse.up()
  if (modifier) await page.keyboard.up(modifier)
}

export async function blurActiveElement(page: Page): Promise<void> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
}

export async function renderJpeg(page: Page, width: number, height: number): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w!
      canvas.height = h!
      const context = canvas.getContext('2d')!
      const gradient = context.createLinearGradient(0, 0, w!, h!)
      gradient.addColorStop(0, '#2457d6')
      gradient.addColorStop(1, '#e0307a')
      context.fillStyle = gradient
      context.fillRect(0, 0, w!, h!)
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.5))
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return btoa(binary)
    },
    [width, height]
  )
  return Buffer.from(base64, 'base64')
}
