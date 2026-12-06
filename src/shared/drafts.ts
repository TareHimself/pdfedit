import type { Asset, AssetId, EditSnapshot } from './types'

export interface FileFingerprint {
  size: number
  mtimeMs: number
}

export type AssetMime = Asset['mime']

export interface DraftCreation {
  kind: 'images' | 'files'
  count: number
}

export type DraftSource =
  | { kind: 'file'; folder: string }
  | { kind: 'created'; creation: DraftCreation }
  | { kind: 'blank' }

export interface DraftSummary<H = unknown> {
  id: string
  name: string
  updatedAt: number
  handle: H | null
  source: DraftSource
  thumbnail: Uint8Array | null
  originalChanged: boolean
}

export interface DraftWrite<H = unknown> {
  id: string
  name: string
  updatedAt: number
  handle: H | null
  fingerprint: FileFingerprint | null
  edit: EditSnapshot
  creation: DraftCreation | null
  thumbnail?: Uint8Array
  hasOriginal: boolean
  assetMimes: Record<AssetId, AssetMime>
  newBlobs: { original?: Uint8Array; assets: Record<AssetId, Uint8Array> }
}

export interface DraftRecord<H = unknown> {
  id: string
  name: string
  updatedAt: number
  handle: H | null
  fingerprint: FileFingerprint | null
  originalChanged: boolean
  creation: DraftCreation | null
  edit: EditSnapshot
  originalBytes: Uint8Array | null
  assets: Record<AssetId, Asset>
}

export interface DraftsApi<H = unknown> {
  list(): Promise<DraftSummary<H>[]>
  write(draft: DraftWrite<H>): Promise<void>
  read(id: string): Promise<DraftRecord<H> | null>
  delete(id: string): Promise<void>
  onFlushRequest(handler: () => Promise<void>): void
}
