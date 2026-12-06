import { useEffect, useRef, useState } from 'react'
import { getPdfDocument } from '../viewer/pdfSession'
import { decodeRaw, drawOriented } from './bakeOrientation'
import type { Orientation } from './orientation'
import type { ReviewTile } from './reviewTiles'
import { classes } from './ImportReview.styles'

const PREVIEW_SIDE = 480
const MAX_CONCURRENT_RENDERS = 3

let running = 0
const waiting: Array<() => void> = []

async function throttled<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT_RENDERS) await new Promise<void>((resolve) => waiting.push(resolve))
  running += 1
  try {
    return await work()
  } finally {
    running -= 1
    waiting.shift()?.()
  }
}

async function renderSource(tile: ReviewTile): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  if (tile.kind === 'pdf') {
    const page = await (await getPdfDocument(tile.file.bytes)).getPage(tile.pageIndex + 1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: PREVIEW_SIDE / Math.max(base.width, base.height) })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
    return canvas
  }
  const bitmap = await decodeRaw(tile.file.bytes, tile.mime)
  try {
    const scale = Math.min(1, PREVIEW_SIDE / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  return canvas
}

interface TilePreviewProps {
  tile: ReviewTile
  orientation: Orientation
}

export function TilePreview({ tile, orientation }: TilePreviewProps) {
  const holder = useRef<HTMLSpanElement>(null)
  const output = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [source, setSource] = useState<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const element = holder.current
    if (!element) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '300px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    void throttled(() => renderSource(tile)).then(
      (canvas) => {
        if (!cancelled) setSource(canvas)
      },
      () => undefined
    )
    return () => {
      cancelled = true
    }
  }, [visible, tile])

  useEffect(() => {
    if (source && output.current) drawOriented(output.current, source, source.width, source.height, orientation)
  }, [source, orientation])

  return (
    <span ref={holder} className={classes.previewHolder}>
      {source ? <canvas ref={output} className={classes.preview} /> : <span className={classes.placeholder} />}
    </span>
  )
}
