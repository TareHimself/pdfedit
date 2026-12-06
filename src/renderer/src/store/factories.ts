import type { FormField, FormFieldType, ImageObject, RectPt, TextBox, TextStyle } from '@shared/types'
import { DEFAULT_TEXT_STYLE, newId } from './editorStore'

export function createTextBox(
  rectPt: RectPt,
  style: TextStyle = DEFAULT_TEXT_STYLE,
  text = '',
  autoWidth = false
): TextBox {
  return { id: newId(), kind: 'text', rectPt, text, autoWidth, style }
}

export function createImageObject(rectPt: RectPt, assetId: string): ImageObject {
  return { id: newId(), kind: 'image', rectPt, assetId }
}

export function createFormField(
  fieldType: FormFieldType,
  name: string,
  rectPt: RectPt,
  style: TextStyle = DEFAULT_TEXT_STYLE
): FormField {
  return {
    id: newId(),
    kind: 'field',
    fieldType,
    name,
    rectPt,
    required: false,
    multiline: false,
    options: [],
    style
  }
}
