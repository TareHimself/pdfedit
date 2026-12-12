import type { Locator, Page } from '@playwright/test'

const PX_PER_PT = 96 / 72

export function pageBox(page: Page, pageIndex: number): Locator {
  return page.locator('[data-page-id]').nth(pageIndex)
}

async function scrollPtToCentre(page: Page, pageIndex: number, xPt: number, yPt: number): Promise<void> {
  await pageBox(page, pageIndex).evaluate(
    (element, { x, y }) => {
      const centreAlong = (axis: 'x' | 'y', offset: number): void => {
        const overflow = axis === 'y' ? 'overflowY' : 'overflowX'
        const canScroll = (candidate: Element): boolean =>
          /auto|scroll/.test(getComputedStyle(candidate)[overflow]) &&
          (axis === 'y' ? candidate.scrollHeight > candidate.clientHeight : candidate.scrollWidth > candidate.clientWidth)
        let scroller = element.parentElement
        while (scroller && scroller !== document.body && !canScroll(scroller)) scroller = scroller.parentElement
        const scrollsWindow = !scroller || scroller === document.body
        const view = scrollsWindow
          ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
          : scroller!.getBoundingClientRect()
        const pageRect = element.getBoundingClientRect()
        const delta =
          axis === 'y'
            ? { top: pageRect.top + offset - (view.top + view.height / 2) }
            : { left: pageRect.left + offset - (view.left + view.width / 2) }
        const options = { ...delta, behavior: 'instant' as ScrollBehavior }
        if (scrollsWindow) window.scrollBy(options)
        else scroller!.scrollBy(options)
      }
      centreAlong('y', y)
      centreAlong('x', x)
    },
    { x: xPt * PX_PER_PT, y: yPt * PX_PER_PT }
  )
}

async function ptInViewport(page: Page, pageIndex: number, xPt: number, yPt: number): Promise<{ x: number; y: number }> {
  const box = await pageBox(page, pageIndex).boundingBox()
  if (!box) throw new Error('Page is not visible')
  return { x: box.x + xPt * PX_PER_PT, y: box.y + yPt * PX_PER_PT }
}

export async function ptToScreen(
  page: Page,
  pageIndex: number,
  xPt: number,
  yPt: number
): Promise<{ x: number; y: number }> {
  await scrollPtToCentre(page, pageIndex, xPt, yPt)
  return ptInViewport(page, pageIndex, xPt, yPt)
}

export async function dragOnPage(
  page: Page,
  pageIndex: number,
  from: { xPt: number; yPt: number },
  to: { xPt: number; yPt: number },
  modifier?: 'Alt' | 'Shift'
): Promise<void> {
  await scrollPtToCentre(page, pageIndex, (from.xPt + to.xPt) / 2, (from.yPt + to.yPt) / 2)
  const start = await ptInViewport(page, pageIndex, from.xPt, from.yPt)
  const end = await ptInViewport(page, pageIndex, to.xPt, to.yPt)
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
