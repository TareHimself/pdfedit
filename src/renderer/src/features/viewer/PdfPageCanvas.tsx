import { useEffect, useRef } from 'react'
import { CSS_PX_PER_PT } from '@shared/geometry'
import { getPdfDocument } from './pdfSession'

interface PdfPageCanvasProps {
  bytes: Uint8Array
  pageIndex: number
  zoom: number
}

export function PdfPageCanvas({ bytes, pageIndex, zoom }: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    let cancelRender: (() => void) | undefined

    void (async () => {
      const pdf = await getPdfDocument(bytes)
      const page = await pdf.getPage(pageIndex + 1)
      if (cancelled) return
      const outputScale = window.devicePixelRatio || 1
      const viewport = page.getViewport({ scale: zoom * CSS_PX_PER_PT * outputScale })
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      canvas.style.width = `${Math.floor(viewport.width / outputScale)}px`
      canvas.style.height = `${Math.floor(viewport.height / outputScale)}px`
      const task = page.render({ canvas, viewport })
      cancelRender = () => task.cancel()
      await task.promise.catch((error: unknown) => {
        if (!(error instanceof Error) || error.name !== 'RenderingCancelledException') throw error
      })
    })()

    return () => {
      cancelled = true
      cancelRender?.()
    }
  }, [bytes, pageIndex, zoom])

  return <canvas ref={canvasRef} style={{ display: 'block' }} />
}
