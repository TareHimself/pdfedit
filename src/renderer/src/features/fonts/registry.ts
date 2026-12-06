import { STANDARD_FONT_FAMILIES } from '@shared/fonts'
import type { FontInfo, Platform } from '@shared/platform'
import type { FontRequest } from './families'
import interRegular from './files/Inter-Regular.ttf?url'
import interBold from './files/Inter-Bold.ttf?url'
import interItalic from './files/Inter-Italic.ttf?url'
import interBoldItalic from './files/Inter-BoldItalic.ttf?url'
import notoRegular from './files/NotoSans-Regular.ttf?url'
import notoBold from './files/NotoSans-Bold.ttf?url'
import notoItalic from './files/NotoSans-Italic.ttf?url'
import notoBoldItalic from './files/NotoSans-BoldItalic.ttf?url'

interface BundledFace {
  bold: boolean
  italic: boolean
  url: string
}

const BUNDLED_FACES: Record<string, BundledFace[]> = {
  Inter: [
    { bold: false, italic: false, url: interRegular },
    { bold: true, italic: false, url: interBold },
    { bold: false, italic: true, url: interItalic },
    { bold: true, italic: true, url: interBoldItalic }
  ],
  'Noto Sans': [
    { bold: false, italic: false, url: notoRegular },
    { bold: true, italic: false, url: notoBold },
    { bold: false, italic: true, url: notoItalic },
    { bold: true, italic: true, url: notoBoldItalic }
  ]
}

const STANDARD_LOCAL_NAMES: Record<string, string[]> = {
  Helvetica: ['Helvetica', 'Arial'],
  'Times Roman': ['Times New Roman', 'Times'],
  Courier: ['Courier New', 'Courier']
}

export const BUNDLED_FONT_FAMILIES = Object.keys(BUNDLED_FACES)

function faceKey({ family, bold, italic }: FontRequest): string {
  return `${family}|${bold ? 'b' : ''}${italic ? 'i' : ''}`
}

function matchesStyle(style: string, bold: boolean, italic: boolean): boolean {
  const lower = style.toLowerCase()
  return lower.includes('bold') === bold && /italic|oblique/.test(lower) === italic
}

function pickSystemFont(fonts: FontInfo[], request: FontRequest): FontInfo | undefined {
  const sameFamily = fonts.filter((font) => font.family === request.family)
  return (
    sameFamily.find((font) => matchesStyle(font.style, request.bold, request.italic)) ??
    sameFamily.find((font) => matchesStyle(font.style, request.bold, false)) ??
    sameFamily.find((font) => matchesStyle(font.style, false, false)) ??
    sameFamily[0]
  )
}

function xhrBytes(url: string): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('GET', url)
    request.responseType = 'arraybuffer'
    request.onload = () => resolve(new Uint8Array(request.response as ArrayBuffer))
    request.onerror = () => reject(new Error(`Could not load font file ${url}`))
    request.send()
  })
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Could not load font file ${url}`)
    return new Uint8Array(await response.arrayBuffer())
  } catch {
    return xhrBytes(url)
  }
}

export class FontRegistry {
  private platform: Platform | null = null
  private systemFonts: FontInfo[] = []
  private systemFontsPromise: Promise<void> | null = null
  private readonly bytesCache = new Map<string, Promise<Uint8Array>>()
  private readonly registeredFaces = new Set<string>()

  attachPlatform(platform: Platform): void {
    if (this.platform === platform) return
    this.platform = platform
    this.systemFonts = []
    this.systemFontsPromise = null
  }

  async listFamilies(): Promise<string[]> {
    await this.loadSystemFonts()
    const special = new Set<string>([...STANDARD_FONT_FAMILIES, ...BUNDLED_FONT_FAMILIES])
    const system = [...new Set(this.systemFonts.map((font) => font.family))]
      .filter((family) => !special.has(family))
      .sort((a, b) => a.localeCompare(b))
    return [...STANDARD_FONT_FAMILIES, ...BUNDLED_FONT_FAMILIES, ...system]
  }

  getBytes = (request: FontRequest): Promise<Uint8Array> => {
    const key = faceKey(request)
    let cached = this.bytesCache.get(key)
    if (!cached) {
      cached = this.readBytes(request)
      cached.catch(() => this.bytesCache.delete(key))
      this.bytesCache.set(key, cached)
    }
    return cached
  }

  async ensureFace(request: FontRequest): Promise<void> {
    if (typeof FontFace === 'undefined') return
    const key = faceKey(request)
    if (this.registeredFaces.has(key)) return
    this.registeredFaces.add(key)
    try {
      const descriptors: FontFaceDescriptors = {
        weight: request.bold ? '700' : '400',
        style: request.italic ? 'italic' : 'normal'
      }
      const localNames = STANDARD_LOCAL_NAMES[request.family]
      const face = localNames
        ? new FontFace(request.family, localNames.map((name) => `local("${name}")`).join(', '), descriptors)
        : new FontFace(request.family, (await this.getBytes(request)) as BufferSource, descriptors)
      await face.load()
      document.fonts.add(face)
    } catch {
      this.registeredFaces.delete(key)
    }
  }

  private async readBytes(request: FontRequest): Promise<Uint8Array> {
    const bundled = BUNDLED_FACES[request.family]
    if (bundled) {
      const face = bundled.find((f) => f.bold === request.bold && f.italic === request.italic) ?? bundled[0]!
      return fetchBytes(face.url)
    }
    await this.loadSystemFonts()
    const font = pickSystemFont(this.systemFonts, request)
    if (!font || !this.platform) throw new Error(`Font not available: ${request.family}`)
    return this.platform.loadFont(font)
  }

  private loadSystemFonts(): Promise<void> {
    const platform = this.platform
    if (!platform || !platform.capabilities.systemFonts) return Promise.resolve()
    this.systemFontsPromise ??= platform
      .listFonts()
      .then((fonts) => {
        this.systemFonts = fonts
      })
      .catch(() => {
        this.systemFonts = []
      })
    return this.systemFontsPromise
  }
}

export const fontRegistry = new FontRegistry()
