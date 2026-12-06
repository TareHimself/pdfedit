import { ActionIcon, Button, ColorInput, NumberInput, Select } from '@mantine/core'
import { IconBold, IconForms, IconItalic, IconPhoto, IconPointer, IconTypography } from '@tabler/icons-react'
import type { Icon } from '@tabler/icons-react'
import type { Tool } from '@shared/types'
import { useFontFamilies } from '@/features/fonts'
import { useEditorStore } from '@/store/editorStore'
import { classes } from './TopBar.styles'

const TOOLS: { tool: Tool; label: string; icon: Icon }[] = [
  { tool: 'select', label: 'Select', icon: IconPointer },
  { tool: 'text', label: 'Text', icon: IconTypography },
  { tool: 'field', label: 'Form field', icon: IconForms },
  { tool: 'image', label: 'Image', icon: IconPhoto }
]

export function ToolRow() {
  const activeTool = useEditorStore((state) => state.tool)
  const setTool = useEditorStore((state) => state.setTool)
  const style = useEditorStore((state) => state.toolbarStyle)
  const setToolbarStyle = useEditorStore((state) => state.setToolbarStyle)
  const fontFamilies = useFontFamilies()
  const locked = useEditorStore((state) => state.isPreview)

  return (
    <div className={classes.row}>
      <div className={classes.group}>
        {TOOLS.map(({ tool, label, icon: ToolIcon }) => (
          <Button
            key={tool}
            variant={activeTool === tool ? 'light' : 'subtle'}
            color={activeTool === tool ? 'brand' : 'gray'}
            aria-pressed={activeTool === tool}
            disabled={locked}
            leftSection={<ToolIcon size={18} stroke={1.8} />}
            onClick={() => setTool(tool)}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className={classes.divider} aria-hidden="true" />
      <div className={classes.group}>
        <Select
          aria-label="Font"
          disabled={locked}
          w={168}
          searchable
          allowDeselect={false}
          data={fontFamilies}
          value={style.fontFamily}
          onChange={(value) => value && setToolbarStyle({ fontFamily: value })}
        />
        <NumberInput
          aria-label="Font size"
          disabled={locked}
          w={76}
          min={4}
          max={200}
          allowDecimal={false}
          clampBehavior="strict"
          value={style.fontSizePt}
          onChange={(value) => typeof value === 'number' && setToolbarStyle({ fontSizePt: value })}
        />
        <ActionIcon
          size="lg"
          aria-label="Bold"
          disabled={locked}
          aria-pressed={style.bold}
          variant={style.bold ? 'light' : 'subtle'}
          color={style.bold ? 'brand' : 'gray'}
          onClick={() => setToolbarStyle({ bold: !style.bold })}
        >
          <IconBold size={18} stroke={2} />
        </ActionIcon>
        <ActionIcon
          size="lg"
          aria-label="Italic"
          disabled={locked}
          aria-pressed={style.italic}
          variant={style.italic ? 'light' : 'subtle'}
          color={style.italic ? 'brand' : 'gray'}
          onClick={() => setToolbarStyle({ italic: !style.italic })}
        >
          <IconItalic size={18} stroke={2} />
        </ActionIcon>
        <ColorInput
          aria-label="Text color"
          disabled={locked}
          w={120}
          format="hex"
          withEyeDropper={false}
          value={style.colorHex}
          onChange={(colorHex) => setToolbarStyle({ colorHex })}
        />
      </div>
    </div>
  )
}
