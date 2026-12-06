import { css } from '@linaria/core'
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Alert } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { ptToPx } from '@shared/geometry'
import { OverlayLayer } from '../overlay/OverlayLayer'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { FormLayer } from './FormLayer'
import { PageSourceView } from './PageSourceView'
import { getPdfDocument } from './pdfSession'
import { setCurrentPage, viewerStore } from './viewerStore'

const PAGE_GAP_PX = 24
const HEADER_OFFSET_PX = 105 + 16

function useIsXfaForm(bytes: Uint8Array | null): boolean {
  const [isXfa, setIsXfa] = useState(false)
  useEffect(() => {
    setIsXfa(false)
    if (!bytes) return
    let cancelled = false
    void getPdfDocument(bytes).then((pdf) => {
      if (!cancelled) setIsXfa(pdf.isPureXfa)
    })
    return () => {
      cancelled = true
    }
  }, [bytes])
  return isXfa
}

const classes = {
  list: css`
    display: flex;
    flex-direction: column;
    align-items: center;
    width: max-content;
    min-width: 100%;
  `,
  slot: css`
    flex: none;
    padding-bottom: 24px;
  `,
  page: css`
    position: relative;
    background: #ffffff;
    box-shadow:
      0 1px 3px rgba(23, 26, 33, 0.18),
      0 8px 24px rgba(23, 26, 33, 0.08);
  `,
  notice: css`
    position: sticky;
    left: 0;
    width: calc(100vw - 176px - 280px - 48px);
    margin-bottom: 16px;
  `
}

export const PageList = memo(function PageList() {
  const pages = useEditorStore((state) => state.pages)
  const zoom = useEditorStore((state) => state.zoom)
  const originalBytes = useEditorStore((state) => state.originalBytes)
  const isXfa = useIsXfaForm(originalBytes)
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)

  useLayoutEffect(() => {
    if (listRef.current) setScrollMargin(listRef.current.getBoundingClientRect().top + window.scrollY)
  }, [isXfa])

  const virtualizer = useWindowVirtualizer({
    count: pages.length,
    estimateSize: (index) => ptToPx(pages[index].heightPt, zoom) + PAGE_GAP_PX,
    getItemKey: (index) => pages[index].id,
    overscan: 2,
    scrollMargin,
    scrollPaddingStart: HEADER_OFFSET_PX
  })

  useEffect(() => {
    virtualizer.measure()
  }, [virtualizer, zoom, pages])

  useEffect(
    () =>
      viewerStore.subscribe((state, previous) => {
        const request = state.scrollRequest
        if (!request || request === previous.scrollRequest) return
        const index = editorStore.getState().pages.findIndex((page) => page.id === request.pageId)
        if (index >= 0) requestAnimationFrame(() => virtualizer.scrollToIndex(index, { align: 'start' }))
      }),
    [virtualizer]
  )

  const deselect = (): void => {
    const { selectedObjectIds, select } = editorStore.getState()
    if (selectedObjectIds.length > 0) select([])
  }

  const items = virtualizer.getVirtualItems()
  const offset = virtualizer.scrollOffset ?? 0
  const focusLine = offset + HEADER_OFFSET_PX + 40
  const currentItem = items.find((item) => item.end > focusLine) ?? items[0]
  const currentId = currentItem ? pages[currentItem.index]?.id : undefined
  useEffect(() => {
    if (currentId) setCurrentPage(currentId)
  }, [currentId])

  const top = items.length ? items[0].start - scrollMargin : 0
  const bottom = items.length ? virtualizer.getTotalSize() - (items[items.length - 1].end - scrollMargin) : 0

  return (
    <>
      {isXfa && (
        <Alert
          className={classes.notice}
          color="yellow"
          radius="md"
          icon={<IconAlertTriangle size={18} />}
          title="XFA forms are not supported"
        >
          This PDF uses an XFA form (an Adobe-only format). Its fields cannot be shown or filled here.
        </Alert>
      )}
      <div ref={listRef} className={classes.list} style={{ paddingTop: top, paddingBottom: bottom }}>
      {items.map((item) => {
        const page = pages[item.index]
        if (!page) return null
        return (
          <div key={page.id} className={classes.slot}>
            <div
              className={classes.page}
              data-page-id={page.id}
              style={{ width: ptToPx(page.widthPt, zoom), height: ptToPx(page.heightPt, zoom) }}
              onPointerDown={deselect}
            >
              <PageSourceView page={page} zoom={zoom} />
              {page.source.kind === 'original' && originalBytes && !isXfa && (
                <FormLayer pageId={page.id} bytes={originalBytes} pageIndex={page.source.originalPageIndex} zoom={zoom} />
              )}
              <OverlayLayer pageId={page.id} widthPt={page.widthPt} heightPt={page.heightPt} zoom={zoom} />
            </div>
          </div>
        )
      })}
      </div>
    </>
  )
})
