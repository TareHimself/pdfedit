import { css } from '@linaria/core'

export const classes = {
  row: css`
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 12px;
    height: 52px;
    padding: 0 16px;
    background: var(--app-panel);
    border-bottom: 1px solid var(--app-line);
  `,
  fileInfo: css`
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  `,
  group: css`
    display: flex;
    align-items: center;
    gap: 6px;
  `,
  shortcutTip: css`
    display: inline-flex;
    align-items: center;
    gap: 8px;
  `,
  shortcutKey: css`
    padding: 1px 6px;
    border-radius: 5px;
    background: rgba(128, 128, 128, 0.3);
    font: inherit;
    font-size: 11px;
  `,
  divider: css`
    width: 1px;
    height: 28px;
    background: var(--app-line);
  `
}
