import type { FileFingerprint } from './drafts'
import type { RectPt, SizePt } from './geometry'

export type { RectPt, SizePt } from './geometry'

export type PageId = string
export type ObjectId = string
export type AssetId = string

export interface Asset {
  bytes: Uint8Array
  mime: 'application/pdf' | 'image/png' | 'image/jpeg'
}

export type PageSource =
  | { kind: 'original'; originalPageIndex: number }
  | { kind: 'blank' }
  | { kind: 'external'; assetId: AssetId; sourcePageIndex: number }
  | { kind: 'image'; assetId: AssetId }

export interface PageEntry extends SizePt {
  id: PageId
  source: PageSource
}

export interface TextStyle {
  fontFamily: string
  fontSizePt: number
  bold: boolean
  italic: boolean
  colorHex: string
}

interface OverlayBase {
  id: ObjectId
  rectPt: RectPt
}

export interface TextBox extends OverlayBase {
  kind: 'text'
  text: string
  autoWidth: boolean
  style: TextStyle
}

export interface ImageObject extends OverlayBase {
  kind: 'image'
  assetId: AssetId
}

export type FormFieldType = 'text' | 'checkbox' | 'dropdown' | 'radio'

export interface FormField extends OverlayBase {
  kind: 'field'
  fieldType: FormFieldType
  name: string
  required: boolean
  multiline: boolean
  options: string[]
  style: TextStyle
}

export type OverlayObject = TextBox | ImageObject | FormField

export type StyledObject = TextBox | FormField

export type FormValue = string | boolean

export type Tool = 'select' | 'text' | 'field' | 'image'

export interface OpenFileRef {
  name: string
  handle: unknown
  fingerprint?: FileFingerprint | null
}

export interface EditSnapshot {
  pages: PageEntry[]
  objectsByPageId: Record<PageId, OverlayObject[]>
  formValues: Record<string, FormValue>
}

export interface SaveInput extends EditSnapshot {
  originalBytes: Uint8Array | null
  assets: Record<AssetId, Asset>
}
