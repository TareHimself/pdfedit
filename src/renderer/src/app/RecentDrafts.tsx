import { css } from '@linaria/core'
import { ActionIcon, Button, Group, Modal, Text } from '@mantine/core'
import { IconTrash } from '@tabler/icons-react'
import { useEffect, useState, type CSSProperties } from 'react'
import type { DraftSummary } from '@shared/drafts'
import { splitDrafts } from '@/features/drafts/draftOrder'
import { DraftThumbnail } from '@/features/drafts/DraftThumbnail'
import { formatEditedTime, formatRelativeTime } from '@/features/drafts/relativeTime'
import { formatSourceLine } from '@/features/drafts/sourceLine'

const REFRESH_MS = 30_000
const dangerStyle = { '--button-color': 'var(--app-danger)' } as CSSProperties

const classes = {
  list: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
  `,
  heading: css`
    display: flex;
    flex-direction: column;
    gap: 6px;
  `,
  latest: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 24px;
    padding: 20px;
    background: var(--app-panel);
    border: 1px solid var(--app-line);
    border-radius: 16px;
  `,
  latestText: css`
    flex: 1 1 300px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  `,
  actions: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  `,
  row: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
    padding: 10px 12px 10px 14px;
    background: var(--app-panel);
    border: 1px solid var(--app-line);
    border-radius: 12px;
  `,
  rowText: css`
    flex: 1 1 260px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  `,
  rowActions: css`
    display: flex;
    align-items: center;
    gap: 4px;
  `
}

export interface RecentDraftsProps {
  drafts: DraftSummary[]
  onResume(draft: DraftSummary): void
  onDiscard(draft: DraftSummary): Promise<void>
}

export function RecentDrafts({ drafts, onResume, onDiscard }: RecentDraftsProps) {
  const [now, setNow] = useState(Date.now)
  const [discarding, setDiscarding] = useState<DraftSummary | null>(null)
  const { latest, earlier } = splitDrafts(drafts)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  const confirmDiscard = async (): Promise<void> => {
    if (!discarding) return
    const doomed = discarding
    setDiscarding(null)
    await onDiscard(doomed)
  }

  return (
    <>
      <div className={classes.heading}>
        <Text component="h1" fz={22} fw={600} m={0}>
          Pick up where you left off
        </Text>
        <Text size="sm" c="dimmed">
          Unsaved work is kept on this device until you save or discard it.
        </Text>
      </div>

      {latest && (
        <section className={classes.latest} aria-label="Most recent draft" data-testid="latest-draft">
          <DraftThumbnail draft={latest} width={112} height={145} radius={6} />
          <div className={classes.latestText}>
            <Text size="xs" fw={600} style={{ color: 'var(--app-accent-text)' }}>
              Most recent
            </Text>
            <Text fz={18} fw={600} truncate>
              {latest.name}
            </Text>
            <Text size="sm" c="dimmed">
              {formatEditedTime(latest.updatedAt, now)}
            </Text>
            <Text size="sm" c="dimmed">
              {formatSourceLine(latest.source)}
            </Text>
            {latest.originalChanged && (
              <Text size="sm" c="dimmed">
                The original file has changed since this draft was made.
              </Text>
            )}
          </div>
          <div className={classes.actions}>
            <Button h={44} px={22} onClick={() => onResume(latest)} aria-label={`Resume ${latest.name}`}>
              Resume
            </Button>
            <Button
              h={44}
              variant="default"
              style={dangerStyle}
              onClick={() => setDiscarding(latest)}
              aria-label={`Discard draft of ${latest.name}`}
            >
              Discard
            </Button>
          </div>
        </section>
      )}

      {earlier.length > 0 && (
        <section className={classes.list} aria-label="Earlier drafts">
          <Text component="h2" size="xs" fw={600} c="dimmed" m={0}>
            Earlier
          </Text>
          {earlier.map((draft) => (
            <div key={draft.id} className={classes.row} data-testid="earlier-draft">
              <DraftThumbnail draft={draft} width={40} height={52} radius={4} />
              <div className={classes.rowText}>
                <Text size="sm" fw={600} truncate>
                  {draft.name}
                </Text>
                <Text size="xs" c="dimmed">
                  {formatSourceLine(draft.source)}
                  {draft.originalChanged ? ' · original file changed' : ''}
                </Text>
              </div>
              <Text size="sm" c="dimmed">
                {formatRelativeTime(draft.updatedAt, now)}
              </Text>
              <div className={classes.rowActions}>
                <Button h={44} variant="default" onClick={() => onResume(draft)} aria-label={`Resume ${draft.name}`}>
                  Resume
                </Button>
                <ActionIcon
                  size={44}
                  variant="subtle"
                  color="gray"
                  aria-label={`Discard draft of ${draft.name}`}
                  onClick={() => setDiscarding(draft)}
                >
                  <IconTrash size={16} stroke={1.8} />
                </ActionIcon>
              </div>
            </div>
          ))}
        </section>
      )}

      <Modal opened={discarding !== null} onClose={() => setDiscarding(null)} title="Discard this draft?" radius="lg" centered>
        <Text size="sm" mb="md">
          The unsaved changes to {discarding?.name} will be deleted. This cannot be undone.
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setDiscarding(null)}>
            Keep draft
          </Button>
          <Button color="red" onClick={() => void confirmDiscard()}>
            Discard draft
          </Button>
        </Group>
      </Modal>
    </>
  )
}
