import { useState } from 'react'
import { Button, Group, Modal, Text } from '@mantine/core'
import { IconFlipHorizontal, IconFlipVertical, IconRotate2, IconRotateClockwise2 } from '@tabler/icons-react'
import {
  flipHorizontally,
  flipVertically,
  isChanged,
  ORIGINAL,
  orientationLabel,
  rotate,
  type Orientation
} from './orientation'
import type { ImportReviewRequest } from './useImportReview'
import { TilePreview } from './TilePreview'
import { classes } from './ImportReview.styles'

function plural(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`
}

function ReviewBody({ request }: { request: ImportReviewRequest }) {
  const { tiles } = request
  const [orientations, setOrientations] = useState<Orientation[]>(() => tiles.map(() => ORIGINAL))
  const [selected, setSelected] = useState<Set<number>>(() => new Set(tiles.length > 0 ? [0] : []))

  const apply = (change: (orientation: Orientation) => Orientation): void =>
    setOrientations((current) => current.map((orientation, index) => (selected.has(index) ? change(orientation) : orientation)))

  const toggle = (index: number): void =>
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(index)) next.add(index)
      return next
    })

  const nothingSelected = selected.size === 0

  return (
    <div className={classes.stack}>
      <div className={classes.toolbar} role="toolbar" aria-label="Selected pages">
        <Button h={44} variant="default" disabled={nothingSelected} leftSection={<IconRotate2 size={16} />} onClick={() => apply((o) => rotate(o, -1))}>
          Rotate left
        </Button>
        <Button h={44} variant="default" disabled={nothingSelected} leftSection={<IconRotateClockwise2 size={16} />} onClick={() => apply((o) => rotate(o, 1))}>
          Rotate right
        </Button>
        <Button h={44} variant="default" disabled={nothingSelected} leftSection={<IconFlipHorizontal size={16} />} onClick={() => apply(flipHorizontally)}>
          Flip horizontally
        </Button>
        <Button h={44} variant="default" disabled={nothingSelected} leftSection={<IconFlipVertical size={16} />} onClick={() => apply(flipVertically)}>
          Flip vertically
        </Button>
        <span className={classes.spacer} />
        <Text size="xs" c="dimmed">{`${selected.size} of ${tiles.length} selected`}</Text>
        <Button h={44} variant="subtle" color="gray" onClick={() => setSelected(new Set(tiles.keys()))}>
          Select all
        </Button>
      </div>

      <div className={classes.grid} data-testid="import-review-grid">
        {tiles.map((tile, index) => {
          const label = orientationLabel(orientations[index]!)
          return (
            <div key={tile.key} className={classes.cell}>
              <button
                type="button"
                className={classes.tile}
                aria-pressed={selected.has(index)}
                aria-label={label ? `${tile.label}, ${label.toLowerCase()}` : tile.label}
                onClick={() => toggle(index)}
              >
                <TilePreview tile={tile} orientation={orientations[index]!} />
              </button>
              <div className={classes.caption}>
                <span className={classes.name} title={tile.label}>{tile.label}</span>
                {label && <span className={classes.tag}>{label}</span>}
              </div>
            </div>
          )
        })}
      </div>

      <div className={classes.footer}>
        <Button
          h={44}
          variant="subtle"
          color="gray"
          disabled={!orientations.some(isChanged)}
          onClick={() => setOrientations(tiles.map(() => ORIGINAL))}
        >
          Reset all
        </Button>
        <Group gap="sm" wrap="nowrap">
          <Button h={44} variant="default" onClick={() => request.settle(null)}>
            Cancel
          </Button>
          <Button h={44} data-autofocus onClick={() => request.settle(orientations)}>
            {`Add ${plural(tiles.length, 'page')}`}
          </Button>
        </Group>
      </div>
    </div>
  )
}

export function ImportReviewDialog({ request }: { request: ImportReviewRequest | null }) {
  return (
    <Modal
      opened={request !== null}
      onClose={() => request?.settle(null)}
      title="Check your pages"
      radius="lg"
      size={920}
      withCloseButton={false}
      styles={{ title: { fontSize: 18, fontWeight: 600 } }}
      centered
    >
      {request && <ReviewBody request={request} />}
    </Modal>
  )
}
