import { Alert } from '@mantine/core'
import { useEffect } from 'react'
import { startDraftAutosave } from '@/features/drafts/draftAutosaver'
import { setActiveAutosaver } from '@/features/drafts/draftFlush'
import { captureThumbnail } from '@/features/drafts/pageThumbnail'
import { useFontLoading } from '@/features/fonts'
import { usePlatform } from '@/platform/PlatformContext'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { ImportReviewDialog } from '@/features/importScans/ImportReviewDialog'
import { DraftDialogs } from './DraftDialogs'
import { PrintNotice } from './PrintNotice'
import { LeaveDialog } from './LeaveDialog'
import { EditorShell } from './EditorShell'
import { StartScreen } from './StartScreen'
import { useFileActions } from './useFileActions'
import { useShortcuts } from './useShortcuts'

export function App() {
  const platform = usePlatform()
  const actions = useFileActions()
  useFontLoading()
  useShortcuts(actions)
  const hasDocument = useEditorStore((state) => state.file !== null)
  const { openOpenedFile } = actions

  useEffect(() => {
    platform.onOpenRequest((file) => void openOpenedFile(file))
  }, [platform, openOpenedFile])

  useEffect(() => {
    if (!platform.capabilities.drafts) return
    const autosaver = startDraftAutosave(editorStore, platform.drafts, { captureThumbnail })
    setActiveAutosaver(autosaver)
    platform.drafts.onFlushRequest(() => autosaver.flush())
    return () => {
      setActiveAutosaver(null)
      autosaver.dispose()
    }
  }, [platform])

  const hasUnsavedChanges = useEditorStore((state) => state.isDirty)
  const warnBeforeUnload = !platform.capabilities.drafts && hasUnsavedChanges
  useEffect(() => {
    if (!warnBeforeUnload) return
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [warnBeforeUnload])

  return (
    <>
      <DraftDialogs actions={actions} />
      <LeaveDialog actions={actions} />
      <ImportReviewDialog request={actions.importReview} />
      {actions.printing && <PrintNotice printing={actions.printing} />}
      {actions.error && (
        <Alert
          color="red"
          withCloseButton
          onClose={actions.dismissError}
          style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 1000 }}
        >
          {actions.error}
        </Alert>
      )}
      {hasDocument ? <EditorShell actions={actions} /> : <StartScreen actions={actions} />}
    </>
  )
}
