import { beforeEach, describe, expect, it } from 'vitest'
import type { StoreApi } from 'zustand/vanilla'
import { createEditorStore, DEFAULT_TEXT_STYLE, MAX_ZOOM, MIN_ZOOM, selectRevision, type EditorStore } from './editorStore'
import { createFormField, createImageObject, createTextBox } from './factories'

const rect = { xPt: 10, yPt: 20, widthPt: 100, heightPt: 30 }
const size = { widthPt: 612, heightPt: 792 }

let store: StoreApi<EditorStore>
const state = (): EditorStore => store.getState()

beforeEach(() => {
  store = createEditorStore()
  state().loadDocument({
    file: { name: 'a.pdf', handle: 'h' },
    bytes: new Uint8Array([1]),
    pageSizesPt: [size, size, size]
  })
})

describe('document', () => {
  it('loads pages from original page indexes with unique ids', () => {
    const { pages, isDirty, originalBytes } = state()
    expect(pages.map((p) => p.source)).toEqual(
      [0, 1, 2].map((i) => ({ kind: 'original', originalPageIndex: i }))
    )
    expect(new Set(pages.map((p) => p.id)).size).toBe(3)
    expect(isDirty).toBe(false)
    expect(originalBytes).toEqual(new Uint8Array([1]))
  })

  it('starts a blank document as dirty with one page and no bytes', () => {
    state().newBlankDocument()
    expect(state().pages).toHaveLength(1)
    expect(state().pages[0].source.kind).toBe('blank')
    expect(state().originalBytes).toBeNull()
    expect(state().isDirty).toBe(true)
  })

  it('markSaved clears dirty and updates the file', () => {
    state().insertBlankPage(0)
    state().markSaved({ name: 'b.pdf', handle: 'x' }, selectRevision(state()))
    expect(state().isDirty).toBe(false)
    expect(state().file?.name).toBe('b.pdf')
  })

  it('markSaved keeps edits made during the save dirty, and follows the saved file', () => {
    state().insertBlankPage(0)
    const saved = selectRevision(state())
    state().insertBlankPage(0)
    state().markSaved({ name: 'b.pdf', handle: 'x' }, saved)
    expect(state().isDirty).toBe(true)
    expect(state().file?.name).toBe('b.pdf')
  })

  it('markSaved ignores a save that finishes after another document replaced it', () => {
    const saved = selectRevision(state())
    state().newBlankDocument()
    state().markSaved({ name: 'b.pdf', handle: 'x' }, saved)
    expect(state().isDirty).toBe(true)
    expect(state().file?.name).toBe('Untitled.pdf')
  })

  it('closeDocument resets the document but keeps zoom', () => {
    state().setZoom(2)
    state().closeDocument()
    expect(state().file).toBeNull()
    expect(state().pages).toEqual([])
    expect(state().zoom).toBe(2)
  })
})

describe('pages', () => {
  it('inserts a blank page after an index', () => {
    const id = state().insertBlankPage(0)
    expect(state().pages[1].id).toBe(id)
    expect(state().pages).toHaveLength(4)
    expect(state().isDirty).toBe(true)
  })

  it('inserts external and image pages as one undo step and selects them', () => {
    const incoming = {
      assets: {
        pdf: { bytes: new Uint8Array(), mime: 'application/pdf' as const },
        img: { bytes: new Uint8Array(), mime: 'image/jpeg' as const }
      },
      pages: [
        { ...size, source: { kind: 'external' as const, assetId: 'pdf', sourcePageIndex: 4 } },
        { ...size, source: { kind: 'external' as const, assetId: 'pdf', sourcePageIndex: 1 } },
        { ...size, source: { kind: 'image' as const, assetId: 'img' } }
      ]
    }
    const ids = state().insertIncomingPages(0, incoming)
    expect(state().pages.slice(1, 4).map((p) => p.id)).toEqual(ids)
    expect(state().pages.slice(1, 4).map((p) => p.source)).toEqual(incoming.pages.map((p) => p.source))
    expect(state().pages).toHaveLength(6)
    expect(state().selectedPageIds).toEqual(ids)
    expect(Object.keys(state().assets)).toEqual(['pdf', 'img'])
    state().undo()
    expect(state().pages).toHaveLength(3)
    expect(state().selectedPageIds).toEqual([])
  })

  it('creates an unsaved document from incoming pages', () => {
    const pages = [{ ...size, source: { kind: 'image' as const, assetId: 'img' } }]
    state().createDocumentFromPages('Untitled.pdf', {
      assets: { img: { bytes: new Uint8Array(), mime: 'image/png' } },
      pages
    }, { kind: 'images', count: 1 })
    expect(state().creation).toEqual({ kind: 'images', count: 1 })
    expect(state().file).toEqual({ name: 'Untitled.pdf', handle: null })
    expect(state().originalBytes).toBeNull()
    expect(state().pages).toHaveLength(1)
    expect(state().isDirty).toBe(true)
  })

  it('moves several pages as one undo step', () => {
    state().insertBlankPage(2)
    state().insertBlankPage(3)
    const [a, b, c, d, e] = state().pages.map((p) => p.id)
    state().movePages([b, d], 3)
    expect(state().pages.map((p) => p.id)).toEqual([a, c, e, b, d])
    state().undo()
    expect(state().pages.map((p) => p.id)).toEqual([a, b, c, d, e])
  })

  it('deletes several pages as one undo step and keeps the last page', () => {
    const [a, b, c] = state().pages.map((p) => p.id)
    state().deletePages([a, c])
    expect(state().pages.map((p) => p.id)).toEqual([b])
    state().undo()
    expect(state().pages).toHaveLength(3)
    state().deletePages([a, b, c])
    expect(state().pages.map((p) => p.id)).toEqual([a])
  })

  it('deletes a page with its objects and keeps at least one page', () => {
    const [first, second, third] = state().pages
    const box = createTextBox(rect)
    state().addObject(first.id, box)
    state().select([box.id])
    state().deletePage(first.id)
    expect(state().pages.map((p) => p.id)).toEqual([second.id, third.id])
    expect(state().objectsByPageId[first.id]).toBeUndefined()
    expect(state().selectedObjectIds).toEqual([])
    state().deletePage(second.id)
    state().deletePage(third.id)
    expect(state().pages).toHaveLength(1)
  })

  it('reorders pages', () => {
    const ids = state().pages.map((p) => p.id)
    state().movePage(ids[0], 2)
    expect(state().pages.map((p) => p.id)).toEqual([ids[1], ids[2], ids[0]])
    state().movePage(ids[0], 0)
    expect(state().pages.map((p) => p.id)).toEqual(ids)
  })
})

describe('objects', () => {
  it('adds, updates and removes objects', () => {
    const pageId = state().pages[0].id
    const box = createTextBox(rect, DEFAULT_TEXT_STYLE, 'hi')
    state().addObject(pageId, box)
    state().updateObject(box.id, { rectPt: { ...rect, xPt: 50 } })
    expect(state().objectsByPageId[pageId][0].rectPt.xPt).toBe(50)
    state().removeObjects([box.id])
    expect(state().objectsByPageId[pageId]).toEqual([])
  })

  it('ignores objects for unknown pages', () => {
    state().addObject('missing', createImageObject(rect, 'a'))
    expect(state().isDirty).toBe(false)
  })

  it('stores form values', () => {
    state().setFormValue('name', 'Alex')
    expect(state().formValues).toEqual({ name: 'Alex' })
  })
})

describe('undo and redo', () => {
  it('undoes and redoes page and object edits', () => {
    const pageId = state().pages[0].id
    state().addObject(pageId, createFormField('text', 'f', rect))
    state().insertBlankPage(0)
    state().undo()
    expect(state().pages).toHaveLength(3)
    state().undo()
    expect(state().objectsByPageId[pageId]).toBeUndefined()
    state().redo()
    expect(state().objectsByPageId[pageId]).toHaveLength(1)
    state().redo()
    expect(state().pages).toHaveLength(4)
  })

  it('clears redo history on a new edit and drops stale selection', () => {
    const pageId = state().pages[0].id
    const box = createTextBox(rect)
    state().addObject(pageId, box)
    state().select([box.id])
    state().undo()
    expect(state().selectedObjectIds).toEqual([])
    state().insertBlankPage(0)
    expect(state().future).toEqual([])
  })

  it('does nothing when there is no history', () => {
    state().undo()
    state().redo()
    expect(state().pages).toHaveLength(3)
  })
})

describe('tool, selection, zoom', () => {
  it('switching to a creation tool clears selection', () => {
    const pageId = state().pages[0].id
    const box = createTextBox(rect)
    state().addObject(pageId, box)
    state().select([box.id])
    state().setTool('text')
    expect(state().tool).toBe('text')
    expect(state().selectedObjectIds).toEqual([])
  })

  it('clamps zoom', () => {
    state().setZoom(100)
    expect(state().zoom).toBe(MAX_ZOOM)
    state().setZoom(0)
    expect(state().zoom).toBe(MIN_ZOOM)
  })

  it('tool and zoom changes are not undoable edits', () => {
    state().setTool('field')
    state().setZoom(1.5)
    expect(state().past).toEqual([])
    expect(state().isDirty).toBe(false)
  })
})

describe('toolbar font state', () => {
  it('with nothing selected only sets the style for the next object', () => {
    state().setToolbarStyle({ bold: true, fontSizePt: 14 })
    expect(state().toolbarStyle).toMatchObject({ bold: true, fontSizePt: 14 })
    expect(state().past).toEqual([])
  })

  it('selecting a styled object loads its style into the toolbar', () => {
    const pageId = state().pages[0].id
    const box = createTextBox(rect, { ...DEFAULT_TEXT_STYLE, fontFamily: 'Courier', fontSizePt: 20 })
    state().addObject(pageId, box)
    state().select([box.id])
    expect(state().toolbarStyle.fontFamily).toBe('Courier')
    expect(state().toolbarStyle.fontSizePt).toBe(20)
  })

  it('restyles only the selected object, undoably', () => {
    const pageId = state().pages[0].id
    const a = createTextBox(rect)
    const b = createTextBox(rect)
    state().addObject(pageId, a)
    state().addObject(pageId, b)
    state().select([a.id])
    state().setToolbarStyle({ italic: true })
    const [first, second] = state().objectsByPageId[pageId]
    expect(first.kind === 'text' && first.style.italic).toBe(true)
    expect(second.kind === 'text' && second.style.italic).toBe(false)
    expect(state().toolbarStyle.italic).toBe(true)
    state().undo()
    const [undone] = state().objectsByPageId[pageId]
    expect(undone.kind === 'text' && undone.style.italic).toBe(false)
  })
})

describe('batch updates and snap rects', () => {
  it('updateObjects is a single undo step', () => {
    const pageId = state().pages[0].id
    const a = createTextBox(rect)
    const b = createTextBox(rect)
    state().addObject(pageId, a)
    state().addObject(pageId, b)
    const depth = state().past.length
    state().updateObjects([
      { id: a.id, patch: { rectPt: { ...rect, xPt: 50 } } },
      { id: b.id, patch: { rectPt: { ...rect, xPt: 60 } } }
    ])
    expect(state().past).toHaveLength(depth + 1)
    expect(state().objectsByPageId[pageId].map((o) => o.rectPt.xPt)).toEqual([50, 60])
    state().undo()
    expect(state().objectsByPageId[pageId].map((o) => o.rectPt.xPt)).toEqual([10, 10])
  })

  it('setSnapRects stores rects per page without touching history', () => {
    const pageId = state().pages[0].id
    state().setSnapRects(pageId, [rect])
    expect(state().snapRectsByPageId[pageId]).toEqual([rect])
    expect(state().past).toHaveLength(0)
  })
})

describe('edit sessions', () => {
  it('records one undo step for create, edit and move', () => {
    const pageId = state().pages[0].id
    const box = createTextBox(rect)
    state().beginEdit()
    state().addObject(pageId, box)
    state().updateObject(box.id, { text: 'a' })
    state().updateObject(box.id, { rectPt: { ...rect, xPt: 50 } })
    state().endEdit()
    expect(state().past).toHaveLength(1)
    state().undo()
    expect(state().objectsByPageId[pageId] ?? []).toHaveLength(0)
  })

  it('leaves no history and keeps the dirty flag when the session ends unchanged', () => {
    const pageId = state().pages[0].id
    state().beginEdit()
    const box = createTextBox(rect)
    state().addObject(pageId, box)
    state().removeObjects([box.id])
    state().endEdit()
    expect(state().past).toHaveLength(0)
    expect(state().isDirty).toBe(false)
  })
})
