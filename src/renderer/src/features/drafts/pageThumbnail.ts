import type { Asset, OverlayObject, PageEntry } from '@shared/types'
import type { EditorState } from '@/store/editorStore'
import { getPdfDocument } from '../viewer/pdfSession'

export const THUMBNAIL_WIDTH_PX = 240

type Surface = CanvasRenderingContext2D

async function bitmapOf(asset: Asset): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([asset.bytes.slice()], { type: asset.mime }))
}

async function drawPdfPage(context: Surface, bytes: Uint8Array, pageIndex: number, scale: number): Promise<void> {
  const page = await (await getPdfDocument(bytes)).getPage(pageIndex + 1)
  const viewport = page.getViewport({ scale })
  const layer = document.createElement('canvas')
  layer.width = Math.floor(viewport.width)
  layer.height = Math.floor(viewport.height)
  await page.render({ canvas: layer, viewport }).promise
  context.drawImage(layer, 0, 0, context.canvas.width, context.canvas.height)
}

async function drawPageSource(context: Surface, page: PageEntry, state: EditorState, scale: number): Promise<void> {
  const { source } = page
  if (source.kind === 'original' && state.originalBytes) {
    await drawPdfPage(context, state.originalBytes, source.originalPageIndex, scale)
    return
  }
  const asset = source.kind === 'external' || source.kind === 'image' ? state.assets[source.assetId] : undefined
  if (!asset) return
  if (source.kind === 'external') {
    await drawPdfPage(context, asset.bytes, source.sourcePageIndex, scale)
    return
  }
  const bitmap = await bitmapOf(asset)
  context.drawImage(bitmap, 0, 0, context.canvas.width, context.canvas.height)
  bitmap.close()
}

async function drawObject(context: Surface, object: OverlayObject, state: EditorState, scale: number): Promise<void> {
  const { xPt, yPt, widthPt, heightPt } = object.rectPt
  if (object.kind === 'image') {
    const asset = state.assets[object.assetId]
    if (!asset) return
    const bitmap = await bitmapOf(asset)
    context.drawImage(bitmap, xPt * scale, yPt * scale, widthPt * scale, heightPt * scale)
    bitmap.close()
    return
  }
  const text = object.kind === 'text' ? object.text : String(state.formValues[object.name] ?? '')
  const { style } = object
  context.fillStyle = style.colorHex
  context.font = `${style.italic ? 'italic ' : ''}${style.bold ? 'bold ' : ''}${style.fontSizePt * scale}px "${style.fontFamily}", sans-serif`
  context.textBaseline = 'top'
  text.split('\n').forEach((line, index) => {
    context.fillText(line, xPt * scale, (yPt + index * style.fontSizePt * 1.2) * scale, widthPt * scale)
  })
}

export async function captureThumbnail(state: EditorState): Promise<Uint8Array | null> {
  const [page] = state.pages
  if (!page) return null
  const scale = THUMBNAIL_WIDTH_PX / page.widthPt
  const canvas = document.createElement('canvas')
  canvas.width = THUMBNAIL_WIDTH_PX
  canvas.height = Math.max(1, Math.round(page.heightPt * scale))
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  await drawPageSource(context, page, state, scale)
  for (const object of state.objectsByPageId[page.id] ?? []) await drawObject(context, object, state, scale)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}
