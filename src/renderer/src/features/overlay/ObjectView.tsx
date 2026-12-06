import { useEffect, useRef, type CSSProperties } from 'react'
import { ptToPx } from '@shared/geometry'
import type { FormField, ImageObject, TextBox, TextStyle } from '@shared/types'
import { useEditorStore } from '@/store/editorStore'
import { assetUrl } from './assetUrl'
import { classes } from './OverlayLayer.styles'

export function textCss(style: TextStyle, zoom: number): CSSProperties {
  return {
    fontFamily: `"${style.fontFamily}", sans-serif`,
    fontSize: ptToPx(style.fontSizePt, zoom),
    fontWeight: style.bold ? 700 : 400,
    fontStyle: style.italic ? 'italic' : 'normal',
    color: style.colorHex
  }
}

export function TextBoxView({ object, zoom }: { object: TextBox; zoom: number }) {
  return (
    <div className={classes.text} style={textCss(object.style, zoom)}>
      {object.text}
    </div>
  )
}

export function TextEditor({
  style,
  zoom,
  initialText,
  initialCaret,
  onChange,
  onCommit
}: {
  style: TextStyle
  zoom: number
  initialText: string
  initialCaret: number | null
  onChange(text: string): void
  onCommit(text: string): void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const done = useRef(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    element.focus()
    const caret = initialCaret ?? element.value.length
    element.setSelectionRange(caret, caret)
  }, [initialCaret])

  const finish = (): void => {
    if (done.current) return
    done.current = true
    onCommit(ref.current?.value ?? '')
  }

  return (
    <textarea
      ref={ref}
      className={classes.editor}
      style={textCss(style, zoom)}
      defaultValue={initialText}
      spellCheck={false}
      aria-label="Text box"
      onBlur={finish}
      onInput={(event) => onChange(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing)) {
          event.preventDefault()
          ref.current?.blur()
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
    />
  )
}

export function ImageView({ object }: { object: ImageObject }) {
  const asset = useEditorStore((state) => state.assets[object.assetId])
  if (!asset) return null
  return <img className={classes.image} src={assetUrl(object.assetId, asset)} alt="" draggable={false} />
}

export function FieldView({ object, zoom }: { object: FormField; zoom: number }) {
  const markSize = Math.max(8, ptToPx(object.rectPt.heightPt, zoom) * 0.7)
  const label = (
    <span className={classes.fieldLabel} style={textCss(object.style, zoom)}>
      {object.name}
    </span>
  )
  return (
    <div className={classes.field} data-field-type={object.fieldType}>
      {object.fieldType === 'checkbox' && (
        <span className={classes.checkMark} style={{ width: markSize, height: markSize }} />
      )}
      {object.fieldType === 'radio' && (
        <span className={classes.radioMark} style={{ width: markSize, height: markSize }} />
      )}
      {label}
      {object.fieldType === 'dropdown' && <span className={classes.caret} />}
    </div>
  )
}

export function PreviewFieldInput({ object, zoom }: { object: FormField; zoom: number }) {
  const stored = useEditorStore((state) => state.formValues[object.name])
  const setFormValue = useEditorStore((state) => state.setFormValue)
  const style = textCss(object.style, zoom)
  const radioOption = object.options[0] ?? '1'

  if (object.fieldType === 'checkbox' || object.fieldType === 'radio') {
    const isCheckbox = object.fieldType === 'checkbox'
    return (
      <input
        type={object.fieldType}
        className={classes.previewToggle}
        checked={isCheckbox ? stored === true : stored === radioOption}
        aria-label={object.name}
        onChange={(event) => setFormValue(object.name, isCheckbox ? event.target.checked : radioOption)}
      />
    )
  }

  if (object.fieldType === 'dropdown') {
    return (
      <select
        className={classes.previewInput}
        style={style}
        value={typeof stored === 'string' ? stored : ''}
        aria-label={object.name}
        onChange={(event) => setFormValue(object.name, event.target.value)}
      >
        <option value="" />
        {object.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    )
  }

  const text = typeof stored === 'string' ? stored : ''
  return object.multiline ? (
    <textarea
      className={classes.previewInput}
      style={style}
      value={text}
      aria-label={object.name}
      onChange={(event) => setFormValue(object.name, event.target.value)}
    />
  ) : (
    <input
      type="text"
      className={classes.previewInput}
      style={style}
      value={text}
      aria-label={object.name}
      onChange={(event) => setFormValue(object.name, event.target.value)}
    />
  )
}
