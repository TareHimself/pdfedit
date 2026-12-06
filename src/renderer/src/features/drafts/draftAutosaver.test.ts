import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DraftsApi, DraftWrite } from '@shared/drafts'
import { createEditorStore, selectRevision } from '@/store/editorStore'
import { createTextBox } from '@/store/factories'
import { startDraftAutosave } from './draftAutosaver'

function setup(captureThumbnail?: () => Promise<Uint8Array | null>) {
  const store = createEditorStore()
  const writes: DraftWrite[] = []
  const deleted: string[] = []
  const drafts: DraftsApi = {
    list: async () => [],
    read: async () => null,
    write: async (draft) => void writes.push(draft),
    delete: async (id) => void deleted.push(id),
    onFlushRequest: () => undefined
  }
  const autosaver = startDraftAutosave(store, drafts, { delayMs: 2000, now: () => 42, captureThumbnail })
  store.getState().loadDocument({
    file: { name: 'a.pdf', handle: '/a.pdf', fingerprint: { size: 3, mtimeMs: 7 } },
    bytes: new Uint8Array([1, 2, 3]),
    pageSizesPt: [{ widthPt: 100, heightPt: 100 }]
  })
  const addText = () => {
    const pageId = store.getState().pages[0]!.id
    store.getState().addObject(pageId, createTextBox({ xPt: 1, yPt: 1, widthPt: 10, heightPt: 10 }, undefined, 'hi'))
  }
  return { store, writes, deleted, autosaver, addText }
}

describe('draft autosave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('does not write when nothing changed', async () => {
    const { writes } = setup()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(writes).toHaveLength(0)
  })

  it('debounces edits into a single write that carries the original once', async () => {
    const { writes, addText } = setup()
    addText()
    await vi.advanceTimersByTimeAsync(1500)
    addText()
    await vi.advanceTimersByTimeAsync(1500)
    expect(writes).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(600)
    expect(writes).toHaveLength(1)
    expect(writes[0]!.newBlobs.original).toEqual(new Uint8Array([1, 2, 3]))
    expect(writes[0]!.handle).toBe('/a.pdf')
    expect(writes[0]!.updatedAt).toBe(42)

    addText()
    await vi.advanceTimersByTimeAsync(2100)
    expect(writes).toHaveLength(2)
    expect(writes[1]!.hasOriginal).toBe(true)
    expect(writes[1]!.newBlobs.original).toBeUndefined()
  })

  it('captures the thumbnail again only when page one changed', async () => {
    const capture = vi.fn(async () => new Uint8Array([5]))
    const { store, writes, addText } = setup(capture)
    addText()
    await vi.advanceTimersByTimeAsync(2100)
    expect(writes[0]!.thumbnail).toEqual(new Uint8Array([5]))

    store.getState().setFormValue('x', 'y')
    await vi.advanceTimersByTimeAsync(2100)
    expect(writes).toHaveLength(2)
    expect(writes[1]!.thumbnail).toBeUndefined()
    expect(capture).toHaveBeenCalledTimes(1)

    addText()
    await vi.advanceTimersByTimeAsync(2100)
    expect(writes[2]!.thumbnail).toEqual(new Uint8Array([5]))
    expect(capture).toHaveBeenCalledTimes(2)
  })

  it('still writes the draft when the thumbnail cannot be captured', async () => {
    const { writes, addText } = setup(async () => {
      throw new Error('no canvas')
    })
    addText()
    await vi.advanceTimersByTimeAsync(2100)
    expect(writes).toHaveLength(1)
    expect(writes[0]!.thumbnail).toBeUndefined()
  })

  it('flush writes pending changes immediately', async () => {
    const { writes, addText, autosaver } = setup()
    addText()
    await autosaver.flush()
    expect(writes).toHaveLength(1)
  })

  it('deletes the draft when the document is saved and cancels pending writes', async () => {
    const { store, writes, deleted, addText } = setup()
    addText()
    store.getState().markSaved({ name: 'a.pdf', handle: '/a.pdf' }, selectRevision(store.getState()))
    await vi.advanceTimersByTimeAsync(5000)
    expect(writes).toHaveLength(0)
    expect(deleted).toEqual([store.getState().draftId])
  })

  it('keeps the draft, pointing at the saved file, when edits were made during the save', async () => {
    const { store, writes, deleted, addText } = setup()
    const saved = selectRevision(store.getState())
    addText()
    await vi.advanceTimersByTimeAsync(5000)
    const file = { name: 'a.pdf', handle: '/a.pdf', fingerprint: { size: 5, mtimeMs: 6 } }
    store.getState().markSaved(file, saved)
    await vi.advanceTimersByTimeAsync(5000)
    expect(deleted).toEqual([])
    expect(writes.at(-1)!.fingerprint).toEqual(file.fingerprint)
  })

  it('writes the previous document when another one replaces it before the debounce fires', async () => {
    const { store, writes, addText } = setup()
    const firstDraftId = store.getState().draftId
    addText()
    store.getState().loadDocument({
      file: { name: 'b.pdf', handle: '/b.pdf' },
      bytes: new Uint8Array([9]),
      pageSizesPt: [{ widthPt: 10, heightPt: 10 }]
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(writes.map((write) => write.id)).toEqual([firstDraftId])
  })

  it('skips an untouched blank document', async () => {
    const { store, writes } = setup()
    store.getState().newBlankDocument()
    await vi.advanceTimersByTimeAsync(5000)
    expect(writes).toHaveLength(0)
  })
})
