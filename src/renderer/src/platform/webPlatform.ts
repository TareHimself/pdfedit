import type { DraftsApi } from '@shared/drafts'
import { printRaster } from '@/features/print/printRaster'
import { printViewer } from '@/features/print/printViewer'
import { printWithFallback } from '@/features/print/printWithFallback'
import type { FontInfo, OpenedFile, Platform } from '@shared/platform'

const OPEN_PICKER_TYPES = [
  {
    description: 'PDF and images',
    accept: { 'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'] }
  }
]
const SAVE_PICKER_TYPES = [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }]

interface FileSystemPickerWindow {
  showOpenFilePicker?: (options: unknown) => Promise<FileSystemFileHandle[]>
  showSaveFilePicker?: (options: unknown) => Promise<FileSystemFileHandle>
  queryLocalFonts?: () => Promise<LocalFontData[]>
}

interface LocalFontData {
  family: string
  style: string
  postscriptName: string
  blob(): Promise<Blob>
}

const pickerWindow = (): FileSystemPickerWindow => window as unknown as FileSystemPickerWindow

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

async function fileToOpenedFile(file: File, handle: unknown): Promise<OpenedFile> {
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), handle }
}

function pickWithInput(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = 'application/pdf,.pdf,image/png,image/jpeg'
    input.addEventListener('change', () => resolve([...(input.files ?? [])]))
    input.addEventListener('cancel', () => resolve([]))
    input.click()
  })
}

function download(bytes: Uint8Array, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

async function pickSaveTarget(
  showSaveFilePicker: NonNullable<FileSystemPickerWindow['showSaveFilePicker']>,
  suggestedName: string,
  startHandle: unknown
): Promise<FileSystemFileHandle | null> {
  try {
    return await showSaveFilePicker({
      suggestedName,
      types: SAVE_PICKER_TYPES,
      ...(isFileHandle(startHandle) ? { startIn: startHandle } : {})
    })
  } catch (error) {
    if (isAbort(error)) return null
    throw error
  }
}

async function writeToHandle(handle: FileSystemFileHandle, bytes: Uint8Array): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(bytes as BufferSource)
  await writable.close()
}

function isFileHandle(handle: unknown): handle is FileSystemFileHandle {
  return typeof FileSystemFileHandle !== 'undefined' && handle instanceof FileSystemFileHandle
}

const unsupportedDrafts: DraftsApi = {
  list: async () => [],
  write: async () => undefined,
  read: async () => null,
  delete: async () => undefined,
  onFlushRequest: () => undefined
}

export function createWebPlatform(): Platform {
  const localFonts = new Map<string, LocalFontData>()
  const hasFontAccess = typeof pickerWindow().queryLocalFonts === 'function'

  return {
    capabilities: {
      systemFonts: hasFontAccess,
      recentFiles: false,
      nativeMenus: false,
      drafts: false
    },
    drafts: unsupportedDrafts,

    async openFiles() {
      const { showOpenFilePicker } = pickerWindow()
      if (showOpenFilePicker) {
        try {
          const handles = await showOpenFilePicker({ types: OPEN_PICKER_TYPES, multiple: true })
          return await Promise.all(handles.map(async (handle) => fileToOpenedFile(await handle.getFile(), handle)))
        } catch (error) {
          if (isAbort(error)) return []
          throw error
        }
      }
      return Promise.all((await pickWithInput()).map((file) => fileToOpenedFile(file, null)))
    },

    async save(buildPdf, suggestedName, startHandle) {
      const { showSaveFilePicker } = pickerWindow()
      if (!showSaveFilePicker) {
        const bytes = await buildPdf()
        download(bytes, suggestedName)
        return { name: suggestedName, bytes, handle: null }
      }
      const handle = await pickSaveTarget(showSaveFilePicker, suggestedName, startHandle)
      if (!handle) return null
      const bytes = await buildPdf()
      await writeToHandle(handle, bytes)
      return { name: handle.name, bytes, handle }
    },

    print: (pdf, progress) => printWithFallback({ vector: printViewer, raster: printRaster }, pdf, progress),

    async listFonts() {
      const { queryLocalFonts } = pickerWindow()
      if (!queryLocalFonts) return []
      try {
        const fonts = await queryLocalFonts()
        return fonts.map((font): FontInfo => {
          localFonts.set(font.postscriptName, font)
          return { id: font.postscriptName, family: font.family, style: font.style }
        })
      } catch {
        return []
      }
    },

    async loadFont(font) {
      const data = localFonts.get(font.id)
      if (!data) throw new Error('Unknown font')
      return new Uint8Array(await (await data.blob()).arrayBuffer())
    },

    onOpenRequest() {}
  }
}
