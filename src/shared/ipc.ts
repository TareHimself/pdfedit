import type { DraftsApi, FileFingerprint } from './drafts'
import type { FontInfo } from './platform'

export const IpcChannel = {
  openFiles: 'file:open',
  saveFile: 'file:save',
  listFonts: 'fonts:list',
  loadFont: 'fonts:load',
  printPdf: 'print:pdf',
  openRequest: 'file:open-request',
  openRequestReady: 'file:open-request-ready',
  draftsList: 'drafts:list',
  draftsWrite: 'drafts:write',
  draftsRead: 'drafts:read',
  draftsDelete: 'drafts:delete',
  draftsFlushRequest: 'drafts:flush-request',
  draftsFlushed: 'drafts:flushed'
} as const

export interface BridgeFile {
  name: string
  bytes: Uint8Array
  path: string
  fingerprint: FileFingerprint
}

export interface PdfEditBridge {
  openFiles(): Promise<BridgeFile[]>
  saveFile(bytes: Uint8Array, suggestedName: string, startPath: string | null): Promise<BridgeFile | null>
  listFonts(): Promise<FontInfo[]>
  loadFont(fontId: string): Promise<Uint8Array>
  printPdf(bytes: Uint8Array): Promise<void>
  onOpenRequest(handler: (file: BridgeFile) => void): void
  drafts: DraftsApi<string>
}

export const BRIDGE_KEY = 'pdfedit'
