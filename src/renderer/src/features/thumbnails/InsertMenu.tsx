import { useRef } from 'react'
import { ActionIcon, Menu } from '@mantine/core'
import { IconFile, IconFiles, IconPlus } from '@tabler/icons-react'
import { editorStore } from '@/store/editorStore'
import { goToPage } from '../viewer/viewerStore'
import { INSERT_ACCEPT } from '../insert/incoming'
import { classes } from './Thumbnails.styles'

interface InsertMenuProps {
  afterIndex: number
  onInsertFiles(files: File[], afterIndex: number): void
}

export function InsertMenu({ afterIndex, onInsertFiles }: InsertMenuProps) {
  const filesInput = useRef<HTMLInputElement>(null)

  return (
    <div className={classes.insertRow}>
      <Menu position="right-start" withinPortal radius="md" shadow="md">
        <Menu.Target>
          <ActionIcon
            size="xs"
            radius="xl"
            variant="light"
            aria-label={`Insert page after page ${afterIndex + 1}`}
          >
            <IconPlus size={12} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Insert page</Menu.Label>
          <Menu.Item
            leftSection={<IconFile size={16} />}
            onClick={() => goToPage(editorStore.getState().insertBlankPage(afterIndex))}
          >
            Blank page
          </Menu.Item>
          <Menu.Item leftSection={<IconFiles size={16} />} onClick={() => filesInput.current?.click()}>
            Pages from files
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <input
        ref={filesInput}
        type="file"
        accept={INSERT_ACCEPT}
        multiple
        hidden
        data-testid="insert-files-input"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          event.target.value = ''
          if (files.length > 0) onInsertFiles(files, afterIndex)
        }}
      />
    </div>
  )
}
