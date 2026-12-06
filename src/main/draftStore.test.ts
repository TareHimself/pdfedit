import { mkdtemp, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DraftWrite } from '@shared/drafts'
import { createDraftStore } from './draftStore'

let root: string
let source: string

beforeEach(async () => {
  const base = await mkdtemp(join(tmpdir(), 'pdfedit-drafts-'))
  root = join(base, 'drafts')
  source = join(base, 'source.pdf')
  await writeFile(source, 'pdf')
})

afterEach(() => rm(join(root, '..'), { recursive: true, force: true }))

async function draft(overrides: Partial<DraftWrite<string>> = {}): Promise<DraftWrite<string>> {
  const info = await stat(source)
  return {
    id: 'draft-1',
    name: 'source.pdf',
    updatedAt: 1000,
    handle: source,
    fingerprint: { size: info.size, mtimeMs: info.mtimeMs },
    edit: { pages: [], objectsByPageId: {}, formValues: { a: true } },
    creation: null,
    hasOriginal: true,
    assetMimes: { img1: 'image/png' },
    newBlobs: { original: new Uint8Array([1, 2, 3]), assets: { img1: new Uint8Array([9, 9]) } },
    ...overrides
  }
}

describe('draft store', () => {
  it('round-trips a draft including binaries', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    const record = await store.read('draft-1')
    expect(record?.originalBytes).toEqual(new Uint8Array([1, 2, 3]))
    expect(record?.assets['img1']).toEqual({ mime: 'image/png', bytes: new Uint8Array([9, 9]) })
    expect(record?.edit.formValues).toEqual({ a: true })
    expect(record?.handle).toBe(source)
    expect(record?.originalChanged).toBe(false)
    const [summary] = await store.list()
    expect(summary).toMatchObject({ id: 'draft-1', name: 'source.pdf', updatedAt: 1000, originalChanged: false })
  })

  it('keeps existing binaries when later writes omit them, and leaves no temp files', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    await store.write(await draft({ updatedAt: 2000, newBlobs: { assets: {} } }))
    const record = await store.read('draft-1')
    expect(record?.originalBytes).toEqual(new Uint8Array([1, 2, 3]))
    expect(record?.updatedAt).toBe(2000)
    expect((await readdir(join(root, 'draft-1'))).sort()).toEqual(['asset-img1.bin', 'manifest.json', 'original.bin'])
  })

  it('removes binaries that are no longer referenced', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    await store.write(await draft({ assetMimes: {}, newBlobs: { assets: {} } }))
    expect(await readdir(join(root, 'draft-1'))).not.toContain('asset-img1.bin')
  })

  it('reports a changed original', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    await utimes(source, new Date(2001, 0, 1), new Date(2001, 0, 1))
    expect((await store.list())[0]?.originalChanged).toBe(true)
    expect((await store.read('draft-1'))?.originalChanged).toBe(true)
  })

  it('skips corrupt drafts and keeps the rest', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    await store.write(await draft({ id: 'draft-2' }))
    await writeFile(join(root, 'draft-2', 'manifest.json'), '{ not json')
    await store.write(await draft({ id: 'draft-3' }))
    await rm(join(root, 'draft-3', 'original.bin'))
    expect((await store.list()).map((summary) => summary.id)).toEqual(['draft-1'])
    expect(await store.read('draft-2')).toBeNull()
    expect(await store.read('draft-3')).toBeNull()
  })

  it('lists drafts newest first', async () => {
    const store = createDraftStore(root)
    await store.write(await draft({ id: 'old', updatedAt: 10 }))
    await store.write(await draft({ id: 'new', updatedAt: 30 }))
    await store.write(await draft({ id: 'mid', updatedAt: 20 }))
    expect((await store.list()).map((summary) => summary.id)).toEqual(['new', 'mid', 'old'])
  })

  it('describes where a draft came from', async () => {
    const store = createDraftStore(root)
    await store.write(await draft({ id: 'a' }))
    await store.write(await draft({ id: 'b', handle: null, fingerprint: null, creation: { kind: 'images', count: 4 } }))
    await store.write(await draft({ id: 'c', handle: null, fingerprint: null }))
    const sources = Object.fromEntries((await store.list()).map((summary) => [summary.id, summary.source]))
    expect(sources['a']).toMatchObject({ kind: 'file' })
    expect(JSON.stringify(sources['a'])).not.toContain(source)
    expect(sources['b']).toEqual({ kind: 'created', creation: { kind: 'images', count: 4 } })
    expect(sources['c']).toEqual({ kind: 'blank' })
    expect((await store.read('b'))?.creation).toEqual({ kind: 'images', count: 4 })
  })

  it('keeps the thumbnail across writes that omit it and falls back to none when missing', async () => {
    const store = createDraftStore(root)
    await store.write(await draft({ thumbnail: new Uint8Array([7, 7]) }))
    await store.write(await draft({ updatedAt: 2000 }))
    expect((await store.list())[0]?.thumbnail).toEqual(new Uint8Array([7, 7]))
    await store.write(await draft({ id: 'draft-2' }))
    expect((await store.list()).find((summary) => summary.id === 'draft-2')?.thumbnail).toBeNull()
  })

  it('deletes a draft and rejects unsafe ids', async () => {
    const store = createDraftStore(root)
    await store.write(await draft())
    await store.remove('draft-1')
    expect(await store.list()).toEqual([])
    await expect(store.write(await draft({ id: '../escape' }))).rejects.toThrow()
  })
})
