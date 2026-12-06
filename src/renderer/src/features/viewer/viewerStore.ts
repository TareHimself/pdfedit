import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { PageId } from '@shared/types'

interface ViewerState {
  currentPageId: PageId | null
  scrollRequest: { pageId: PageId; nonce: number } | null
}

export const viewerStore = createStore<ViewerState>()(() => ({
  currentPageId: null,
  scrollRequest: null
}))

export function useViewerStore<T>(selector: (state: ViewerState) => T): T {
  return useStore(viewerStore, selector)
}

export function goToPage(pageId: PageId): void {
  const nonce = (viewerStore.getState().scrollRequest?.nonce ?? 0) + 1
  viewerStore.setState({ currentPageId: pageId, scrollRequest: { pageId, nonce } })
}

export function setCurrentPage(pageId: PageId | null): void {
  if (viewerStore.getState().currentPageId !== pageId) viewerStore.setState({ currentPageId: pageId })
}
