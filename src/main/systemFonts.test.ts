import { mkdtemp, readFile, writeFile, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readFaceNames, scanSystemFonts } from './systemFonts'

const fontFiles = join(import.meta.dirname, '../renderer/src/features/fonts/files')

describe('system font names', () => {
  it('reads family and style from the name table', async () => {
    const bytes = await readFile(join(fontFiles, 'NotoSans-BoldItalic.ttf'))
    const names = readFaceNames(new Uint8Array(bytes))
    expect(names?.family).toBe('Noto Sans')
    expect(names?.style).toMatch(/bold/i)
    expect(names?.style).toMatch(/italic/i)
  })

  it('returns null for data that is not a font', () => {
    expect(readFaceNames(new Uint8Array([1, 2, 3, 4]))).toBeNull()
  })

  it('scans a directory and reuses the cache', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'pdfedit-fonts-'))
    await copyFile(join(fontFiles, 'Inter-Regular.ttf'), join(directory, 'a.ttf'))
    await writeFile(join(directory, 'notes.txt'), 'ignored')
    const cachePath = join(directory, 'cache.json')

    const first = await scanSystemFonts(cachePath, [directory])
    expect(first).toHaveLength(1)
    expect(first[0]?.family).toContain('Inter')

    const cache = JSON.parse(await readFile(cachePath, 'utf8')) as Record<string, unknown>
    expect(Object.keys(cache)).toHaveLength(1)
    expect(await scanSystemFonts(cachePath, [directory])).toEqual(first)
  })
})
