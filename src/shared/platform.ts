import type { DraftsApi, FileFingerprint } from './drafts'

export interface PlatformCapabilities {
  systemFonts: boolean
  recentFiles: boolean
  nativeMenus: boolean
  drafts: boolean
}

export interface OpenedFile {
  name: string
  bytes: Uint8Array
  handle: unknown
  fingerprint?: FileFingerprint | null
}

export interface FontInfo {
  id: string
  family: string
  style: string
}

export interface PrintProgress {
  onPage(done: number, total: number): void
  onDialogOpen(): void
}

export type PdfBuilder = () => Promise<Uint8Array>

export interface Platform {
  capabilities: PlatformCapabilities
  drafts: DraftsApi
  openFiles(): Promise<OpenedFile[]>
  save(buildPdf: PdfBuilder, suggestedName: string, startHandle: unknown): Promise<OpenedFile | null>
  print(pdf: Uint8Array, progress: PrintProgress): Promise<void>
  listFonts(): Promise<FontInfo[]>
  loadFont(font: FontInfo): Promise<Uint8Array>
  onOpenRequest(handler: (file: OpenedFile) => void): void
}
