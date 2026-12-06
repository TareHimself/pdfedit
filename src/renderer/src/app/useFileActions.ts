import { useCallback, useRef, useState } from 'react'
import type { DraftSummary } from '@shared/drafts'
import type { OpenedFile } from '@shared/platform'
import { flushActiveDrafts } from '@/features/drafts/draftFlush'
import { restoreInputFromDraft } from '@/features/drafts/draftSnapshot'
import { buildIncomingPages, detectKind, readIncomingFiles } from '@/features/insert/incoming'
import { useImportReview, type ImportReviewRequest } from '@/features/importScans/useImportReview'
import { goToPage, setCurrentPage } from '@/features/viewer/viewerStore'
import { releasePdfDocument, readPageSizesPt } from '@/features/viewer/pdfSession'
import { fontRegistry } from '@/features/fonts'
import { savePdfInWorker } from '@/features/save/savePdfInWorker'
import { usePlatform } from '@/platform/PlatformContext'
import { editorStore, selectRevision, selectSaveInput } from '@/store/editorStore'

export type DraftPrompt =
  | { kind: 'open-or-resume'; file: OpenedFile; draft: DraftSummary }
  | { kind: 'resume-changed'; draft: DraftSummary }

export interface PrintState {
  pageCount: number
  donePages: number
}

export interface FileActions {
  error: string | null
  importReview: ImportReviewRequest | null
  printing: PrintState | null
  saving: boolean
  leavePrompt: boolean
  goBack(): Promise<void>
  dismissLeavePrompt(): void
  leaveWithoutSaving(): void
  saveThenLeave(): Promise<void>
  prompt: DraftPrompt | null
  dismissPrompt(): void
  resumeDraft(draft: DraftSummary, confirmed?: boolean): Promise<void>
  openSavedInstead(): Promise<void>
  dismissError(): void
  openFile(): Promise<void>
  openOpenedFile(file: OpenedFile): Promise<void>
  openDroppedFiles(files: File[]): Promise<void>
  insertFiles(files: File[], afterIndex: number): Promise<void>
  newBlankDocument(): void
  save(): Promise<void>
  print(): Promise<void>
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useFileActions(): FileActions {
  const platform = usePlatform()
  const [error, setError] = useState<string | null>(null)
  const [prompt, setPrompt] = useState<DraftPrompt | null>(null)
  const [leavePrompt, setLeavePrompt] = useState(false)
  const [printing, setPrinting] = useState<PrintState | null>(null)
  const printingRef = useRef(false)
  const [saving, setSaving] = useState(false)
  const pendingSave = useRef<Promise<void> | null>(null)
  const { request: importReview, review: reviewPages } = useImportReview()

  const attempt = useCallback(async (work: () => Promise<void>) => {
    try {
      await work()
      setError(null)
    } catch (caught) {
      setError(describe(caught))
    }
  }, [])

  const loadOpenedFile = useCallback(
    (file: OpenedFile) =>
      attempt(async () => {
        const previousBytes = editorStore.getState().originalBytes
        const pageSizesPt = await readPageSizesPt(file.bytes)
        editorStore.getState().loadDocument({
          file: { name: file.name, handle: file.handle, fingerprint: file.fingerprint ?? null },
          bytes: file.bytes,
          pageSizesPt
        })
        if (previousBytes) void releasePdfDocument(previousBytes)
      }),
    [attempt]
  )

  const openOpenedFile = useCallback(
    (file: OpenedFile) =>
      attempt(async () => {
        if (platform.capabilities.drafts && file.handle !== null) {
          const currentDraftId = editorStore.getState().draftId
          const existing = (await platform.drafts.list()).find(
            (draft) => draft.handle === file.handle && draft.id !== currentDraftId
          )
          if (existing) {
            setPrompt({ kind: 'open-or-resume', file, draft: existing })
            return
          }
        }
        await loadOpenedFile(file)
      }),
    [attempt, loadOpenedFile, platform]
  )

  const loadDraft = useCallback(
    (draft: DraftSummary) =>
      attempt(async () => {
        const record = await platform.drafts.read(draft.id)
        if (!record) throw new Error('This draft could not be read.')
        const previousBytes = editorStore.getState().originalBytes
        editorStore.getState().restoreDraft(restoreInputFromDraft(record))
        if (previousBytes) void releasePdfDocument(previousBytes)
      }),
    [attempt, platform]
  )

  const resumeDraft = useCallback(
    async (draft: DraftSummary, confirmed = false) => {
      if (draft.originalChanged && !confirmed) {
        setPrompt({ kind: 'resume-changed', draft })
        return
      }
      setPrompt(null)
      await loadDraft(draft)
    },
    [loadDraft]
  )

  const openSavedInstead = useCallback(async () => {
    if (prompt?.kind !== 'open-or-resume') return
    const { file, draft } = prompt
    setPrompt(null)
    await attempt(() => platform.drafts.delete(draft.id))
    await loadOpenedFile(file)
  }, [attempt, loadOpenedFile, platform, prompt])

  const openMany = useCallback(
    (files: OpenedFile[]) =>
      attempt(async () => {
        const [only] = files
        if (files.length === 1 && only && detectKind(only.bytes) === 'pdf') {
          await openOpenedFile(only)
          return
        }
        if (files.length === 0) return
        const incoming = await buildIncomingPages(files)
        const previousBytes = editorStore.getState().originalBytes
        editorStore.getState().createDocumentFromPages('Untitled.pdf', incoming, {
          kind: files.every((file) => detectKind(file.bytes) !== 'pdf') ? 'images' : 'files',
          count: files.length
        })
        if (previousBytes) void releasePdfDocument(previousBytes)
      }),
    [attempt, openOpenedFile]
  )

  const openFile = useCallback(async () => {
    let opened: OpenedFile[] = []
    await attempt(async () => {
      opened = await platform.openFiles()
    })
    await openMany(opened)
  }, [attempt, openMany, platform])

  const openDroppedFiles = useCallback(
    async (files: File[]) =>
      openMany(
        (await readIncomingFiles(files)).map((file) => ({ name: file.name, bytes: file.bytes, handle: null }))
      ),
    [openMany]
  )

  const insertFiles = useCallback(
    (files: File[], afterIndex: number) =>
      attempt(async () => {
        const reviewed = await reviewPages(await readIncomingFiles(files))
        if (!reviewed) return
        const incoming = await buildIncomingPages(reviewed)
        const [firstId] = editorStore.getState().insertIncomingPages(afterIndex, incoming)
        if (firstId) goToPage(firstId)
      }),
    [attempt, reviewPages]
  )

  const newBlankDocument = useCallback(() => editorStore.getState().newBlankDocument(), [])

  const runSave = useCallback(async () => {
    const state = editorStore.getState()
    const { file } = state
    if (!file) return
    setSaving(true)
    await attempt(async () => {
      const buildPdf = () => savePdfInWorker(selectSaveInput(state), fontRegistry.getBytes)
      const saved = await platform.save(buildPdf, file.name, file.handle)
      if (!saved) return
      state.markSaved(
        { name: saved.name, handle: saved.handle, fingerprint: saved.fingerprint ?? null },
        selectRevision(state)
      )
    })
    setSaving(false)
  }, [attempt, platform])

  const save = useCallback(() => {
    pendingSave.current ??= runSave().finally(() => {
      pendingSave.current = null
    })
    return pendingSave.current
  }, [runSave])

  const print = useCallback(async () => {
    const state = editorStore.getState()
    if (!state.file || printingRef.current) return
    printingRef.current = true
    setPrinting({ pageCount: state.pages.length, donePages: 0 })
    await attempt(async () => {
      const bytes = await savePdfInWorker(selectSaveInput(state), fontRegistry.getBytes)
      await platform.print(bytes, {
        onPage: (donePages, pageCount) => setPrinting({ pageCount, donePages }),
        onDialogOpen: () => setPrinting(null)
      })
    })
    printingRef.current = false
    setPrinting(null)
  }, [attempt, platform])

  const closeDocument = useCallback(() => {
    const previousBytes = editorStore.getState().originalBytes
    editorStore.getState().closeDocument()
    setCurrentPage(null)
    if (previousBytes) void releasePdfDocument(previousBytes)
  }, [])

  const goBack = useCallback(async () => {
    if (platform.capabilities.drafts) {
      await flushActiveDrafts()
      closeDocument()
      return
    }
    if (editorStore.getState().isDirty) setLeavePrompt(true)
    else closeDocument()
  }, [closeDocument, platform])

  const saveThenLeave = useCallback(async () => {
    setLeavePrompt(false)
    await save()
    if (!editorStore.getState().isDirty) closeDocument()
  }, [closeDocument, save])

  return {
    error,
    importReview,
    printing,
    saving,
    leavePrompt,
    goBack,
    dismissLeavePrompt: () => setLeavePrompt(false),
    leaveWithoutSaving: () => {
      setLeavePrompt(false)
      closeDocument()
    },
    saveThenLeave,
    prompt,
    dismissPrompt: () => setPrompt(null),
    resumeDraft,
    openSavedInstead,
    dismissError: () => setError(null),
    openFile,
    openOpenedFile,
    openDroppedFiles,
    insertFiles,
    newBlankDocument,
    save,
    print
  }
}
