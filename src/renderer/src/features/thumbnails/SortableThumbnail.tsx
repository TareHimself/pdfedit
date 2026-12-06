import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ActionIcon, Text } from '@mantine/core'
import { IconTrash } from '@tabler/icons-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ptToPx } from '@shared/geometry'
import type { PageEntry } from '@shared/types'
import { useEditorStore } from '@/store/editorStore'
import { PageSourceView } from '../viewer/PageSourceView'
import { useViewerStore } from '../viewer/viewerStore'
import { classes } from './Thumbnails.styles'

export const THUMBNAIL_WIDTH_PX = 128

function useIsNearViewport() {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: '300px'
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, near }
}

interface SortableThumbnailProps {
  page: PageEntry
  number: number
  canDelete: boolean
  selected: boolean
  onSelect(pageId: string, event: MouseEvent): void
}

export function SortableThumbnail({ page, number, canDelete, selected, onSelect }: SortableThumbnailProps) {
  const deletePage = useEditorStore((state) => state.deletePage)
  const isCurrent = useViewerStore((state) => state.currentPageId === page.id)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: page.id
  })
  const { ref: visibilityRef, near } = useIsNearViewport()

  const thumbnailZoom = THUMBNAIL_WIDTH_PX / ptToPx(page.widthPt, 1)
  const heightPx = ptToPx(page.heightPt, thumbnailZoom)

  return (
    <div
      ref={setNodeRef}
      className={classes.item}
      data-current={isCurrent || undefined}
      data-selected={selected || undefined}
      aria-selected={selected}
      data-dragging={isDragging || undefined}
      data-testid="page-thumbnail"
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      onClick={(event) => onSelect(page.id, event)}
    >
      <div
        ref={visibilityRef}
        className={classes.frame}
        style={{ width: THUMBNAIL_WIDTH_PX, height: heightPx }}
      >
        {near && <PageSourceView page={page} zoom={thumbnailZoom} />}
        {canDelete && (
          <ActionIcon
            className={classes.delete}
            size="sm"
            radius="md"
            variant="filled"
            color="red"
            aria-label={`Delete page ${number}`}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation()
              deletePage(page.id)
            }}
          >
            <IconTrash size={14} />
          </ActionIcon>
        )}
      </div>
      <Text size="xs" c="dimmed" ta="center" mt={4}>
        {number}
      </Text>
    </div>
  )
}
