import type { DraftRecord, DraftWrite } from '@shared/drafts'
import type { AssetId } from '@shared/types'
import type { EditorState, RestoreDraftInput } from '@/store/editorStore'

const ORIGINAL_KEY = 'original'
const assetKey = (assetId: AssetId): string => `asset:${assetId}`

export function isPristineBlank(state: EditorState): boolean {
  const [only] = state.pages
  return (
    state.pages.length === 1 &&
    only?.source.kind === 'blank' &&
    Object.values(state.objectsByPageId).every((objects) => objects.length === 0) &&
    Object.keys(state.formValues).length === 0
  )
}

export function hasDraftableChanges(state: EditorState): boolean {
  return state.file !== null && state.isDirty && !isPristineBlank(state)
}

export function firstPageKey(state: EditorState): readonly unknown[] {
  const [first] = state.pages
  return [first, first ? state.objectsByPageId[first.id] : undefined, state.originalBytes]
}

export function sameKey(a: readonly unknown[] | undefined, b: readonly unknown[]): boolean {
  return a !== undefined && a.length === b.length && a.every((part, index) => part === b[index])
}

export function buildDraftWrite(state: EditorState, persistedKeys: ReadonlySet<string>, now: number): DraftWrite {
  const assetMimes: DraftWrite['assetMimes'] = {}
  const newAssets: DraftWrite['newBlobs']['assets'] = {}
  for (const [assetId, asset] of Object.entries(state.assets)) {
    assetMimes[assetId] = asset.mime
    if (!persistedKeys.has(assetKey(assetId))) newAssets[assetId] = asset.bytes
  }
  const original =
    state.originalBytes && !persistedKeys.has(ORIGINAL_KEY) ? { original: state.originalBytes } : {}
  return {
    id: state.draftId,
    name: state.file?.name ?? 'Untitled.pdf',
    updatedAt: now,
    handle: state.file?.handle ?? null,
    fingerprint: state.file?.fingerprint ?? null,
    creation: state.creation,
    edit: { pages: state.pages, objectsByPageId: state.objectsByPageId, formValues: state.formValues },
    hasOriginal: state.originalBytes !== null,
    assetMimes,
    newBlobs: { ...original, assets: newAssets }
  }
}

export function persistedKeysOf(write: DraftWrite): Set<string> {
  const keys = new Set(Object.keys(write.assetMimes).map(assetKey))
  if (write.hasOriginal) keys.add(ORIGINAL_KEY)
  return keys
}

export function restoreInputFromDraft(record: DraftRecord): RestoreDraftInput {
  return {
    draftId: record.id,
    file: {
      name: record.name,
      handle: record.handle,
      fingerprint: record.fingerprint
    },
    originalBytes: record.originalBytes,
    assets: record.assets,
    creation: record.creation,
    edit: record.edit
  }
}
