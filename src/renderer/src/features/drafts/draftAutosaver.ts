import type { StoreApi } from 'zustand/vanilla'
import type { DraftsApi } from '@shared/drafts'
import type { EditorState, EditorStore } from '@/store/editorStore'
import { createDebouncedTask } from './debouncedTask'
import { buildDraftWrite, firstPageKey, hasDraftableChanges, persistedKeysOf, sameKey } from './draftSnapshot'

export const AUTOSAVE_DELAY_MS = 2000

export interface DraftAutosaver {
  flush(): Promise<void>
  dispose(): void
}

function contentChanged(state: EditorState, previous: EditorState): boolean {
  return (
    state.pages !== previous.pages ||
    state.objectsByPageId !== previous.objectsByPageId ||
    state.formValues !== previous.formValues ||
    state.assets !== previous.assets ||
    state.file !== previous.file
  )
}

export function startDraftAutosave(
  store: StoreApi<EditorStore>,
  drafts: DraftsApi,
  options: { delayMs?: number; now?: () => number; captureThumbnail?: (state: EditorState) => Promise<Uint8Array | null> } = {}
): DraftAutosaver {
  const { delayMs = AUTOSAVE_DELAY_MS, now = Date.now, captureThumbnail } = options
  const thumbnailKeys = new Map<string, readonly unknown[]>()
  const persistedByDraft = new Map<string, Set<string>>()
  let queue: Promise<void> = Promise.resolve()

  const enqueue = (job: () => Promise<void>): Promise<void> => {
    queue = queue.then(job).catch((error: unknown) => console.warn('Draft autosave failed', error))
    return queue
  }

  const persist = (state: EditorState): Promise<void> =>
    enqueue(async () => {
      if (!hasDraftableChanges(state)) return
      const write = buildDraftWrite(state, persistedByDraft.get(state.draftId) ?? new Set(), now())
      const key = firstPageKey(state)
      let capturedKey: readonly unknown[] | null = null
      if (captureThumbnail && !sameKey(thumbnailKeys.get(state.draftId), key)) {
        const thumbnail = await captureThumbnail(state).catch(() => null)
        if (thumbnail) {
          write.thumbnail = thumbnail
          capturedKey = key
        }
      }
      try {
        await drafts.write(write)
        persistedByDraft.set(state.draftId, persistedKeysOf(write))
        if (capturedKey) thumbnailKeys.set(state.draftId, capturedKey)
      } catch (error) {
        persistedByDraft.delete(state.draftId)
        thumbnailKeys.delete(state.draftId)
        throw error
      }
    })

  const task = createDebouncedTask(() => persist(store.getState()), delayMs)

  const unsubscribe = store.subscribe((state, previous) => {
    const switchedDocument = state.draftId !== previous.draftId
    if (switchedDocument && task.isPending()) {
      task.cancel()
      void persist(previous)
    }
    if (!switchedDocument && previous.isDirty && !state.isDirty) {
      task.cancel()
      persistedByDraft.delete(state.draftId)
      thumbnailKeys.delete(state.draftId)
      void enqueue(() => drafts.delete(state.draftId))
      return
    }
    if (state.isDirty && (switchedDocument || contentChanged(state, previous))) task.schedule()
  })

  return {
    async flush() {
      await task.flush()
      await queue
    },
    dispose() {
      unsubscribe()
      task.cancel()
    }
  }
}
