import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { DraftCreation } from '@shared/drafts'
import { US_LETTER_PT, type SizePt } from '@shared/geometry'
import type {
  Asset,
  AssetId,
  EditSnapshot,
  FormField,
  FormValue,
  ImageObject,
  ObjectId,
  OpenFileRef,
  OverlayObject,
  PageEntry,
  PageId,
  PageSource,
  RectPt,
  SaveInput,
  StyledObject,
  TextBox,
  TextStyle,
  Tool
} from '@shared/types'

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 4
export const HISTORY_LIMIT = 200

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: 'Helvetica',
  fontSizePt: 11,
  bold: false,
  italic: false,
  colorHex: '#171a21'
}

export type IncomingSource = Extract<PageSource, { kind: 'external' | 'image' }>

export interface IncomingPage extends SizePt {
  source: IncomingSource
}

export interface IncomingPages {
  assets: Record<AssetId, Asset>
  pages: IncomingPage[]
}

export interface RestoreDraftInput {
  draftId: string
  file: OpenFileRef
  originalBytes: Uint8Array | null
  assets: Record<AssetId, Asset>
  creation: DraftCreation | null
  edit: EditSnapshot
}

export interface LoadDocumentInput {
  file: OpenFileRef
  bytes: Uint8Array
  pageSizesPt: SizePt[]
}

export interface SavedRevision {
  draftId: string
  edit: EditSnapshot
}

export type ObjectPatch =
  | Partial<Omit<TextBox, 'id' | 'kind'>>
  | Partial<Omit<ImageObject, 'id' | 'kind'>>
  | Partial<Omit<FormField, 'id' | 'kind'>>

export interface ObjectUpdate {
  id: ObjectId
  patch: ObjectPatch
}

export interface EditorState extends EditSnapshot {
  originalBytes: Uint8Array | null
  assets: Record<AssetId, Asset>
  file: OpenFileRef | null
  creation: DraftCreation | null
  draftId: string
  isDirty: boolean
  isPreview: boolean
  past: EditSnapshot[]
  future: EditSnapshot[]
  tool: Tool
  selectedObjectIds: ObjectId[]
  selectedPageIds: PageId[]
  zoom: number
  toolbarStyle: TextStyle
  snapRectsByPageId: Record<PageId, RectPt[]>
}

export interface EditorActions {
  loadDocument(input: LoadDocumentInput): void
  restoreDraft(input: RestoreDraftInput): void
  setPreview(isPreview: boolean): void
  newBlankDocument(): void
  closeDocument(): void
  markSaved(file: OpenFileRef, saved: SavedRevision): void

  addAsset(asset: Asset): AssetId
  insertBlankPage(afterIndex: number): PageId
  insertIncomingPages(afterIndex: number, incoming: IncomingPages): PageId[]
  createDocumentFromPages(name: string, incoming: IncomingPages, creation: DraftCreation): void
  deletePage(pageId: PageId): void
  deletePages(pageIds: PageId[]): void
  movePage(pageId: PageId, toIndex: number): void
  movePages(pageIds: PageId[], toIndex: number): void
  selectPages(pageIds: PageId[]): void

  addObject(pageId: PageId, object: OverlayObject): void
  updateObject(objectId: ObjectId, patch: ObjectPatch): void
  updateObjects(updates: ObjectUpdate[]): void
  removeObjects(objectIds: ObjectId[]): void
  refitObjects(updates: ObjectUpdate[]): void
  beginEdit(): void
  endEdit(): void
  setSnapRects(pageId: PageId, rects: RectPt[]): void
  setFormValue(fieldName: string, value: FormValue): void

  undo(): void
  redo(): void

  setTool(tool: Tool): void
  select(objectIds: ObjectId[]): void
  setZoom(zoom: number): void
  setToolbarStyle(patch: Partial<TextStyle>): void
}

export type EditorStore = EditorState & EditorActions

const initialState: EditorState = {
  pages: [],
  objectsByPageId: {},
  formValues: {},
  originalBytes: null,
  assets: {},
  file: null,
  creation: null,
  draftId: '',
  isDirty: false,
  isPreview: false,
  past: [],
  future: [],
  tool: 'select',
  selectedObjectIds: [],
  selectedPageIds: [],
  zoom: 1,
  toolbarStyle: DEFAULT_TEXT_STYLE,
  snapRectsByPageId: {}
}

export function newId(): string {
  return crypto.randomUUID()
}

export function isStyledObject(object: OverlayObject): object is StyledObject {
  return object.kind === 'text' || object.kind === 'field'
}

export function findObject(
  objectsByPageId: Record<PageId, OverlayObject[]>,
  objectId: ObjectId
): OverlayObject | undefined {
  for (const objects of Object.values(objectsByPageId)) {
    const found = objects.find((object) => object.id === objectId)
    if (found) return found
  }
  return undefined
}

function snapshotOf(state: EditSnapshot): EditSnapshot {
  return {
    pages: state.pages,
    objectsByPageId: state.objectsByPageId,
    formValues: state.formValues
  }
}

function mapObjects(
  objectsByPageId: Record<PageId, OverlayObject[]>,
  transform: (object: OverlayObject) => OverlayObject | null
): Record<PageId, OverlayObject[]> {
  const next: Record<PageId, OverlayObject[]> = {}
  for (const [pageId, objects] of Object.entries(objectsByPageId)) {
    next[pageId] = objects.flatMap((object) => transform(object) ?? [])
  }
  return next
}

function sameObjects(
  a: Record<PageId, OverlayObject[]>,
  b: Record<PageId, OverlayObject[]>
): boolean {
  const pageIds = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const pageId of pageIds) {
    const left = a[pageId] ?? []
    const right = b[pageId] ?? []
    if (left.length !== right.length || left.some((object, index) => object !== right[index])) return false
  }
  return true
}

function sameEdit(a: EditSnapshot, b: EditSnapshot): boolean {
  return a.pages === b.pages && a.formValues === b.formValues && sameObjects(a.objectsByPageId, b.objectsByPageId)
}

interface EditTransaction {
  base: EditSnapshot
  isDirty: boolean
  future: EditSnapshot[]
}

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

function clampIndex(index: number, max: number): number {
  return Math.min(max, Math.max(0, index))
}

export function createEditorStore(): StoreApi<EditorStore> {
  return createStore<EditorStore>()((set, get) => {
    let transaction: EditTransaction | null = null

    const commit = (edit: Partial<EditSnapshot>, extra: Partial<EditorState> = {}): void => {
      const state = get()
      if (transaction) {
        set({ ...edit, ...extra, future: [], isDirty: true })
        return
      }
      set({
        ...edit,
        ...extra,
        past: [...state.past, snapshotOf(state)].slice(-HISTORY_LIMIT),
        future: [],
        isDirty: true
      })
    }

    const insertPages = (afterIndex: number, entries: PageEntry[]): void => {
      const { pages } = get()
      const at = clampIndex(afterIndex + 1, pages.length)
      commit(
        { pages: [...pages.slice(0, at), ...entries, ...pages.slice(at)] },
        { selectedPageIds: entries.map((entry) => entry.id) }
      )
    }

    const restore = (snapshot: EditSnapshot, past: EditSnapshot[], future: EditSnapshot[]): void => {
      const objectIds = new Set(
        Object.values(snapshot.objectsByPageId).flatMap((objects) => objects.map((o) => o.id))
      )
      const pageIds = new Set(snapshot.pages.map((page) => page.id))
      set({
        ...snapshot,
        past,
        future,
        isDirty: true,
        selectedObjectIds: get().selectedObjectIds.filter((id) => objectIds.has(id)),
        selectedPageIds: get().selectedPageIds.filter((id) => pageIds.has(id))
      })
    }

    const resetDocument = (extra: Partial<EditorState>): void => {
      transaction = null
      set({ ...initialState, draftId: newId(), toolbarStyle: get().toolbarStyle, zoom: get().zoom, ...extra })
    }

    return {
      ...initialState,

      loadDocument({ file, bytes, pageSizesPt }) {
        const pages: PageEntry[] = pageSizesPt.map((size, originalPageIndex) => ({
          id: newId(),
          source: { kind: 'original', originalPageIndex },
          ...size
        }))
        resetDocument({ pages, originalBytes: bytes, file })
      },

      restoreDraft({ draftId, file, originalBytes, assets, creation, edit }) {
        resetDocument({ ...edit, draftId, file, originalBytes, assets, creation, isDirty: true })
      },

      setPreview(isPreview) {
        if (isPreview === get().isPreview) return
        set(
          isPreview
            ? { isPreview, tool: 'select', selectedObjectIds: [] }
            : { isPreview }
        )
      },

      newBlankDocument() {
        resetDocument({
          pages: [{ id: newId(), source: { kind: 'blank' }, ...US_LETTER_PT }],
          file: { name: 'Untitled.pdf', handle: null },
          isDirty: true
        })
      },

      closeDocument() {
        resetDocument({})
      },

      markSaved(file, saved) {
        const state = get()
        if (state.draftId !== saved.draftId) return
        set({ file, isDirty: !sameEdit(state, saved.edit) })
      },

      addAsset(asset) {
        const assetId = newId()
        set({ assets: { ...get().assets, [assetId]: asset } })
        return assetId
      },

      insertBlankPage(afterIndex) {
        const { pages } = get()
        const reference = pages[clampIndex(afterIndex, pages.length - 1)]
        const size = reference
          ? { widthPt: reference.widthPt, heightPt: reference.heightPt }
          : US_LETTER_PT
        const entry: PageEntry = { id: newId(), source: { kind: 'blank' }, ...size }
        insertPages(afterIndex, [entry])
        return entry.id
      },

      insertIncomingPages(afterIndex, { assets, pages: incoming }) {
        const entries: PageEntry[] = incoming.map(({ source, widthPt, heightPt }) => ({
          id: newId(),
          source,
          widthPt,
          heightPt
        }))
        if (entries.length === 0) return []
        const { pages } = get()
        const at = clampIndex(afterIndex + 1, pages.length)
        commit(
          { pages: [...pages.slice(0, at), ...entries, ...pages.slice(at)] },
          {
            assets: { ...get().assets, ...assets },
            selectedPageIds: entries.map((entry) => entry.id),
            selectedObjectIds: []
          }
        )
        return entries.map((entry) => entry.id)
      },

      createDocumentFromPages(name, { assets, pages: incoming }, creation) {
        const pages: PageEntry[] = incoming.map(({ source, widthPt, heightPt }) => ({
          id: newId(),
          source,
          widthPt,
          heightPt
        }))
        resetDocument({
          pages,
          assets,
          selectedPageIds: pages.map((page) => page.id),
          file: { name, handle: null },
          creation,
          isDirty: true
        })
      },

      deletePage(pageId) {
        get().deletePages([pageId])
      },

      deletePages(pageIds) {
        const { pages, objectsByPageId, selectedObjectIds, selectedPageIds } = get()
        const doomed = new Set(pageIds.filter((id) => pages.some((page) => page.id === id)))
        if (doomed.size === 0) return
        if (doomed.size === pages.length) {
          const survivor = pages.find((page) => doomed.has(page.id))!
          doomed.delete(survivor.id)
          if (doomed.size === 0) return
        }
        const remaining = { ...objectsByPageId }
        const removedObjectIds = new Set<ObjectId>()
        for (const id of doomed) {
          for (const object of remaining[id] ?? []) removedObjectIds.add(object.id)
          delete remaining[id]
        }
        commit(
          { pages: pages.filter((page) => !doomed.has(page.id)), objectsByPageId: remaining },
          {
            selectedObjectIds: selectedObjectIds.filter((id) => !removedObjectIds.has(id)),
            selectedPageIds: selectedPageIds.filter((id) => !doomed.has(id))
          }
        )
      },

      movePages(pageIds, toIndex) {
        const { pages } = get()
        const moving = new Set(pageIds)
        const block = pages.filter((page) => moving.has(page.id))
        if (block.length === 0) return
        const rest = pages.filter((page) => !moving.has(page.id))
        const at = clampIndex(toIndex, rest.length)
        const next = [...rest.slice(0, at), ...block, ...rest.slice(at)]
        if (next.every((page, index) => page === pages[index])) return
        commit({ pages: next })
      },

      selectPages(pageIds) {
        set({ selectedPageIds: pageIds })
      },

      movePage(pageId, toIndex) {
        const { pages } = get()
        const from = pages.findIndex((page) => page.id === pageId)
        if (from < 0) return
        const to = clampIndex(toIndex, pages.length - 1)
        if (to === from) return
        const next = pages.filter((page) => page.id !== pageId)
        next.splice(to, 0, pages[from])
        commit({ pages: next })
      },

      addObject(pageId, object) {
        const { objectsByPageId, pages } = get()
        if (!pages.some((page) => page.id === pageId)) return
        commit({
          objectsByPageId: {
            ...objectsByPageId,
            [pageId]: [...(objectsByPageId[pageId] ?? []), object]
          }
        })
      },

      updateObject(objectId, patch) {
        const { objectsByPageId } = get()
        if (!findObject(objectsByPageId, objectId)) return
        commit({
          objectsByPageId: mapObjects(objectsByPageId, (object) =>
            object.id === objectId ? ({ ...object, ...patch } as OverlayObject) : object
          )
        })
      },

      updateObjects(updates) {
        const { objectsByPageId } = get()
        const patches = new Map(updates.map((update) => [update.id, update.patch]))
        if (![...patches.keys()].some((id) => findObject(objectsByPageId, id))) return
        commit({
          objectsByPageId: mapObjects(objectsByPageId, (object) => {
            const patch = patches.get(object.id)
            return patch ? ({ ...object, ...patch } as OverlayObject) : object
          })
        })
      },

      refitObjects(updates) {
        const patches = new Map(updates.map((update) => [update.id, update.patch]))
        set({
          objectsByPageId: mapObjects(get().objectsByPageId, (object) => {
            const patch = patches.get(object.id)
            return patch ? ({ ...object, ...patch } as OverlayObject) : object
          })
        })
      },

      beginEdit() {
        const state = get()
        transaction = { base: snapshotOf(state), isDirty: state.isDirty, future: state.future }
      },

      endEdit() {
        const finished = transaction
        transaction = null
        if (!finished) return
        const state = get()
        if (sameEdit(finished.base, state)) set({ isDirty: finished.isDirty, future: finished.future })
        else set({ past: [...state.past, finished.base].slice(-HISTORY_LIMIT) })
      },

      setSnapRects(pageId, rects) {
        set({ snapRectsByPageId: { ...get().snapRectsByPageId, [pageId]: rects } })
      },

      removeObjects(objectIds) {
        const ids = new Set(objectIds)
        const { objectsByPageId, selectedObjectIds } = get()
        commit(
          { objectsByPageId: mapObjects(objectsByPageId, (o) => (ids.has(o.id) ? null : o)) },
          { selectedObjectIds: selectedObjectIds.filter((id) => !ids.has(id)) }
        )
      },

      setFormValue(fieldName, value) {
        commit({ formValues: { ...get().formValues, [fieldName]: value } })
      },

      undo() {
        const { past, future } = get()
        const previous = past[past.length - 1]
        if (!previous) return
        restore(previous, past.slice(0, -1), [...future, snapshotOf(get())])
      },

      redo() {
        const { past, future } = get()
        const next = future[future.length - 1]
        if (!next) return
        restore(next, [...past, snapshotOf(get())], future.slice(0, -1))
      },

      setTool(tool) {
        set({ tool, selectedObjectIds: tool === 'select' ? get().selectedObjectIds : [] })
      },

      select(objectIds) {
        const firstId = objectIds[0]
        const first = firstId === undefined ? undefined : findObject(get().objectsByPageId, firstId)
        set({
          selectedObjectIds: objectIds,
          toolbarStyle: first && isStyledObject(first) ? first.style : get().toolbarStyle
        })
      },

      setZoom(zoom) {
        set({ zoom: clampZoom(zoom) })
      },

      setToolbarStyle(patch) {
        const { toolbarStyle, selectedObjectIds, objectsByPageId } = get()
        const nextStyle = { ...toolbarStyle, ...patch }
        const ids = new Set(selectedObjectIds)
        const hasStyledSelection = selectedObjectIds.some((id) => {
          const object = findObject(objectsByPageId, id)
          return object !== undefined && isStyledObject(object)
        })
        if (!hasStyledSelection) {
          set({ toolbarStyle: nextStyle })
          return
        }
        commit(
          {
            objectsByPageId: mapObjects(objectsByPageId, (object) =>
              ids.has(object.id) && isStyledObject(object)
                ? { ...object, style: { ...object.style, ...patch } }
                : object
            )
          },
          { toolbarStyle: nextStyle }
        )
      }
    }
  })
}

export const editorStore = createEditorStore()

export function useEditorStore<T>(selector: (state: EditorStore) => T): T {
  return useStore(editorStore, selector)
}

export function selectSaveInput(state: EditorState): SaveInput {
  return {
    originalBytes: state.originalBytes,
    assets: state.assets,
    pages: state.pages,
    objectsByPageId: state.objectsByPageId,
    formValues: state.formValues
  }
}

export function selectRevision(state: EditorState): SavedRevision {
  return { draftId: state.draftId, edit: snapshotOf(state) }
}

export const selectCanUndo = (state: EditorState): boolean => state.past.length > 0
export const selectCanRedo = (state: EditorState): boolean => state.future.length > 0
