import { useEffect, useState } from 'react'
import { Button, Checkbox, Stack, Text, Textarea, TextInput, Select } from '@mantine/core'
import { IconTrash } from '@tabler/icons-react'
import type { FormField, FormFieldType, OverlayObject } from '@shared/types'
import { findObject, useEditorStore } from '@/store/editorStore'

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'radio', label: 'Radio' }
]

function useSelectedObjects(): OverlayObject[] {
  const objectsByPageId = useEditorStore((state) => state.objectsByPageId)
  const selectedIds = useEditorStore((state) => state.selectedObjectIds)
  return selectedIds.flatMap((id) => findObject(objectsByPageId, id) ?? [])
}

function DeleteButton({ label, ids }: { label: string; ids: string[] }) {
  const removeObjects = useEditorStore((state) => state.removeObjects)
  return (
    <Button
      color="red"
      variant="light"
      radius="md"
      leftSection={<IconTrash size={16} />}
      onClick={() => removeObjects(ids)}
    >
      {label}
    </Button>
  )
}

function FieldProperties({ field }: { field: FormField }) {
  const updateObject = useEditorStore((state) => state.updateObject)
  const [name, setName] = useState(field.name)
  const [options, setOptions] = useState(field.options.join('\n'))

  useEffect(() => setName(field.name), [field.id, field.name])
  useEffect(() => setOptions(field.options.join('\n')), [field.id, field.options])

  const commitName = (): void => {
    const trimmed = name.trim()
    if (trimmed === '') setName(field.name)
    else if (trimmed !== field.name) updateObject(field.id, { name: trimmed })
  }

  const commitOptions = (): void => {
    const next = options
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
    if (next.join('\n') !== field.options.join('\n')) updateObject(field.id, { options: next })
  }

  const hasOptions = field.fieldType === 'dropdown' || field.fieldType === 'radio'

  return (
    <Stack gap="md" aria-label="Form field properties">
      <TextInput
        label="Field name"
        radius="md"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
      <Select
        label="Type"
        radius="md"
        allowDeselect={false}
        data={FIELD_TYPES}
        value={field.fieldType}
        onChange={(value) => value && updateObject(field.id, { fieldType: value as FormFieldType })}
      />
      <Checkbox
        label="Required"
        checked={field.required}
        onChange={(event) => updateObject(field.id, { required: event.currentTarget.checked })}
      />
      {field.fieldType === 'text' && (
        <Checkbox
          label="Multiple lines"
          checked={field.multiline}
          onChange={(event) => updateObject(field.id, { multiline: event.currentTarget.checked })}
        />
      )}
      {hasOptions && (
        <Textarea
          label="Options"
          description="One per line"
          radius="md"
          autosize
          minRows={3}
          value={options}
          onChange={(event) => setOptions(event.currentTarget.value)}
          onBlur={commitOptions}
        />
      )}
      <DeleteButton label="Delete field" ids={[field.id]} />
    </Stack>
  )
}

export function PropertiesPanel(): React.ReactElement | null {
  const selected = useSelectedObjects()

  if (selected.length === 0) {
    return (
      <Text c="dimmed" size="sm">
        Select an object to edit its properties.
      </Text>
    )
  }
  if (selected.length > 1) {
    return (
      <Stack gap="md">
        <Text fw={600} size="sm">
          {selected.length} objects selected
        </Text>
        <DeleteButton label="Delete selected" ids={selected.map((object) => object.id)} />
      </Stack>
    )
  }

  const [object] = selected
  if (object.kind === 'field') return <FieldProperties field={object} />

  const { widthPt, heightPt } = object.rectPt
  return (
    <Stack gap="md">
      <Text fw={600} size="sm">
        {object.kind === 'image' ? 'Image' : 'Text box'}
      </Text>
      <Text c="dimmed" size="sm">
        {Math.round(widthPt)} x {Math.round(heightPt)} pt
      </Text>
      <DeleteButton label={object.kind === 'image' ? 'Delete image' : 'Delete text box'} ids={[object.id]} />
    </Stack>
  )
}
