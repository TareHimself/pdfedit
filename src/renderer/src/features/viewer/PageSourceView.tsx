import { useEffect, useMemo } from 'react'
import type { PageEntry } from '@shared/types'
import { useEditorStore } from '@/store/editorStore'
import { PdfPageCanvas } from './PdfPageCanvas'

export function PageSourceView({ page, zoom }: { page: PageEntry; zoom: number }) {
  const originalBytes = useEditorStore((state) => state.originalBytes)
  const asset = useEditorStore((state) =>
    page.source.kind === 'external' || page.source.kind === 'image'
      ? state.assets[page.source.assetId]
      : undefined
  )

  if (page.source.kind === 'original' && originalBytes) {
    return <PdfPageCanvas bytes={originalBytes} pageIndex={page.source.originalPageIndex} zoom={zoom} />
  }
  if (page.source.kind === 'external' && asset) {
    return <PdfPageCanvas bytes={asset.bytes} pageIndex={page.source.sourcePageIndex} zoom={zoom} />
  }
  if (page.source.kind === 'image' && asset) {
    return <AssetImage bytes={asset.bytes} mime={asset.mime} />
  }
  return null
}

function AssetImage({ bytes, mime }: { bytes: Uint8Array; mime: string }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([bytes.slice()], { type: mime })), [bytes, mime])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      style={{ display: 'block', width: '100%', height: '100%', userSelect: 'none' }}
    />
  )
}
