import { PDFDocument, StandardFonts, type PDFFont } from '@cantoo/pdf-lib'
import fontkit from '@cantoo/fontkit'
import type { TextStyle } from '@shared/types'
import { FALLBACK_FAMILY, isStandardFamily, type FontBytesLoader } from '@/features/fonts/families'

const STANDARD_FONTS: Record<string, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  Helvetica: [
    StandardFonts.Helvetica,
    StandardFonts.HelveticaBold,
    StandardFonts.HelveticaOblique,
    StandardFonts.HelveticaBoldOblique
  ],
  'Times Roman': [
    StandardFonts.TimesRoman,
    StandardFonts.TimesRomanBold,
    StandardFonts.TimesRomanItalic,
    StandardFonts.TimesRomanBoldItalic
  ],
  Courier: [
    StandardFonts.Courier,
    StandardFonts.CourierBold,
    StandardFonts.CourierOblique,
    StandardFonts.CourierBoldOblique
  ]
}

const IGNORED_CODEPOINTS = new Set([9, 10, 13])

export function normalizeText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
}

export class FontProvider {
  private readonly embedded = new Map<string, Promise<PDFFont>>()
  private readonly charsets = new Map<PDFFont, Set<number>>()

  constructor(
    private readonly doc: PDFDocument,
    private readonly loadBytes: FontBytesLoader
  ) {
    doc.registerFontkit(fontkit)
  }

  async resolve(style: TextStyle, text: string, subset: boolean): Promise<PDFFont> {
    const requested = await this.embed(style.fontFamily, style.bold, style.italic, subset).catch(() => null)
    if (requested && this.supports(requested, text)) return requested
    const fallback = await this.embed(FALLBACK_FAMILY, style.bold, style.italic, subset)
    return fallback
  }

  private embed(family: string, bold: boolean, italic: boolean, subset: boolean): Promise<PDFFont> {
    const key = `${family}|${bold}|${italic}|${subset}`
    let font = this.embedded.get(key)
    if (!font) {
      font = this.embedNew(family, bold, italic, subset)
      this.embedded.set(key, font)
    }
    return font
  }

  private async embedNew(family: string, bold: boolean, italic: boolean, subset: boolean): Promise<PDFFont> {
    if (isStandardFamily(family)) {
      const names = STANDARD_FONTS[family]!
      return this.doc.embedFont(names[(bold ? 1 : 0) + (italic ? 2 : 0)]!)
    }
    const bytes = await this.loadBytes({ family, bold, italic })
    return this.doc.embedFont(bytes, { subset })
  }

  private supports(font: PDFFont, text: string): boolean {
    let charset = this.charsets.get(font)
    if (!charset) {
      charset = new Set(font.getCharacterSet())
      this.charsets.set(font, charset)
    }
    for (const char of normalizeText(text)) {
      const codePoint = char.codePointAt(0)!
      if (!IGNORED_CODEPOINTS.has(codePoint) && !charset.has(codePoint)) return false
    }
    return true
  }
}
