import { Progress, Text } from '@mantine/core'
import { css } from '@linaria/core'
import type { PrintState } from './useFileActions'

const classes = {
  notice: css`
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 1000;
    box-sizing: border-box;
    width: 320px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    background: var(--app-panel);
    color: var(--mantine-color-text);
    border: 1px solid var(--app-line);
    border-radius: 12px;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.32);
  `
}

export function PrintNotice({ printing }: { printing: PrintState }) {
  const { pageCount, donePages } = printing
  return (
    <div role="status" className={classes.notice}>
      <div>
        <Text fw={600} size="sm">
          {`Preparing ${pageCount} ${pageCount === 1 ? 'page' : 'pages'} to print`}
        </Text>
        <Text c="dimmed" size="xs" mt={3}>
          Your edits are included. Nothing is saved to the file.
        </Text>
      </div>
      <Progress
        aria-hidden="true"
        size={4}
        radius="xl"
        value={pageCount > 0 ? Math.max(4, (donePages / pageCount) * 100) : 0}
      />
    </div>
  )
}
