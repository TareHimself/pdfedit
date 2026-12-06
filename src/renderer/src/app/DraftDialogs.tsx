import { Button, Group, Modal, Text } from '@mantine/core'
import type { FileActions } from './useFileActions'

export function DraftDialogs({ actions }: { actions: FileActions }) {
  const { prompt } = actions

  if (prompt?.kind === 'open-or-resume') {
    return (
      <Modal opened onClose={actions.dismissPrompt} title="Unsaved draft found" centered>
        <Text size="sm" mb="md">
          {prompt.draft.name} has a draft with unsaved changes. Resume the draft, or open the saved file and discard the
          draft.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => void actions.openSavedInstead()}>
            Open saved file
          </Button>
          <Button onClick={() => void actions.resumeDraft(prompt.draft)}>Resume draft</Button>
        </Group>
      </Modal>
    )
  }

  if (prompt?.kind === 'resume-changed') {
    return (
      <Modal opened onClose={actions.dismissPrompt} title="The original file changed" centered>
        <Text size="sm" mb="md">
          {prompt.draft.name} was changed on disk after this draft was made. Resuming restores the draft&apos;s own copy
          of the file. Saving asks where to save the file.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={actions.dismissPrompt}>
            Cancel
          </Button>
          <Button onClick={() => void actions.resumeDraft(prompt.draft, true)}>Resume anyway</Button>
        </Group>
      </Modal>
    )
  }

  return null
}
