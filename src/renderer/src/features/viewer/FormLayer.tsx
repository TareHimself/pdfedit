import { css } from '@linaria/core'
import { useEffect, useState } from 'react'
import { ptToPx } from '@shared/geometry'
import type { FormValue } from '@shared/types'
import type { PageId } from '@shared/types'
import { editorStore, useEditorStore } from '@/store/editorStore'
import { getPdfDocument } from './pdfSession'

type WidgetKind = 'text' | 'checkbox' | 'radio' | 'dropdown'

interface Widget {
  id: string
  kind: WidgetKind
  name: string
  xPt: number
  yPt: number
  widthPt: number
  heightPt: number
  fontSizePt: number
  multiline: boolean
  readOnly: boolean
  maxLength: number | undefined
  options: { value: string; label: string }[]
  onValue: string
  initial: FormValue
}

interface RawAnnotation {
  subtype: string
  id: string
  fieldName?: string
  fieldType?: string
  fieldValue?: string | string[]
  rect: number[]
  checkBox?: boolean
  radioButton?: boolean
  pushButton?: boolean
  multiLine?: boolean
  readOnly?: boolean
  maxLen?: number | null
  options?: { exportValue: string; displayValue: string }[]
  exportValue?: string
  buttonValue?: string
  defaultAppearanceData?: { fontSize?: number }
  hidden?: boolean
}

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function toWidget(raw: RawAnnotation, toViewportRect: (rect: number[]) => number[]): Widget | null {
  if (raw.subtype !== 'Widget' || !raw.fieldName || raw.hidden || raw.pushButton) return null
  let kind: WidgetKind
  if (raw.fieldType === 'Tx') kind = 'text'
  else if (raw.fieldType === 'Ch') kind = 'dropdown'
  else if (raw.fieldType === 'Btn' && raw.checkBox) kind = 'checkbox'
  else if (raw.fieldType === 'Btn' && raw.radioButton) kind = 'radio'
  else return null

  const [x1, y1, x2, y2] = toViewportRect(raw.rect) as [number, number, number, number]
  const heightPt = Math.abs(y2 - y1)
  const value = firstValue(raw.fieldValue)
  const declaredSize = raw.defaultAppearanceData?.fontSize ?? 0
  return {
    id: raw.id,
    kind,
    name: raw.fieldName,
    xPt: Math.min(x1, x2),
    yPt: Math.min(y1, y2),
    widthPt: Math.abs(x2 - x1),
    heightPt,
    fontSizePt: declaredSize > 0 ? declaredSize : Math.min(12, heightPt * 0.7),
    multiline: raw.multiLine === true,
    readOnly: raw.readOnly === true,
    maxLength: raw.maxLen ? raw.maxLen : undefined,
    options: (raw.options ?? []).map((o) => ({ value: o.exportValue, label: o.displayValue })),
    onValue: raw.buttonValue ?? raw.exportValue ?? 'Yes',
    initial: kind === 'checkbox' ? value !== '' && value !== 'Off' : value
  }
}

const field = css`
  position: absolute;
  box-sizing: border-box;
  pointer-events: auto;
  margin: 0;
  padding: 0 2px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: rgba(60, 120, 230, 0.12);
  font-family: Helvetica, Arial, sans-serif;
  color: #171a21;
  resize: none;

  &:hover {
    background: rgba(60, 120, 230, 0.2);
  }

  &:focus {
    outline: none;
    border-color: #2f6fed;
    background: #ffffff;
  }
`

const classes = {
  layer: css`
    position: absolute;
    inset: 0;
    pointer-events: none;
  `,
  field,
  toggle: css`
    position: absolute;
    box-sizing: border-box;
    pointer-events: auto;
    margin: 0;
    accent-color: #2f6fed;
    cursor: pointer;
  `
}

export function useFormWidgets(bytes: Uint8Array, pageIndex: number): Widget[] {
  const [widgets, setWidgets] = useState<Widget[]>([])
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const pdf = await getPdfDocument(bytes)
      const page = await pdf.getPage(pageIndex + 1)
      const viewport = page.getViewport({ scale: 1 })
      const annotations = (await page.getAnnotations({ intent: 'display' })) as RawAnnotation[]
      const next = annotations.flatMap(
        (raw) => toWidget(raw, (rect) => [
            ...viewport.convertToViewportPoint(rect[0], rect[1]),
            ...viewport.convertToViewportPoint(rect[2], rect[3])
          ]) ?? []
      )
      if (!cancelled) setWidgets(next)
    })()
    return () => {
      cancelled = true
    }
  }, [bytes, pageIndex])
  return widgets
}

function WidgetInput({ widget, zoom }: { widget: Widget; zoom: number }) {
  const stored = useEditorStore((state) => state.formValues[widget.name])
  const setFormValue = useEditorStore((state) => state.setFormValue)
  const value = stored ?? widget.initial

  const style = {
    left: ptToPx(widget.xPt, zoom),
    top: ptToPx(widget.yPt, zoom),
    width: ptToPx(widget.widthPt, zoom),
    height: ptToPx(widget.heightPt, zoom),
    fontSize: ptToPx(widget.fontSizePt, zoom)
  }

  if (widget.kind === 'checkbox' || widget.kind === 'radio') {
    const checked = widget.kind === 'checkbox' ? value === true : value === widget.onValue
    return (
      <input
        type={widget.kind}
        className={classes.toggle}
        style={style}
        checked={checked}
        disabled={widget.readOnly}
        aria-label={widget.name}
        onChange={(event) =>
          setFormValue(widget.name, widget.kind === 'checkbox' ? event.target.checked : widget.onValue)
        }
      />
    )
  }

  if (widget.kind === 'dropdown') {
    return (
      <select
        className={classes.field}
        style={style}
        value={typeof value === 'string' ? value : ''}
        disabled={widget.readOnly}
        aria-label={widget.name}
        onChange={(event) => setFormValue(widget.name, event.target.value)}
      >
        <option value="" />
        {widget.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    )
  }

  const text = typeof value === 'string' ? value : ''
  const onChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFormValue(widget.name, event.target.value)
  return widget.multiline ? (
    <textarea
      className={classes.field}
      style={style}
      value={text}
      readOnly={widget.readOnly}
      maxLength={widget.maxLength}
      aria-label={widget.name}
      onChange={onChange}
    />
  ) : (
    <input
      type="text"
      className={classes.field}
      style={style}
      value={text}
      readOnly={widget.readOnly}
      maxLength={widget.maxLength}
      aria-label={widget.name}
      onChange={onChange}
    />
  )
}

interface FormLayerProps {
  pageId: PageId
  bytes: Uint8Array
  pageIndex: number
  zoom: number
}

export function FormLayer({ pageId, bytes, pageIndex, zoom }: FormLayerProps) {
  const widgets = useFormWidgets(bytes, pageIndex)

  useEffect(() => {
    editorStore.getState().setSnapRects(
      pageId,
      widgets.map(({ xPt, yPt, widthPt, heightPt }) => ({ xPt, yPt, widthPt, heightPt }))
    )
  }, [pageId, widgets])

  return (
    <div className={classes.layer}>
      {widgets.map((widget) => (
        <WidgetInput key={widget.id} widget={widget} zoom={zoom} />
      ))}
    </div>
  )
}
