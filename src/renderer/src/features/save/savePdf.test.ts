/// <reference types="node" />
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFRadioGroup,
  PDFTextField,
  degrees,
  StandardFonts
} from '@cantoo/pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import type { FontBytesLoader } from '@/features/fonts/families'
import type {
  Asset,
  FormField,
  ImageObject,
  OverlayObject,
  PageEntry,
  SaveInput,
  TextBox,
  TextStyle
} from '@shared/types'
import { savePdf } from './savePdf'

const FILE_NAMES: Record<string, string> = {
  'Inter|false|false': 'Inter-Regular.ttf',
  'Inter|true|false': 'Inter-Bold.ttf',
  'Inter|false|true': 'Inter-Italic.ttf',
  'Inter|true|true': 'Inter-BoldItalic.ttf',
  'Noto Sans|false|false': 'NotoSans-Regular.ttf',
  'Noto Sans|true|false': 'NotoSans-Bold.ttf',
  'Noto Sans|false|true': 'NotoSans-Italic.ttf',
  'Noto Sans|true|true': 'NotoSans-BoldItalic.ttf'
}

const loadFontBytes: FontBytesLoader = async ({ family, bold, italic }) => {
  const name = FILE_NAMES[`${family}|${bold}|${italic}`]
  if (!name) throw new Error(`No test font for ${family}`)
  return new Uint8Array(await readFile(fileURLToPath(new URL(`../fonts/files/${name}`, import.meta.url))))
}

const PNG_1X1 = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0)
)

const STYLE: TextStyle = { fontFamily: 'Helvetica', fontSizePt: 12, bold: false, italic: false, colorHex: '#ff0000' }

async function buildOriginal(): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const widths = [300, 400, 500]
  widths.forEach((width, index) => {
    const page = doc.addPage([width, 600])
    page.drawText(`Original ${index}`, { x: 20, y: 500, size: 14, font })
  })
  const form = doc.getForm()
  const name = form.createTextField('fullName')
  name.addToPage(doc.getPage(1), { x: 50, y: 400, width: 200, height: 24, font })
  const agree = form.createCheckBox('agree')
  agree.addToPage(doc.getPage(1), { x: 50, y: 350, width: 16, height: 16 })
  const first = form.createTextField('firstPageField')
  first.addToPage(doc.getPage(0), { x: 50, y: 300, width: 100, height: 20, font })
  return doc.save()
}

function entry(id: string, source: PageEntry['source'], widthPt = 300, heightPt = 600): PageEntry {
  return { id, source, widthPt, heightPt }
}

function originalEntries(): PageEntry[] {
  return [0, 1, 2].map((index) =>
    entry(`p${index}`, { kind: 'original', originalPageIndex: index }, [300, 400, 500][index], 600)
  )
}

function textBox(text: string, patch: Partial<TextBox> = {}): TextBox {
  return {
    id: `t-${text}`,
    kind: 'text',
    rectPt: { xPt: 40, yPt: 60, widthPt: 200, heightPt: 40 },
    text,
    autoWidth: false,
    style: STYLE,
    ...patch
  }
}

function field(patch: Partial<FormField>): FormField {
  return {
    id: `f-${patch.name}`,
    kind: 'field',
    fieldType: 'text',
    name: 'field',
    required: false,
    multiline: false,
    options: [],
    rectPt: { xPt: 100, yPt: 100, widthPt: 150, heightPt: 30 },
    style: STYLE,
    ...patch
  }
}

async function run(input: Partial<SaveInput> & Pick<SaveInput, 'pages'>): Promise<Uint8Array> {
  return savePdf(
    {
      originalBytes: null,
      assets: {},
      objectsByPageId: {},
      formValues: {},
      ...input
    },
    loadFontBytes
  )
}

async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const loading = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true, verbosity: 0 })
  const pdf = await loading.promise
  const texts: string[] = []
  for (let n = 1; n <= pdf.numPages; n += 1) {
    const content = await (await pdf.getPage(n)).getTextContent()
    texts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }
  await loading.destroy()
  return texts
}

async function pageWidths(bytes: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes)
  return doc.getPages().map((page) => page.getWidth())
}

describe('savePdf pages', () => {
  it('creates a blank document with a single blank page', async () => {
    const bytes = await run({ pages: [entry('a', { kind: 'blank' }, 612, 792)] })
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(1)
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 })
  })

  it('keeps original order when nothing changed', async () => {
    const bytes = await run({ originalBytes: await buildOriginal(), pages: originalEntries() })
    expect(await pageWidths(bytes)).toEqual([300, 400, 500])
  })

  it('handles insert, delete and move', async () => {
    const original = await buildOriginal()
    const [p0, p1, p2] = originalEntries()
    const blank = entry('b', { kind: 'blank' }, 111, 600)
    const bytes = await run({ originalBytes: original, pages: [p2!, blank, p0!] })
    expect(await pageWidths(bytes)).toEqual([500, 111, 300])
    expect(p1).toBeDefined()
    const texts = await pageTexts(bytes)
    expect(texts[0]).toContain('Original 2')
    expect(texts[2]).toContain('Original 0')
  })

  it('copies pages from another pdf and builds image pages', async () => {
    const external = await PDFDocument.create()
    external.addPage([222, 333])
    external.addPage([444, 555])
    const assets: Record<string, Asset> = {
      pdf: { bytes: await external.save(), mime: 'application/pdf' },
      img: { bytes: PNG_1X1, mime: 'image/png' }
    }
    const bytes = await run({
      originalBytes: await buildOriginal(),
      assets,
      pages: [
        ...originalEntries().slice(0, 1),
        entry('e1', { kind: 'external', assetId: 'pdf', sourcePageIndex: 1 }, 444, 555),
        entry('i', { kind: 'image', assetId: 'img' }, 200, 100)
      ]
    })
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPages().map((page) => page.getSize())).toEqual([
      { width: 300, height: 600 },
      { width: 444, height: 555 },
      { width: 200, height: 100 }
    ])
    const imagePage = doc.getPage(2)
    const xObjects = imagePage.node.Resources()?.lookup(PDFName.of('XObject'))
    expect(xObjects).toBeDefined()
  })
})

describe('savePdf overlay objects', () => {
  it('bakes text on the right page and wraps it to the box width', async () => {
    const long = 'alpha beta gamma delta epsilon zeta eta theta iota kappa'
    const bytes = await run({
      originalBytes: await buildOriginal(),
      pages: originalEntries(),
      objectsByPageId: { p2: [textBox(long)] }
    })
    const texts = await pageTexts(bytes)
    expect(texts[2]).toContain('alpha')
    expect(texts[2]).toContain('kappa')
    expect(texts[0]).not.toContain('alpha')
    const doc = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
    const content = await (await doc.getPage(3)).getTextContent()
    const added = content.items.filter((item) => 'str' in item && /alpha|beta|kappa|zeta/.test(item.str))
    const ys = new Set(added.map((item) => ('transform' in item ? Math.round(item.transform[5]!) : 0)))
    expect(ys.size).toBeGreaterThan(1)
  })

  it('places text using top-left coordinates', async () => {
    const bytes = await run({
      pages: [entry('a', { kind: 'blank' }, 612, 792)],
      objectsByPageId: { a: [textBox('Marker', { rectPt: { xPt: 100, yPt: 50, widthPt: 300, heightPt: 40 } })] }
    })
    const pdf = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
    const content = await (await pdf.getPage(1)).getTextContent()
    const item = content.items.find((i) => 'str' in i && i.str === 'Marker')
    expect(item && 'transform' in item ? item.transform[4] : 0).toBeCloseTo(100, 0)
    const y = item && 'transform' in item ? item.transform[5]! : 0
    expect(y).toBeLessThan(792 - 50)
    expect(y).toBeGreaterThan(792 - 50 - 40)
  })

  it('respects page rotation', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([400, 600])
    page.setRotation(degrees(90))
    const original = await doc.save()
    const bytes = await run({
      originalBytes: original,
      pages: [entry('r', { kind: 'original', originalPageIndex: 0 }, 600, 400)],
      objectsByPageId: { r: [textBox('Rotated', { rectPt: { xPt: 50, yPt: 20, widthPt: 300, heightPt: 40 } })] }
    })
    const pdf = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise
    const viewport = (await pdf.getPage(1)).getViewport({ scale: 1 })
    expect(viewport.width).toBe(600)
    const items = (await (await pdf.getPage(1)).getTextContent()).items
    const item = items.find((i) => 'str' in i && i.str === 'Rotated')
    expect(item).toBeDefined()
    const [x, y] = viewport.convertToViewportPoint(
      ...(item && 'transform' in item ? [item.transform[4]!, item.transform[5]!] : [0, 0]) as [number, number]
    )
    expect(x).toBeCloseTo(50, 0)
    expect(y).toBeGreaterThan(20)
    expect(y).toBeLessThan(60)
  })

  it('draws images', async () => {
    const image: ImageObject = {
      id: 'img1',
      kind: 'image',
      assetId: 'img',
      rectPt: { xPt: 10, yPt: 10, widthPt: 50, heightPt: 50 }
    }
    const bytes = await run({
      originalBytes: await buildOriginal(),
      pages: originalEntries(),
      assets: { img: { bytes: PNG_1X1, mime: 'image/png' } },
      objectsByPageId: { p1: [image as OverlayObject] }
    })
    const doc = await PDFDocument.load(bytes)
    const hasImage = (index: number): boolean => {
      const xObjects = doc.getPage(index).node.Resources()?.lookup(PDFName.of('XObject'), PDFDict)
      return (xObjects?.keys().length ?? 0) > 0
    }
    expect(hasImage(1)).toBe(true)
    expect(hasImage(0)).toBe(false)
  })
})

describe('savePdf forms', () => {
  it('creates real fields of each type at the right rectangle', async () => {
    const bytes = await run({
      pages: [entry('a', { kind: 'blank' }, 612, 792)],
      objectsByPageId: {
        a: [
          field({ name: 'Name', multiline: true, required: true }),
          field({
            name: 'Agree',
            fieldType: 'checkbox',
            rectPt: { xPt: 10, yPt: 10, widthPt: 14, heightPt: 14 }
          }),
          field({ name: 'Color', fieldType: 'dropdown', options: ['Red', 'Blue'] }),
          field({ name: 'Size', fieldType: 'radio', options: ['S'], rectPt: { xPt: 300, yPt: 100, widthPt: 14, heightPt: 14 } }),
          field({ name: 'Size', fieldType: 'radio', options: ['L'], rectPt: { xPt: 340, yPt: 100, widthPt: 14, heightPt: 14 } })
        ]
      },
      formValues: { Agree: true, Color: 'Blue', Name: 'Ada', Size: 'L' }
    })
    const form = (await PDFDocument.load(bytes)).getForm()
    const text = form.getField('Name')
    expect(text).toBeInstanceOf(PDFTextField)
    expect((text as PDFTextField).isMultiline()).toBe(true)
    expect(text.isRequired()).toBe(true)
    expect((text as PDFTextField).getText()).toBe('Ada')
    const rect = text.acroField.getWidgets()[0]!.getRectangle()
    expect(rect).toMatchObject({ x: 100, y: 792 - 100 - 30, width: 150, height: 30 })

    const checkbox = form.getField('Agree')
    expect(checkbox).toBeInstanceOf(PDFCheckBox)
    expect((checkbox as PDFCheckBox).isChecked()).toBe(true)

    const dropdown = form.getField('Color')
    expect(dropdown).toBeInstanceOf(PDFDropdown)
    expect((dropdown as PDFDropdown).getOptions()).toEqual(['Red', 'Blue'])
    expect((dropdown as PDFDropdown).getSelected()).toEqual(['Blue'])

    const radio = form.getField('Size')
    expect(radio).toBeInstanceOf(PDFRadioGroup)
    expect((radio as PDFRadioGroup).getOptions()).toEqual(['S', 'L'])
    expect((radio as PDFRadioGroup).getSelected()).toBe('L')
    expect(radio.acroField.getWidgets()).toHaveLength(2)
  })

  it('writes values to existing fields', async () => {
    const bytes = await run({
      originalBytes: await buildOriginal(),
      pages: originalEntries(),
      formValues: { fullName: 'Grace Hopper', agree: true }
    })
    const form = (await PDFDocument.load(bytes)).getForm()
    expect(form.getTextField('fullName').getText()).toBe('Grace Hopper')
    expect(form.getCheckBox('agree').isChecked()).toBe(true)
  })

  it('survives deleted and reordered pages that held fields', async () => {
    const [p0, , p2] = originalEntries()
    const bytes = await run({
      originalBytes: await buildOriginal(),
      pages: [p2!, p0!],
      formValues: { fullName: 'Gone', firstPageField: 'Kept' }
    })
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(2)
    const names = doc.getForm().getFields().map((f) => f.getName())
    expect(names).toEqual(['firstPageField'])
    expect(doc.getForm().getTextField('firstPageField').getText()).toBe('Kept')
    expect(await pageWidths(bytes)).toEqual([500, 300])
  })

  it('keeps non-Latin values readable', async () => {
    const bytes = await run({
      originalBytes: await buildOriginal(),
      pages: originalEntries(),
      objectsByPageId: {
        p0: [textBox('Привет мир'), field({ name: 'Новое', style: { ...STYLE, fontFamily: 'Inter' } })]
      },
      formValues: { fullName: 'Жанна', Новое: 'Здравствуй' }
    })
    const doc = await PDFDocument.load(bytes)
    expect(doc.getForm().getTextField('fullName').getText()).toBe('Жанна')
    expect(doc.getForm().getTextField('Новое').getText()).toBe('Здравствуй')
    const texts = await pageTexts(bytes)
    expect(texts[0]).toContain('Привет мир')
    const fontNames = (await PDFDocument.load(bytes)).context
      .enumerateIndirectObjects()
      .map(([, object]) => String(object))
      .join('\n')
    expect(fontNames).toMatch(/NotoSans/)
  })
})
