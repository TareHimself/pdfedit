import { memo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import type { PageId } from '@shared/types'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { goToPage } from '../viewer/viewerStore'
import { InsertMenu } from './InsertMenu'
import { SortableThumbnail } from './SortableThumbnail'
import { classes } from './Thumbnails.styles'

export interface ThumbnailsPanelProps {
  onInsertFiles(files: File[], afterIndex: number): void
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer.types.includes('Files')
}

function dropIndexAt(container: HTMLElement, clientY: number): number {
  const thumbnails = [...container.querySelectorAll<HTMLElement>('[data-testid="page-thumbnail"]')]
  let index = -1
  thumbnails.forEach((thumbnail, position) => {
    const box = thumbnail.getBoundingClientRect()
    if (clientY > box.top + box.height / 2) index = position
  })
  return index
}

export const ThumbnailsPanel = memo(function ThumbnailsPanel({ onInsertFiles }: ThumbnailsPanelProps): React.ReactElement {
  const pages = useEditorStore((state) => state.pages)
  const selectedPageIds = useEditorStore((state) => state.selectedPageIds)
  const anchor = useRef<PageId | null>(null)
  const justDragged = useRef(false)
  const [dropTarget, setDropTarget] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleSelect = (pageId: PageId, event: MouseEvent): void => {
    if (justDragged.current) return
    const { selectPages, select, pages: current, selectedPageIds: selected } = editorStore.getState()
    select([])
    if (event.shiftKey) {
      const from = current.findIndex((page) => page.id === (anchor.current ?? selected[0] ?? pageId))
      const to = current.findIndex((page) => page.id === pageId)
      const [start, end] = from < to ? [from, to] : [to, from]
      selectPages(current.slice(start, end + 1).map((page) => page.id))
      return
    }
    anchor.current = pageId
    if (event.ctrlKey || event.metaKey) {
      selectPages(selected.includes(pageId) ? selected.filter((id) => id !== pageId) : [...selected, pageId])
      return
    }
    selectPages([pageId])
    goToPage(pageId)
  }

  const handleDragStart = ({ active }: DragStartEvent): void => {
    if (!selectedPageIds.includes(String(active.id))) editorStore.getState().selectPages([String(active.id)])
  }

  const handleDragEnd = ({ active, over }: DragEndEvent): void => {
    justDragged.current = true
    setTimeout(() => {
      justDragged.current = false
    }, 0)
    if (!over || active.id === over.id) return
    const { selectedPageIds: selected, movePages } = editorStore.getState()
    const moving = selected.includes(String(active.id)) ? selected : [String(active.id)]
    if (moving.includes(String(over.id))) return
    const activeIndex = pages.findIndex((page) => page.id === active.id)
    const overIndex = pages.findIndex((page) => page.id === over.id)
    const overInRemaining = pages.filter((page) => !moving.includes(page.id)).findIndex((page) => page.id === over.id)
    movePages(moving, overIndex > activeIndex ? overInRemaining + 1 : overInRemaining)
  }

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Delete' && event.key !== 'Backspace') return
    event.preventDefault()
    editorStore.getState().deletePages(editorStore.getState().selectedPageIds)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    if (!hasFiles(event)) return
    event.preventDefault()
    setDropTarget(false)
    const files = [...event.dataTransfer.files]
    if (files.length > 0) onInsertFiles(files, dropIndexAt(event.currentTarget, event.clientY))
  }

  return (
    <div
      className={classes.panel}
      data-drop-target={dropTarget || undefined}
      data-testid="thumbnails-panel"
      onKeyDown={handleKeyDown}
      onDragOver={(event) => {
        if (!hasFiles(event)) return
        event.preventDefault()
        setDropTarget(true)
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={handleDrop}
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={pages.map((page) => page.id)} strategy={verticalListSortingStrategy}>
          {pages.map((page, index) => (
            <div key={page.id}>
              <SortableThumbnail
                page={page}
                number={index + 1}
                canDelete={pages.length > 1}
                selected={selectedPageIds.includes(page.id)}
                onSelect={handleSelect}
              />
              <InsertMenu afterIndex={index} onInsertFiles={onInsertFiles} />
            </div>
          ))}
        </SortableContext>
      </DndContext>
    </div>
  )
})
