import { IconGripVertical, IconTrash } from '@tabler/icons-react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ptToPx, pxToPt, type RectPt } from '@shared/geometry'
import type { ObjectId, OverlayObject, PageId, TextBox } from '@shared/types'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { createFormField, createImageObject, createTextBox } from '@/store/factories'
import { nextFieldName } from './fieldNames'
import { FieldView, ImageView, PreviewFieldInput, TextBoxView, TextEditor } from './ObjectView'
import {
  boundingRect,
  isCornerHandle,
  NO_GUIDES,
  resizeByHandle,
  resizeKeepingAspect,
  snapMove,
  snapPoint,
  snapResize,
  type Guides,
  type HandleDir,
  type SnapOptions
} from './snap'
import {
  classes,
  FRAME_GAP_PX,
  MARKER_GAP_PX,
  MARKER_TAG_HEIGHT_PX,
  MARKER_TAG_OFFSET_PX
} from './OverlayLayer.styles'
import { fitTextRect, rectsDiffer } from './textLayout'

export interface OverlayLayerProps {
  pageId: PageId
  widthPt: number
  heightPt: number
  zoom: number
}

const NO_OBJECTS: OverlayObject[] = []
const NO_RECTS: RectPt[] = []
const MIN_SIZE_PT = 8
const MARGIN_PT = 36
const SNAP_THRESHOLD_PX = 6
const DRAG_START_PX = 3
const MIN_CREATE_DRAG_PT = 6
const DEFAULT_FIELD_SIZE = { widthPt: 150, heightPt: 24 }
const TAB_HEIGHT_PX = 32
const MAX_IMAGE_WIDTH_FRACTION = 0.5
const IMAGE_PT_PER_PX = 0.75

const CORNER_DIRS: HandleDir[] = ['nw', 'ne', 'se', 'sw']
const TEXT_DIRS: HandleDir[] = [...CORNER_DIRS, 'e', 'w']

function handlesFor(kind: OverlayObject['kind']): typeof HANDLES {
  const allowed = kind === 'image' ? CORNER_DIRS : kind === 'text' ? TEXT_DIRS : null
  return allowed ? HANDLES.filter((handle) => allowed.includes(handle.dir)) : HANDLES
}

function markerLabel(object: OverlayObject): string {
  if (object.kind === 'field') return `Field · ${object.name}`
  return object.kind === 'image' ? 'Image' : 'Text'
}

const HANDLES: { dir: HandleDir; left: string; top: string; cursor: string }[] = [
  { dir: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
  { dir: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
  { dir: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
  { dir: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
  { dir: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
  { dir: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
  { dir: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
  { dir: 'w', left: '0%', top: '50%', cursor: 'ew-resize' }
]

function selectOnly(objectId: ObjectId): void {
  const { setTool, select } = editorStore.getState()
  setTool('select')
  select([objectId])
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

function onKeyDown(event: KeyboardEvent): void {
  if (isTypingTarget(event.target) || editorStore.getState().isPreview) return
  const { selectedObjectIds, removeObjects, select, setTool, tool, updateObjects, objectsByPageId } =
    editorStore.getState()
  if (event.key === 'Escape') {
    select([])
    if (tool !== 'select') setTool('select')
    return
  }
  if (selectedObjectIds.length === 0) return
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    removeObjects(selectedObjectIds)
    return
  }
  const step = event.shiftKey ? 10 : 1
  const delta = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step]
  }[event.key]
  if (!delta) return
  event.preventDefault()
  const selected = new Set(selectedObjectIds)
  const updates = Object.values(objectsByPageId)
    .flat()
    .filter((object) => selected.has(object.id))
    .map((object) => ({
      id: object.id,
      patch: { rectPt: { ...object.rectPt, xPt: object.rectPt.xPt + delta[0], yPt: object.rectPt.yPt + delta[1] } }
    }))
  updateObjects(updates)
}

let keyboardUsers = 0
function useGlobalKeyboard(): void {
  useEffect(() => {
    if (keyboardUsers === 0) window.addEventListener('keydown', onKeyDown)
    keyboardUsers += 1
    return () => {
      keyboardUsers -= 1
      if (keyboardUsers === 0) window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}

const STRIP_THICKNESS = `${FRAME_GAP_PX}px`
const STRIPS: { left: string; top: string; width: string; height: string }[] = [
  { left: '0', top: `-${FRAME_GAP_PX / 2}px`, width: '100%', height: STRIP_THICKNESS },
  { left: '0', top: `calc(100% - ${FRAME_GAP_PX / 2}px)`, width: '100%', height: STRIP_THICKNESS },
  { left: `-${FRAME_GAP_PX / 2}px`, top: '0', width: STRIP_THICKNESS, height: '100%' },
  { left: `calc(100% - ${FRAME_GAP_PX / 2}px)`, top: '0', width: STRIP_THICKNESS, height: '100%' }
]

function MoveStrips({ onPointerDown }: { onPointerDown(event: ReactPointerEvent): void }) {
  return STRIPS.map((strip, index) => (
    <div
      key={index}
      className={classes.moveStrip}
      style={strip}
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={onPointerDown}
    />
  ))
}

function normalizedRect(a: { xPt: number; yPt: number }, b: { xPt: number; yPt: number }): RectPt {
  return {
    xPt: Math.min(a.xPt, b.xPt),
    yPt: Math.min(a.yPt, b.yPt),
    widthPt: Math.abs(a.xPt - b.xPt),
    heightPt: Math.abs(a.yPt - b.yPt)
  }
}

function loadImageSize(blob: Blob): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Unreadable image'))
    }
    image.src = url
  })
}

export function OverlayLayer({ pageId, widthPt, heightPt, zoom }: OverlayLayerProps) {
  useGlobalKeyboard()
  const layerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pendingImagePoint = useRef({ xPt: 0, yPt: 0 })

  const objects = useEditorStore((state) => state.objectsByPageId[pageId] ?? NO_OBJECTS)
  const snapRects = useEditorStore((state) => state.snapRectsByPageId[pageId] ?? NO_RECTS)
  const tool = useEditorStore((state) => state.tool)
  const selectedIds = useEditorStore((state) => state.selectedObjectIds)
  const isPreview = useEditorStore((state) => state.isPreview)

  const [preview, setPreview] = useState<Record<ObjectId, RectPt> | null>(null)
  const [guides, setGuides] = useState<Guides>(NO_GUIDES)
  const [rubber, setRubber] = useState<RectPt | null>(null)
  const [editingId, setEditingId] = useState<ObjectId | null>(null)
  const [editCaret, setEditCaret] = useState<number | null>(null)
  const editingRef = useRef(editingId)
  editingRef.current = editingId

  useEffect(
    () => () => {
      if (editingRef.current) editorStore.getState().endEdit()
    },
    []
  )

  useEffect(() => {
    const updates = objects.flatMap((object) => {
      if (object.kind !== 'text' || object.id === editingId) return []
      const rectPt = fitTextRect(object, zoom, widthPt)
      return rectsDiffer(rectPt, object.rectPt) ? [{ id: object.id, patch: { rectPt } }] : []
    })
    if (updates.length > 0) editorStore.getState().refitObjects(updates)
  }, [objects, zoom, widthPt, editingId])

  const toPoint = (event: { clientX: number; clientY: number }): { xPt: number; yPt: number } => {
    const bounds = layerRef.current!.getBoundingClientRect()
    return {
      xPt: pxToPt(event.clientX - bounds.left, zoom),
      yPt: pxToPt(event.clientY - bounds.top, zoom)
    }
  }

  const snapOptions = (altKey: boolean, excluded: Set<ObjectId>): SnapOptions => ({
    page: { widthPt, heightPt },
    targets: [...objects.filter((object) => !excluded.has(object.id)).map((o) => o.rectPt), ...snapRects],
    thresholdPt: pxToPt(SNAP_THRESHOLD_PX, zoom),
    marginPt: MARGIN_PT,
    disabled: altKey
  })

  const trackDrag = (
    onMove: (event: PointerEvent) => void,
    onEnd: (event: PointerEvent) => void
  ): void => {
    const finish = (event: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      onEnd(event)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }

  const clearDrag = (): void => {
    setPreview(null)
    setGuides(NO_GUIDES)
    setRubber(null)
  }

  const startMove = (event: ReactPointerEvent, object: OverlayObject): void => {
    if (tool !== 'select') return
    event.stopPropagation()
    const { select, updateObjects } = editorStore.getState()
    if (event.shiftKey) {
      select(
        selectedIds.includes(object.id)
          ? selectedIds.filter((id) => id !== object.id)
          : [...selectedIds, object.id]
      )
      return
    }
    const wasSelected = selectedIds.includes(object.id)
    const movingIds = wasSelected ? selectedIds : [object.id]
    if (!wasSelected) select([object.id])
    const moving = objects.filter((o) => movingIds.includes(o.id))
    if (moving.length === 0) return
    const startRects = Object.fromEntries(moving.map((o) => [o.id, o.rectPt]))
    const startBounds = boundingRect(moving.map((o) => o.rectPt))
    const excluded = new Set(movingIds)
    const origin = { x: event.clientX, y: event.clientY }
    let engaged = false
    let latest: Record<ObjectId, RectPt> | null = null

    trackDrag(
      (move) => {
        if (!engaged && Math.hypot(move.clientX - origin.x, move.clientY - origin.y) < DRAG_START_PX) return
        engaged = true
        const dx = pxToPt(move.clientX - origin.x, zoom)
        const dy = pxToPt(move.clientY - origin.y, zoom)
        const proposed = { ...startBounds, xPt: startBounds.xPt + dx, yPt: startBounds.yPt + dy }
        const snapped = snapMove(proposed, snapOptions(move.altKey, excluded))
        const shiftX = snapped.rect.xPt - startBounds.xPt
        const shiftY = snapped.rect.yPt - startBounds.yPt
        latest = Object.fromEntries(
          Object.entries(startRects).map(([id, rect]) => [
            id,
            { ...rect, xPt: rect.xPt + shiftX, yPt: rect.yPt + shiftY }
          ])
        )
        setPreview(latest)
        setGuides(snapped.guides)
      },
      () => {
        clearDrag()
        if (!engaged) {
          if (wasSelected && movingIds.length > 1) select([object.id])
          return
        }
        if (latest) {
          updateObjects(Object.entries(latest).map(([id, rectPt]) => ({ id, patch: { rectPt } })))
        }
      }
    )
  }

  const startResize = (event: ReactPointerEvent, object: OverlayObject, handle: HandleDir): void => {
    event.stopPropagation()
    event.preventDefault()
    const origin = { x: event.clientX, y: event.clientY }
    const excluded = new Set([object.id])
    let latest: RectPt | null = null

    trackDrag(
      (move) => {
        const dx = pxToPt(move.clientX - origin.x, zoom)
        const dy = object.kind === 'text' ? 0 : pxToPt(move.clientY - origin.y, zoom)
        if (object.kind === 'image' && isCornerHandle(handle) && !move.shiftKey) {
          latest = resizeKeepingAspect(object.rectPt, handle, dx, dy, MIN_SIZE_PT)
          setPreview({ [object.id]: latest })
          setGuides(NO_GUIDES)
          return
        }
        const proposed = resizeByHandle(object.rectPt, handle, dx, dy, MIN_SIZE_PT)
        const snapped = snapResize(proposed, handle, snapOptions(move.altKey, excluded))
        const tooSmall = snapped.rect.widthPt < MIN_SIZE_PT || snapped.rect.heightPt < MIN_SIZE_PT
        latest = tooSmall ? proposed : snapped.rect
        if (object.kind === 'text') latest = fitTextRect({ ...object, rectPt: latest, autoWidth: false }, zoom, widthPt)
        setPreview({ [object.id]: latest })
        setGuides(tooSmall ? NO_GUIDES : snapped.guides)
      },
      () => {
        clearDrag()
        if (latest) {
          const patch =
            object.kind === 'text' && latest.widthPt !== object.rectPt.widthPt
              ? { rectPt: latest, autoWidth: false }
              : { rectPt: latest }
          editorStore.getState().updateObjects([{ id: object.id, patch }])
        }
      }
    )
  }

  const placeImage = async (file: File): Promise<void> => {
    const mime = file.type === 'image/png' || file.type === 'image/jpeg' ? file.type : null
    if (!mime) return
    const { width, height } = await loadImageSize(file)
    const bytes = new Uint8Array(await file.arrayBuffer())
    let widthPtNatural = width * IMAGE_PT_PER_PX
    let heightPtNatural = height * IMAGE_PT_PER_PX
    const maxWidth = widthPt * MAX_IMAGE_WIDTH_FRACTION
    if (widthPtNatural > maxWidth) {
      heightPtNatural *= maxWidth / widthPtNatural
      widthPtNatural = maxWidth
    }
    const { addAsset, addObject } = editorStore.getState()
    const assetId = addAsset({ bytes, mime })
    const rectPt = {
      xPt: Math.max(0, Math.min(pendingImagePoint.current.xPt, widthPt - widthPtNatural)),
      yPt: Math.max(0, Math.min(pendingImagePoint.current.yPt, heightPt - heightPtNatural)),
      widthPt: widthPtNatural,
      heightPt: heightPtNatural
    }
    const object = createImageObject(rectPt, assetId)
    addObject(pageId, object)
    selectOnly(object.id)
  }

  const beginEditing = (objectId: ObjectId, caret: number | null): void => {
    editorStore.getState().beginEdit()
    setEditCaret(caret)
    setEditingId(objectId)
  }

  const finishEditing = (objectId: ObjectId, text: string): void => {
    if (editingRef.current !== objectId) return
    editingRef.current = null
    setEditingId(null)
    const { removeObjects, endEdit } = editorStore.getState()
    if (text.trim() === '') removeObjects([objectId])
    endEdit()
  }

  const changeText = (object: TextBox, text: string): void => {
    const rectPt = fitTextRect({ ...object, text }, zoom, widthPt)
    editorStore.getState().updateObject(object.id, { text, rectPt })
  }

  const caretIndexAt = (event: { clientX: number; clientY: number }, object: TextBox): number | null => {
    const position = document.caretPositionFromPoint?.(event.clientX, event.clientY)
    const node = position?.offsetNode
    return node?.nodeType === Node.TEXT_NODE && node.textContent === object.text ? position!.offset : null
  }

  const createTextBoxForEditing = (rect: RectPt, autoWidth: boolean): void => {
    const style = editorStore.getState().toolbarStyle
    const draft = createTextBox(rect, style, '', autoWidth)
    const fitted = { ...draft, rectPt: fitTextRect(draft, zoom, widthPt) }
    const { beginEdit, addObject } = editorStore.getState()
    beginEdit()
    addObject(pageId, fitted)
    selectOnly(fitted.id)
    setEditCaret(null)
    setEditingId(fitted.id)
  }

  const onLayerPointerDown = (event: ReactPointerEvent): void => {
    if (tool === 'select' || event.button !== 0) return
    event.preventDefault()
    const state = editorStore.getState()
    const start = toPoint(event)
    if (tool === 'image') {
      pendingImagePoint.current = start
      fileInputRef.current?.click()
      return
    }
    const options = (alt: boolean): SnapOptions => snapOptions(alt, new Set())
    const startSnapped = snapPoint(start, options(event.altKey))
    let latest: RectPt = { ...startSnapped, widthPt: 0, heightPt: 0 }
    let dragged = false

    trackDrag(
      (move) => {
        const end = snapPoint(toPoint(move), options(move.altKey))
        latest = normalizedRect(startSnapped, end)
        dragged = latest.widthPt >= MIN_CREATE_DRAG_PT || latest.heightPt >= MIN_CREATE_DRAG_PT
        setRubber(dragged ? latest : null)
        setGuides(end.guides)
      },
      () => {
        clearDrag()
        const style = state.toolbarStyle
        if (tool === 'text') {
          createTextBoxForEditing(
            dragged ? { ...latest, widthPt: Math.max(latest.widthPt, MIN_SIZE_PT) } : { ...latest, widthPt: 0 },
            !dragged
          )
          return
        }
        const rectPt = dragged
          ? {
              ...latest,
              widthPt: Math.max(latest.widthPt, MIN_SIZE_PT),
              heightPt: Math.max(latest.heightPt, MIN_SIZE_PT)
            }
          : { xPt: latest.xPt, yPt: latest.yPt, ...DEFAULT_FIELD_SIZE }
        const field = createFormField(
          'text',
          nextFieldName(editorStore.getState().objectsByPageId),
          rectPt,
          style
        )
        state.addObject(pageId, field)
        selectOnly(field.id)
      }
    )
  }

  const cursor = tool === 'text' ? 'text' : tool === 'select' ? undefined : tool === 'image' ? 'copy' : 'crosshair'
  const showHandles = selectedIds.length === 1 && tool === 'select'
  const px = (valuePt: number): number => ptToPx(valuePt, zoom)

  const selectedHere = tool === 'select' && !isPreview ? objects.filter((object) => selectedIds.includes(object.id)) : []
  const groupBounds =
    selectedHere.length > 0 ? boundingRect(selectedHere.map((object) => preview?.[object.id] ?? object.rectPt)) : null
  const tabAbove = groupBounds ? px(groupBounds.yPt) - FRAME_GAP_PX * 2 - TAB_HEIGHT_PX >= 0 : true
  const tabLabel = selectedHere.length === 1 && selectedHere[0]!.kind === 'field' ? selectedHere[0]!.name : null

  const deleteSelection = (): void => {
    const { removeObjects, endEdit, selectedObjectIds } = editorStore.getState()
    removeObjects(selectedObjectIds)
    if (editingRef.current) {
      editingRef.current = null
      setEditingId(null)
      endEdit()
    }
  }

  return (
    <div
      ref={layerRef}
      className={classes.layer}
      data-testid={`overlay-${pageId}`}
      style={{ pointerEvents: tool === 'select' ? 'none' : 'auto', cursor }}
      onPointerDown={onLayerPointerDown}
    >
      {objects.map((object) => {
        const rect = preview?.[object.id] ?? object.rectPt
        const selected = selectedIds.includes(object.id)
        const editing = editingId === object.id && object.kind === 'text'
        return (
          <div
            key={object.id}
            className={`${classes.object} ${selected ? classes.selected : ''}`}
            data-object-id={object.id}
            data-kind={object.kind}
            style={{
              left: px(rect.xPt),
              top: px(rect.yPt),
              width: px(rect.widthPt),
              height: px(rect.heightPt),
              pointerEvents: isPreview ? (object.kind === 'field' ? 'auto' : 'none') : tool === 'select' ? 'auto' : 'none',
              cursor: tool === 'select' && !editing && !isPreview ? 'move' : undefined
            }}
            onPointerDown={isPreview ? undefined : (event) => startMove(event, object)}
            onDoubleClick={(event) => {
              if (object.kind === 'text' && tool === 'select' && !editing && !isPreview) {
                beginEditing(object.id, caretIndexAt(event, object))
              }
            }}
          >
            {editing && object.kind === 'text' ? (
              <TextEditor
                style={object.style}
                zoom={zoom}
                initialText={object.text}
                initialCaret={editCaret}
                onChange={(text) => changeText(object, text)}
                onCommit={(text) => finishEditing(object.id, text)}
              />
            ) : (
              <>
                {object.kind === 'text' && <TextBoxView object={object} zoom={zoom} />}
                {object.kind === 'image' && <ImageView object={object} />}
                {object.kind === 'field' &&
                  (isPreview ? (
                    <PreviewFieldInput object={object} zoom={zoom} />
                  ) : (
                    <FieldView object={object} zoom={zoom} />
                  ))}
              </>
            )}
            {!selected && !isPreview && (
              <>
                <div className={classes.marker} data-testid="object-marker" aria-hidden="true" />
                <div
                  className={classes.markerTag}
                  data-testid="object-marker-tag"
                  aria-hidden="true"
                  style={
                    px(rect.yPt) - MARKER_GAP_PX - MARKER_TAG_OFFSET_PX - MARKER_TAG_HEIGHT_PX >= 0
                      ? { bottom: `calc(100% + ${MARKER_GAP_PX + MARKER_TAG_OFFSET_PX}px)` }
                      : { top: `calc(100% + ${MARKER_GAP_PX + MARKER_TAG_OFFSET_PX}px)` }
                  }
                >
                  {markerLabel(object)}
                </div>
              </>
            )}
            <div className={classes.frame}>
              {selected && showHandles && editing && <MoveStrips onPointerDown={(event) => startMove(event, object)} />}
              {selected && showHandles &&
                handlesFor(object.kind).map((handle) => (
                  <div
                    key={handle.dir}
                    className={classes.handle}
                    data-handle={handle.dir}
                    style={{ left: handle.left, top: handle.top, cursor: handle.cursor }}
                    onMouseDown={(event) => event.preventDefault()}
                    onPointerDown={(event) => startResize(event, object, handle.dir)}
                  />
                ))}
            </div>
          </div>
        )
      })}

      {groupBounds && (
        <div
          className={classes.tab}
          data-testid="move-tab"
          style={{
            left: px(groupBounds.xPt) - FRAME_GAP_PX,
            top: tabAbove
              ? px(groupBounds.yPt) - FRAME_GAP_PX * 2 - TAB_HEIGHT_PX
              : px(groupBounds.yPt + groupBounds.heightPt) + FRAME_GAP_PX * 2
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className={`${classes.tabButton} ${classes.tabGrip}`}
            aria-label="Drag to move"
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={(event) => startMove(event, selectedHere[0]!)}
          >
            <IconGripVertical size={16} />
          </button>
          {tabLabel !== null && <span className={classes.tabLabel}>{tabLabel}</span>}
          <button
            type="button"
            className={classes.tabButton}
            aria-label="Delete"
            onMouseDown={(event) => event.preventDefault()}
            onClick={deleteSelection}
          >
            <IconTrash size={15} />
          </button>
        </div>
      )}

      {!isPreview && rubber && (
        <div
          className={classes.rubber}
          style={{ left: px(rubber.xPt), top: px(rubber.yPt), width: px(rubber.widthPt), height: px(rubber.heightPt) }}
        />
      )}

      {!isPreview && guides.xPt.map((x) => (
        <div
          key={`gx${x}`}
          className={classes.guide}
          data-guide="x"
          style={{ left: px(x), top: 0, width: 1, height: px(heightPt) }}
        />
      ))}
      {!isPreview && guides.yPt.map((y) => (
        <div
          key={`gy${y}`}
          className={classes.guide}
          data-guide="y"
          style={{ top: px(y), left: 0, height: 1, width: px(widthPt) }}
        />
      ))}

      <input
        ref={fileInputRef}
        className={classes.hiddenInput}
        type="file"
        accept="image/png,image/jpeg"
        aria-label="Choose image"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void placeImage(file)
        }}
      />
    </div>
  )
}
