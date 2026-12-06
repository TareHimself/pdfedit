import { describe, expect, it } from 'vitest'
import type { DraftRecord } from '@shared/drafts'
import { createEditorStore } from '@/store/editorStore'
import { createImageObject, createTextBox } from '@/store/factories'
import { buildDraftWrite, persistedKeysOf, restoreInputFromDraft } from './draftSnapshot'

function editedStore() {
  const store = createEditorStore()
  store.getState().loadDocument({
    file: { name: 'a.pdf', handle: '/dir/a.pdf', fingerprint: { size: 3, mtimeMs: 7 } },
    bytes: new Uint8Array([1, 2, 3]),
    pageSizesPt: [{ widthPt: 100, heightPt: 200 }]
  })
  const pageId = store.getState().pages[0]!.id
  const assetId = store.getState().addAsset({ bytes: new Uint8Array([5, 6]), mime: 'image/png' })
  store.getState().addObject(pageId, createTextBox({ xPt: 1, yPt: 2, widthPt: 30, heightPt: 10 }, undefined, 'hello'))
  store.getState().addObject(pageId, createImageObject({ xPt: 5, yPt: 5, widthPt: 20, heightPt: 20 }, assetId))
  store.getState().setFormValue('Name', 'Ada')
  return { store, assetId }
}

describe('draft snapshot', () => {
  it('round-trips the editing session', () => {
    const { store, assetId } = editedStore()
    const state = store.getState()
    const write = buildDraftWrite(state, new Set(), 99)
    const record: DraftRecord = {
      id: write.id,
      name: write.name,
      updatedAt: write.updatedAt,
      handle: write.handle,
      fingerprint: write.fingerprint,
      creation: write.creation,
      originalChanged: false,
      edit: JSON.parse(JSON.stringify(write.edit)),
      originalBytes: write.newBlobs.original ?? null,
      assets: { [assetId]: { mime: write.assetMimes[assetId]!, bytes: write.newBlobs.assets[assetId]! } }
    }

    const restored = createEditorStore()
    restored.getState().restoreDraft(restoreInputFromDraft(record))
    const after = restored.getState()

    expect(after.pages).toEqual(state.pages)
    expect(after.objectsByPageId).toEqual(state.objectsByPageId)
    expect(after.formValues).toEqual({ Name: 'Ada' })
    expect(after.assets).toEqual(state.assets)
    expect(after.originalBytes).toEqual(state.originalBytes)
    expect(after.file).toEqual({ name: 'a.pdf', handle: '/dir/a.pdf', fingerprint: { size: 3, mtimeMs: 7 } })
    expect(after.draftId).toBe(state.draftId)
    expect(after.isDirty).toBe(true)
    expect(after.past).toEqual([])
  })

  it('leaves out binaries that are already persisted', () => {
    const { store, assetId } = editedStore()
    const first = buildDraftWrite(store.getState(), new Set(), 1)
    const second = buildDraftWrite(store.getState(), persistedKeysOf(first), 2)
    expect(first.newBlobs.original).toBeDefined()
    expect(second.newBlobs.original).toBeUndefined()
    expect(Object.keys(second.newBlobs.assets)).toEqual([])
    expect(second.assetMimes).toEqual({ [assetId]: 'image/png' })
  })

  it('keeps the file handle when the original changed on disk', () => {
    const { store } = editedStore()
    const write = buildDraftWrite(store.getState(), new Set(), 1)
    const input = restoreInputFromDraft({
      ...write,
      originalChanged: true,
      originalBytes: null,
      assets: {}
    })
    expect(input.file.handle).toBe('/dir/a.pdf')
  })
})
