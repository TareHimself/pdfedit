import { useEffect } from 'react'
import { editorStore } from '@/store/editorStore'
import type { FileActions } from './useFileActions'

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

export function useShortcuts({ openFile, save, print }: Pick<FileActions, 'openFile' | 'save' | 'print'>): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && editorStore.getState().isPreview) {
        editorStore.getState().setPreview(false)
        return
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const key = event.key.toLowerCase()
      const { file, undo, redo } = editorStore.getState()

      if (key === 'p' && event.shiftKey) {
        event.preventDefault()
        if (file) editorStore.getState().setPreview(!editorStore.getState().isPreview)
      } else if (key === 'p') {
        event.preventDefault()
        if (file) void print()
      } else if (key === 'o') {
        event.preventDefault()
        void openFile()
      } else if (key === 's') {
        event.preventDefault()
        if (file) void save()
      } else if ((key === 'z' || key === 'y') && !isTypingTarget(event.target)) {
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [openFile, save, print])
}
