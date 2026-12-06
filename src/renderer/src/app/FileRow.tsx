import { ActionIcon, Button, Menu, Text, Tooltip } from '@mantine/core'
import {
  IconArrowBackUp,
  IconArrowLeft,
  IconArrowForwardUp,
  IconChevronDown,
  IconDownload,
  IconEye,
  IconPrinter
} from '@tabler/icons-react'
import { SettingsMenu } from '@/features/settings/SettingsMenu'
import { selectCanRedo, selectCanUndo, useEditorStore } from '@/store/editorStore'
import type { FileActions } from './useFileActions'
import { classes } from './TopBar.styles'

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

export function FileRow({ actions }: { actions: FileActions }) {
  const file = useEditorStore((state) => state.file)
  const isDirty = useEditorStore((state) => state.isDirty)
  const zoom = useEditorStore((state) => state.zoom)
  const canUndo = useEditorStore(selectCanUndo)
  const canRedo = useEditorStore(selectCanRedo)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)
  const setZoom = useEditorStore((state) => state.setZoom)
  const isPreview = useEditorStore((state) => state.isPreview)
  const setPreview = useEditorStore((state) => state.setPreview)

  return (
    <div className={classes.row}>
      <Tooltip label="Back to start">
        <ActionIcon
          variant="subtle"
          color="gray"
          size="lg"
          radius="md"
          aria-label="Back to start"
          onClick={() => void actions.goBack()}
        >
          <IconArrowLeft size={18} stroke={1.8} />
        </ActionIcon>
      </Tooltip>
      <div className={classes.fileInfo}>
        <Text fw={600} size="sm" truncate>
          {file?.name}
        </Text>
        <Text c="dimmed" size="xs">
          {isDirty ? 'Edited, not saved yet' : 'No unsaved changes'}
        </Text>
      </div>
      <div className={classes.group}>
        <Tooltip label="Undo">
          <ActionIcon variant="subtle" color="gray" size="lg" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <IconArrowBackUp size={18} stroke={1.8} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Redo">
          <ActionIcon variant="subtle" color="gray" size="lg" aria-label="Redo" disabled={!canRedo} onClick={redo}>
            <IconArrowForwardUp size={18} stroke={1.8} />
          </ActionIcon>
        </Tooltip>
        <Menu position="bottom-end">
          <Menu.Target>
            <Button
              variant="default"
              aria-label={`Zoom, ${Math.round(zoom * 100)} percent`}
              rightSection={<IconChevronDown size={14} />}
            >
              {Math.round(zoom * 100)}%
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {ZOOM_PRESETS.map((preset) => (
              <Menu.Item key={preset} onClick={() => setZoom(preset)}>
                {Math.round(preset * 100)}%
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
        <Tooltip label="Preview (Ctrl+Shift+P)">
          <Button
            variant={isPreview ? 'light' : 'default'}
            aria-pressed={isPreview}
            leftSection={<IconEye size={18} stroke={1.8} />}
            onClick={() => setPreview(!isPreview)}
          >
            Preview
          </Button>
        </Tooltip>
        <Tooltip
          label={
            <span className={classes.shortcutTip}>
              Print
              <kbd className={classes.shortcutKey}>Ctrl+P</kbd>
            </span>
          }
        >
          <ActionIcon
            variant={actions.printing ? 'light' : 'subtle'}
            color={actions.printing ? undefined : 'gray'}
            size="lg"
            radius="md"
            aria-label="Print"
            disabled={actions.printing !== null}
            onClick={() => void actions.print()}
          >
            <IconPrinter size={18} stroke={1.8} />
          </ActionIcon>
        </Tooltip>
        <SettingsMenu />
        <Button
          leftSection={<IconDownload size={16} stroke={2} />}
          loading={actions.saving}
          onClick={() => void actions.save()}
        >
          Save
        </Button>
      </div>
    </div>
  )
}
