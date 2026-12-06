import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, type PDFPage } from '@cantoo/pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: bytes.slice(), useSystemFonts: true, verbosity: 0 })
  const pdf = await task.promise
  const texts: string[] = []
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const content = await (await pdf.getPage(number)).getTextContent()
    texts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }
  await task.destroy()
  return texts
}

export function imageCount(page: PDFPage): number {
  const xObjects = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)
  if (!xObjects) return 0
  return xObjects.keys().filter((key) => {
    const target = xObjects.lookup(key)
    return target instanceof PDFRawStream && target.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')
  }).length
}

export function embeddedFontNames(doc: PDFDocument): string[] {
  const names: string[] = []
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict)) continue
    if (object.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) continue
    const embedded = ['FontFile', 'FontFile2', 'FontFile3'].some((key) => object.has(PDFName.of(key)))
    const fontName = object.get(PDFName.of('FontName'))
    if (embedded && fontName instanceof PDFName) names.push(fontName.decodeText())
  }
  return names
}

export function fieldPageIndex(doc: PDFDocument, fieldName: string): number {
  const widgets = new Set<PDFDict>(
    doc
      .getForm()
      .getField(fieldName)
      .acroField.getWidgets()
      .map((widget) => widget.dict)
  )
  return doc.getPages().findIndex((page) => {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    if (!annots) return false
    for (let index = 0; index < annots.size(); index += 1) {
      const annot = annots.lookup(index)
      if (annot instanceof PDFDict && widgets.has(annot)) return true
    }
    return false
  })
}

export interface WidgetRect {
  x: number
  y: number
  width: number
  height: number
}

export async function widgetRect(bytes: Uint8Array, fieldName: string): Promise<WidgetRect> {
  const doc = await PDFDocument.load(bytes)
  return doc.getForm().getField(fieldName).acroField.getWidgets()[0]!.getRectangle()
}
