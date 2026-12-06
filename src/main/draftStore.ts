import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Asset, EditSnapshot } from '@shared/types'
import type { AssetMime, DraftCreation, DraftRecord, DraftSource, DraftSummary, DraftWrite, FileFingerprint } from '@shared/drafts'
import { folderLabel } from '@shared/folderLabel'

const MANIFEST = 'manifest.json'
const ORIGINAL_BLOB = 'original.bin'
const THUMBNAIL = 'thumbnail.png'
const SAFE_ID = /^[A-Za-z0-9_-]+$/
const MIMES: readonly AssetMime[] = ['application/pdf', 'image/png', 'image/jpeg']

interface Manifest {
  version: 1
  id: string
  name: string
  updatedAt: number
  origin: { path: string; fingerprint: FileFingerprint | null } | null
  creation?: DraftCreation | null
  originalBlob: string | null
  edit: EditSnapshot
  assets: Record<string, { mime: AssetMime; blob: string }>
}

function assertSafeId(id: string): void {
  if (!SAFE_ID.test(id)) throw new Error('Invalid identifier')
}

function assetBlobName(assetId: string): string {
  assertSafeId(assetId)
  return `asset-${assetId}.bin`
}

export async function writeAtomic(path: string, data: Uint8Array | string): Promise<void> {
  const temp = `${path}.tmp`
  await writeFile(temp, data)
  await rename(temp, path)
}

function isManifest(value: unknown): value is Manifest {
  if (typeof value !== 'object' || value === null) return false
  const manifest = value as Partial<Manifest>
  return (
    manifest.version === 1 &&
    typeof manifest.id === 'string' &&
    SAFE_ID.test(manifest.id) &&
    typeof manifest.name === 'string' &&
    typeof manifest.updatedAt === 'number' &&
    Array.isArray(manifest.edit?.pages) &&
    typeof manifest.edit.objectsByPageId === 'object' &&
    typeof manifest.edit.formValues === 'object' &&
    typeof manifest.assets === 'object' &&
    manifest.assets !== null &&
    Object.values(manifest.assets).every(
      (asset) => MIMES.includes(asset.mime) && typeof asset.blob === 'string' && /^asset-[A-Za-z0-9_-]+\.bin$/.test(asset.blob)
    ) &&
    (manifest.originalBlob === null || manifest.originalBlob === ORIGINAL_BLOB)
  )
}

async function fingerprintOf(path: string): Promise<FileFingerprint | null> {
  try {
    const info = await stat(path)
    return { size: info.size, mtimeMs: info.mtimeMs }
  } catch {
    return null
  }
}

function differs(stored: FileFingerprint | null, current: FileFingerprint | null): boolean {
  if (!stored) return false
  if (!current) return true
  return stored.size !== current.size || Math.round(stored.mtimeMs) !== Math.round(current.mtimeMs)
}

function sourceOf(manifest: Manifest): DraftSource {
  if (manifest.origin) return { kind: 'file', folder: folderLabel(dirname(manifest.origin.path), homedir()) }
  if (manifest.creation) return { kind: 'created', creation: manifest.creation }
  return { kind: 'blank' }
}

async function readThumbnail(dir: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(join(dir, THUMBNAIL)))
  } catch {
    return null
  }
}

export interface DraftStore {
  list(): Promise<DraftSummary<string>[]>
  write(draft: DraftWrite<string>): Promise<void>
  read(id: string): Promise<DraftRecord<string> | null>
  remove(id: string): Promise<void>
  originPath(id: string): Promise<string | null>
}

export function createDraftStore(root: string): DraftStore {
  const folder = (id: string): string => {
    assertSafeId(id)
    return join(root, id)
  }

  async function readManifest(id: string): Promise<Manifest | null> {
    try {
      const parsed: unknown = JSON.parse(await readFile(join(folder(id), MANIFEST), 'utf8'))
      return isManifest(parsed) && parsed.id === id ? parsed : null
    } catch {
      return null
    }
  }

  async function blobsExist(id: string, manifest: Manifest): Promise<boolean> {
    const blobs = [
      ...(manifest.originalBlob ? [manifest.originalBlob] : []),
      ...Object.values(manifest.assets).map((asset) => asset.blob)
    ]
    try {
      await Promise.all(blobs.map((blob) => stat(join(folder(id), blob))))
      return true
    } catch {
      return false
    }
  }

  return {
    async list() {
      let ids: string[]
      try {
        ids = await readdir(root)
      } catch {
        return []
      }
      const summaries = await Promise.all(
        ids.map(async (id): Promise<DraftSummary<string> | null> => {
          if (!SAFE_ID.test(id)) return null
          const manifest = await readManifest(id)
          if (!manifest || !(await blobsExist(id, manifest))) return null
          const path = manifest.origin?.path ?? null
          return {
            id,
            name: manifest.name,
            updatedAt: manifest.updatedAt,
            handle: path,
            source: sourceOf(manifest),
            thumbnail: await readThumbnail(folder(id)),
            originalChanged: path ? differs(manifest.origin!.fingerprint, await fingerprintOf(path)) : false
          }
        })
      )
      return summaries
        .filter((summary): summary is DraftSummary<string> => summary !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt)
    },

    async write(draft) {
      const dir = folder(draft.id)
      await mkdir(dir, { recursive: true })
      const referenced = new Set<string>([MANIFEST, THUMBNAIL])
      if (draft.thumbnail) await writeAtomic(join(dir, THUMBNAIL), draft.thumbnail)
      const assets: Manifest['assets'] = {}
      for (const [assetId, mime] of Object.entries(draft.assetMimes)) {
        const blob = assetBlobName(assetId)
        assets[assetId] = { mime, blob }
        referenced.add(blob)
        const bytes = draft.newBlobs.assets[assetId]
        if (bytes) await writeAtomic(join(dir, blob), bytes)
        else await stat(join(dir, blob))
      }
      if (draft.hasOriginal) {
        referenced.add(ORIGINAL_BLOB)
        if (draft.newBlobs.original) await writeAtomic(join(dir, ORIGINAL_BLOB), draft.newBlobs.original)
        else await stat(join(dir, ORIGINAL_BLOB))
      }
      const manifest: Manifest = {
        version: 1,
        id: draft.id,
        name: draft.name,
        updatedAt: draft.updatedAt,
        origin: draft.handle ? { path: draft.handle, fingerprint: draft.fingerprint } : null,
        creation: draft.creation,
        originalBlob: draft.hasOriginal ? ORIGINAL_BLOB : null,
        edit: draft.edit,
        assets
      }
      await writeAtomic(join(dir, MANIFEST), JSON.stringify(manifest))
      for (const entry of await readdir(dir)) {
        if (!referenced.has(entry)) await rm(join(dir, entry), { force: true })
      }
    },

    async read(id) {
      const manifest = await readManifest(id)
      if (!manifest) return null
      try {
        const dir = folder(id)
        const originalBytes = manifest.originalBlob
          ? new Uint8Array(await readFile(join(dir, manifest.originalBlob)))
          : null
        const assets: Record<string, Asset> = {}
        for (const [assetId, { mime, blob }] of Object.entries(manifest.assets)) {
          assets[assetId] = { mime, bytes: new Uint8Array(await readFile(join(dir, blob))) }
        }
        const path = manifest.origin?.path ?? null
        return {
          id,
          name: manifest.name,
          updatedAt: manifest.updatedAt,
          handle: path,
          fingerprint: manifest.origin?.fingerprint ?? null,
          originalChanged: path ? differs(manifest.origin!.fingerprint, await fingerprintOf(path)) : false,
          creation: manifest.creation ?? null,
          edit: manifest.edit,
          originalBytes,
          assets
        }
      } catch {
        return null
      }
    },

    async remove(id) {
      await rm(folder(id), { recursive: true, force: true })
    },

    async originPath(id) {
      return (await readManifest(id))?.origin?.path ?? null
    }
  }
}
