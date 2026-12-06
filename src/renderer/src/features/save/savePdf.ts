import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFTextField,
  type PDFFont,
  type PDFForm,
  type PDFImage,
  type PDFPage
} from '@cantoo/pdf-lib'
import type {
  Asset,
  AssetId,
  FormField,
  FormValue,
  ImageObject,
  PageEntry,
  SaveInput,
  TextBox
} from '@shared/types'
import type { FontBytesLoader } from '@/features/fonts/families'
import { FontProvider, normalizeText } from './fontProvider'
import { frameOf, hexToColor, rotationOf, toUserSpace, userBounds, type PageFrame } from './pageGeometry'

const LINE_HEIGHT = 1.2
const FIELD_BORDER_WIDTH = 1
const FIELD_BORDER_COLOR = '#8a8f99'
const FALLBACK_STYLE = { fontFamily: 'Helvetica', fontSizePt: 11, bold: false, italic: false, colorHex: '#000000' }

interface BuildContext {
  doc: PDFDocument
  fonts: FontProvider
  assets: Record<AssetId, Asset>
  images: Map<AssetId, Promise<PDFImage>>
}

function embedImage(context: BuildContext, assetId: AssetId): Promise<PDFImage> {
  let image = context.images.get(assetId)
  if (!image) {
    const asset = context.assets[assetId]
    if (!asset) return Promise.reject(new Error('Missing image asset'))
    image = asset.mime === 'image/png' ? context.doc.embedPng(asset.bytes) : context.doc.embedJpg(asset.bytes)
    context.images.set(assetId, image)
  }
  return image
}

function wrapLine(line: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (line === '') return ['']
  const lines: string[] = []
  let current = ''
  const push = (): void => {
    lines.push(current)
    current = ''
  }
  for (const word of line.split(/(?<= )/)) {
    const candidate = current + word
    if (!current || font.widthOfTextAtSize(candidate.trimEnd(), size) <= maxWidth) {
      current = candidate
      if (font.widthOfTextAtSize(current.trimEnd(), size) <= maxWidth) continue
    } else {
      push()
      current = word
      if (font.widthOfTextAtSize(current.trimEnd(), size) <= maxWidth) continue
    }
    let piece = ''
    for (const char of current) {
      if (piece && font.widthOfTextAtSize(piece + char, size) > maxWidth) {
        lines.push(piece)
        piece = ''
      }
      piece += char
    }
    current = piece
  }
  if (current !== '') push()
  return lines.length > 0 ? lines : ['']
}

async function drawTextBox(context: BuildContext, page: PDFPage, frame: PageFrame, box: TextBox): Promise<void> {
  const text = normalizeText(box.text)
  if (text.trim() === '') return
  const font = await context.fonts.resolve(box.style, text, true)
  const size = box.style.fontSizePt
  const color = hexToColor(box.style.colorHex)
  const ascent = font.heightAtSize(size, { descender: false })
  const halfLeading = (size * LINE_HEIGHT - font.heightAtSize(size)) / 2
  const lines = text.split('\n').flatMap((line) => wrapLine(line, font, size, box.rectPt.widthPt))
  lines.forEach((line, index) => {
    if (line.trim() === '') return
    const origin = toUserSpace(
      frame,
      box.rectPt.xPt,
      box.rectPt.yPt + halfLeading + ascent + index * size * LINE_HEIGHT
    )
    page.drawText(line, { x: origin.x, y: origin.y, size, font, color, rotate: rotationOf(frame) })
  })
}

async function drawImageObject(
  context: BuildContext,
  page: PDFPage,
  frame: PageFrame,
  object: ImageObject
): Promise<void> {
  const image = await embedImage(context, object.assetId)
  const { rectPt } = object
  const origin = toUserSpace(frame, rectPt.xPt, rectPt.yPt + rectPt.heightPt)
  page.drawImage(image, {
    x: origin.x,
    y: origin.y,
    width: rectPt.widthPt,
    height: rectPt.heightPt,
    rotate: rotationOf(frame)
  })
}

function fieldBounds(frame: PageFrame, rect: FormField['rectPt']) {
  const bounds = userBounds(frame, rect)
  const inset = FIELD_BORDER_WIDTH / 2
  return {
    x: bounds.x + inset,
    y: bounds.y + inset,
    width: bounds.width - FIELD_BORDER_WIDTH,
    height: bounds.height - FIELD_BORDER_WIDTH
  }
}

function uniqueName(name: string, used: Set<string>): string {
  const base = name.trim() === '' ? 'Field' : name
  let candidate = base
  for (let n = 2; used.has(candidate); n += 1) candidate = `${base}_${n}`
  used.add(candidate)
  return candidate
}

function valueText(value: FormValue | undefined): string {
  return typeof value === 'string' ? value : ''
}

async function addTextField(
  context: BuildContext,
  form: PDFForm,
  page: PDFPage,
  frame: PageFrame,
  field: FormField,
  name: string,
  value: FormValue | undefined
): Promise<void> {
  const text = valueText(value)
  const font = await context.fonts.resolve(field.style, text, false)
  const widget = form.createTextField(name)
  if (field.multiline) widget.enableMultiline()
  if (field.required) widget.enableRequired()
  widget.addToPage(page, {
    ...fieldBounds(frame, field.rectPt),
    font,
    textColor: hexToColor(field.style.colorHex),
    borderColor: hexToColor(FIELD_BORDER_COLOR),
    borderWidth: FIELD_BORDER_WIDTH,
    rotate: rotationOf(frame)
  })
  widget.setFontSize(field.style.fontSizePt)
  if (text !== '') widget.setText(text)
  widget.updateAppearances(font)
}

async function addDropdown(
  context: BuildContext,
  form: PDFForm,
  page: PDFPage,
  frame: PageFrame,
  field: FormField,
  name: string,
  value: FormValue | undefined
): Promise<void> {
  const text = valueText(value)
  const font = await context.fonts.resolve(field.style, [...field.options, text].join('\n'), false)
  const widget = form.createDropdown(name)
  if (field.required) widget.enableRequired()
  widget.addOptions(field.options)
  widget.addToPage(page, {
    ...fieldBounds(frame, field.rectPt),
    font,
    textColor: hexToColor(field.style.colorHex),
    borderColor: hexToColor(FIELD_BORDER_COLOR),
    borderWidth: FIELD_BORDER_WIDTH,
    rotate: rotationOf(frame)
  })
  widget.setFontSize(field.style.fontSizePt)
  if (field.options.includes(text)) widget.select(text)
  widget.updateAppearances(font)
}

function addCheckbox(
  form: PDFForm,
  page: PDFPage,
  frame: PageFrame,
  field: FormField,
  name: string,
  value: FormValue | undefined
): void {
  const widget = form.createCheckBox(name)
  if (field.required) widget.enableRequired()
  if (value === true) widget.check()
  widget.addToPage(page, {
    ...fieldBounds(frame, field.rectPt),
    borderColor: hexToColor(FIELD_BORDER_COLOR),
    borderWidth: FIELD_BORDER_WIDTH,
    rotate: rotationOf(frame)
  })
}

interface RadioPlacement {
  page: PDFPage
  frame: PageFrame
  field: FormField
  option: string
}

async function addFields(
  context: BuildContext,
  form: PDFForm,
  placements: { page: PDFPage; frame: PageFrame; field: FormField }[],
  formValues: Record<string, FormValue>,
  usedNames: Set<string>
): Promise<void> {
  const radioGroups = new Map<string, RadioPlacement[]>()
  for (const { page, frame, field } of placements) {
    const value = formValues[field.name]
    if (field.fieldType === 'radio') {
      const group = radioGroups.get(field.name) ?? []
      group.push({ page, frame, field, option: field.options[0] ?? String(group.length + 1) })
      radioGroups.set(field.name, group)
    } else if (field.fieldType === 'text') {
      await addTextField(context, form, page, frame, field, uniqueName(field.name, usedNames), value)
    } else if (field.fieldType === 'dropdown') {
      await addDropdown(context, form, page, frame, field, uniqueName(field.name, usedNames), value)
    } else {
      addCheckbox(form, page, frame, field, uniqueName(field.name, usedNames), value)
    }
  }

  for (const [groupName, placementsInGroup] of radioGroups) {
    const group = form.createRadioGroup(uniqueName(groupName, usedNames))
    const first = placementsInGroup[0]!.field
    if (first.required) group.enableRequired()
    const used = new Set<string>()
    for (const { page, frame, field, option } of placementsInGroup) {
      const optionName = uniqueName(option, used)
      group.addOptionToPage(optionName, page, {
        ...fieldBounds(frame, field.rectPt),
        borderColor: hexToColor(FIELD_BORDER_COLOR),
        borderWidth: FIELD_BORDER_WIDTH,
        rotate: rotationOf(frame)
      })
    }
    const selected = formValues[groupName]
    if (typeof selected === 'string' && group.getOptions().includes(selected)) group.select(selected)
  }
}

async function writeExistingValues(
  context: BuildContext,
  form: PDFForm,
  formValues: Record<string, FormValue>
): Promise<void> {
  for (const [name, value] of Object.entries(formValues)) {
    const field = form.getFieldMaybe(name)
    if (!field) continue
    try {
      if (field instanceof PDFTextField && typeof value === 'string') {
        const font = await context.fonts.resolve(FALLBACK_STYLE, value, false)
        field.setText(value === '' ? undefined : value)
        field.updateAppearances(font)
      } else if (field instanceof PDFCheckBox && typeof value === 'boolean') {
        if (value) field.check()
        else field.uncheck()
      } else if (field instanceof PDFRadioGroup && typeof value === 'string') {
        field.select(value)
      } else if ((field instanceof PDFDropdown || field instanceof PDFOptionList) && typeof value === 'string') {
        const font = await context.fonts.resolve(FALLBACK_STYLE, value, false)
        field.select(value)
        field.updateAppearances(font)
      }
    } catch {
      continue
    }
  }
}

function annotRefs(page: PDFPage): PDFRef[] {
  const annots = page.node.Annots()
  if (!annots) return []
  const refs: PDFRef[] = []
  for (let i = 0; i < annots.size(); i += 1) {
    const entry = annots.get(i)
    if (entry instanceof PDFRef) refs.push(entry)
  }
  return refs
}

function removeOrphanedFields(doc: PDFDocument, removedWidgets: Set<PDFDict>): void {
  try {
    const form = doc.getForm()
    for (const field of form.getFields()) {
      const widgets = field.acroField.getWidgets()
      if (widgets.length > 0 && widgets.every((widget) => removedWidgets.has(widget.dict))) {
        form.acroForm.removeField(field.acroField)
      }
    }
  } catch {
    return
  }
}

function dropRemovedPages(doc: PDFDocument, removed: PDFPage[]): void {
  const context = doc.context
  const removedWidgets = new Set<PDFDict>()
  const removedRefs: PDFRef[] = []
  for (const page of removed) {
    removedRefs.push(page.ref)
    const contents = page.node.get(PDFName.of('Contents'))
    if (contents instanceof PDFRef) removedRefs.push(contents)
    for (const ref of annotRefs(page)) {
      const dict = context.lookup(ref)
      if (dict instanceof PDFDict) removedWidgets.add(dict)
      removedRefs.push(ref)
    }
  }
  if (removedWidgets.size > 0) removeOrphanedFields(doc, removedWidgets)
  for (const ref of removedRefs) context.delete(ref)
}

async function loadAssetDocument(
  cache: Map<AssetId, Promise<PDFDocument>>,
  assets: Record<AssetId, Asset>,
  assetId: AssetId
): Promise<PDFDocument> {
  let loaded = cache.get(assetId)
  if (!loaded) {
    const asset = assets[assetId]
    if (!asset) return Promise.reject(new Error('Missing PDF asset'))
    loaded = PDFDocument.load(asset.bytes, { ignoreEncryption: true })
    cache.set(assetId, loaded)
  }
  return loaded
}

async function buildPages(
  context: BuildContext,
  entries: PageEntry[],
  originalPages: PDFPage[]
): Promise<PDFPage[]> {
  const { doc, assets } = context
  const externalDocs = new Map<AssetId, Promise<PDFDocument>>()
  const built: PDFPage[] = []
  for (const entry of entries) {
    const { source } = entry
    if (source.kind === 'original') {
      const page = originalPages[source.originalPageIndex]
      if (!page) throw new Error(`Original page ${source.originalPageIndex} does not exist`)
      built.push(doc.addPage(page))
    } else if (source.kind === 'blank') {
      built.push(doc.addPage([entry.widthPt, entry.heightPt]))
    } else if (source.kind === 'external') {
      const external = await loadAssetDocument(externalDocs, assets, source.assetId)
      const [copied] = await doc.copyPages(external, [source.sourcePageIndex])
      if (!copied) throw new Error(`Page ${source.sourcePageIndex} does not exist in the inserted PDF`)
      built.push(doc.addPage(copied))
    } else {
      const image = await embedImage(context, source.assetId)
      const page = doc.addPage([entry.widthPt, entry.heightPt])
      page.drawImage(image, { x: 0, y: 0, width: entry.widthPt, height: entry.heightPt })
      built.push(page)
    }
  }
  return built
}

export async function savePdf(input: SaveInput, loadFontBytes: FontBytesLoader): Promise<Uint8Array> {
  const doc = input.originalBytes
    ? await PDFDocument.load(input.originalBytes, { ignoreEncryption: true })
    : await PDFDocument.create()
  const context: BuildContext = {
    doc,
    fonts: new FontProvider(doc, loadFontBytes),
    assets: input.assets,
    images: new Map()
  }

  const originalPages = doc.getPages()
  const usedOriginal = new Set(
    input.pages.flatMap((entry) => (entry.source.kind === 'original' ? [entry.source.originalPageIndex] : []))
  )
  for (let index = originalPages.length - 1; index >= 0; index -= 1) {
    doc.removePage(index)
    doc.context.assign(originalPages[index]!.ref, originalPages[index]!.node)
  }
  dropRemovedPages(
    doc,
    originalPages.filter((_, index) => !usedOriginal.has(index))
  )

  const pages = await buildPages(context, input.pages, originalPages)
  const form = doc.getForm()
  await writeExistingValues(context, form, input.formValues)

  const usedNames = new Set(form.getFields().map((field) => field.getName()))
  const newFields: { page: PDFPage; frame: PageFrame; field: FormField }[] = []

  for (const [index, entry] of input.pages.entries()) {
    const page = pages[index]!
    const frame = frameOf(page)
    for (const object of input.objectsByPageId[entry.id] ?? []) {
      if (object.kind === 'text') await drawTextBox(context, page, frame, object)
      else if (object.kind === 'image') await drawImageObject(context, page, frame, object)
      else newFields.push({ page, frame, field: object })
    }
  }

  await addFields(context, form, newFields, input.formValues, usedNames)
  return doc.save()
}
