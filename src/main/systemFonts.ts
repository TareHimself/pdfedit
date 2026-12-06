import fontkit from '@cantoo/fontkit'
import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { FontInfo } from '@shared/platform'

interface CachedFace {
  size: number
  mtimeMs: number
  face: { family: string; style: string } | null
}

type FontCache = Record<string, CachedFace>

const FONT_EXTENSIONS = new Set(['.ttf', '.otf'])

export function systemFontDirectories(): string[] {
  if (process.platform === 'win32') {
    const directories = [join(process.env['WINDIR'] ?? 'C:\\Windows', 'Fonts')]
    const localAppData = process.env['LOCALAPPDATA']
    if (localAppData) directories.push(join(localAppData, 'Microsoft', 'Windows', 'Fonts'))
    return directories
  }
  if (process.platform === 'darwin') return ['/System/Library/Fonts', '/Library/Fonts']
  return ['/usr/share/fonts', '/usr/local/share/fonts']
}

export function readFaceNames(bytes: Uint8Array): { family: string; style: string } | null {
  try {
    const font = fontkit.create(bytes as Buffer)
    if (!('familyName' in font) || !font.familyName) return null
    return { family: font.familyName, style: font.subfamilyName || 'Regular' }
  } catch {
    return null
  }
}

async function readCache(cachePath: string): Promise<FontCache> {
  try {
    return JSON.parse(await readFile(cachePath, 'utf8')) as FontCache
  } catch {
    return {}
  }
}

async function listFontFiles(directories: string[]): Promise<string[]> {
  const files: string[] = []
  for (const directory of directories) {
    const entries = await readdir(directory, { recursive: true }).catch(() => [])
    for (const entry of entries) {
      if (FONT_EXTENSIONS.has(extname(entry).toLowerCase())) files.push(join(directory, entry))
    }
  }
  return files
}

export async function scanSystemFonts(
  cachePath: string,
  directories: string[] = systemFontDirectories()
): Promise<FontInfo[]> {
  const previous = await readCache(cachePath)
  const next: FontCache = {}
  const fonts: FontInfo[] = []
  let cacheChanged = false

  for (const path of await listFontFiles(directories)) {
    const info = await stat(path).catch(() => null)
    if (!info) continue
    let entry = previous[path]
    if (!entry || entry.size !== info.size || entry.mtimeMs !== info.mtimeMs) {
      entry = { size: info.size, mtimeMs: info.mtimeMs, face: readFaceNames(await readFile(path)) }
      cacheChanged = true
    }
    next[path] = entry
    if (entry.face) fonts.push({ id: path, ...entry.face })
  }

  if (cacheChanged || Object.keys(previous).length !== Object.keys(next).length) {
    await writeFile(cachePath, JSON.stringify(next)).catch(() => undefined)
  }
  return fonts
}
