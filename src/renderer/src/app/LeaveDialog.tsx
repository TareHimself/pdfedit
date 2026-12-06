import type { CSSProperties } from 'react'
import { Button, Group, Modal, Text } from '@mantine/core'
import { useEditorStore } from '@/store/editorStore'
import type { FileActions } from './useFileActions'

const dangerStyle = { '--button-color': 'var(--app-danger)' } as CSSProperties

export function LeaveDialog({ actions }: { actions: FileActions }) {
  const name = useEditorStore((state) => state.file?.name)

  return (
    <Modal
      opened={actions.leavePrompt}
      onClose={actions.dismissLeavePrompt}
      title="Leave this document?"
      radius="lg"
      size={560}
      styles={{ title: { fontSize: 18, fontWeight: 600 } }}
      centered
    >
      <Text size="sm" c="dimmed" mb="lg">
        {name} has changes that are not saved. In the browser they cannot be recovered once you leave.
      </Text>
      <Group justify="space-between" wrap="wrap">
        <Button h={44} variant="subtle" color="gray" style={dangerStyle} onClick={actions.leaveWithoutSaving}>
          Leave without saving
        </Button>
        <Group gap="sm" wrap="nowrap">
          <Button h={44} variant="default" data-autofocus onClick={actions.dismissLeavePrompt}>
            Keep editing
          </Button>
          <Button h={44} onClick={() => void actions.saveThenLeave()}>Save, then leave</Button>
        </Group>
      </Group>
    </Modal>
  )
}
