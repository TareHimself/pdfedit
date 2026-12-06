import { css } from '@linaria/core'

export const classes = {
  stack: css`
    display: flex;
    flex-direction: column;
    gap: 18px;
  `,
  toolbar: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  `,
  spacer: css`
    flex: 1;
  `,
  grid: css`
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    padding: 16px;
    max-height: 50vh;
    overflow-y: auto;
    background: var(--app-bg);
    border: 1px solid var(--app-line);
    border-radius: 12px;
  `,
  cell: css`
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    min-width: 0;
  `,
  tile: css`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 250px;
    padding: 8px;
    box-sizing: border-box;
    border: 0;
    border-radius: 10px;
    background: transparent;
    cursor: pointer;

    &[aria-pressed='true'] {
      outline: 2px solid var(--mantine-primary-color-filled);
    }

    &:focus-visible {
      outline: 2px solid var(--mantine-primary-color-filled);
      outline-offset: 2px;
    }
  `,
  previewHolder: css`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
  `,
  preview: css`
    max-width: 100%;
    max-height: 100%;
    background: #ffffff;
    border-radius: 4px;
    box-shadow: 0 0 0 1px #c9ced8;
  `,
  placeholder: css`
    width: 160px;
    height: 208px;
    background: #ffffff;
    opacity: 0.6;
    border-radius: 4px;
    box-shadow: 0 0 0 1px #c9ced8;
  `,
  caption: css`
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 22px;
    max-width: 100%;
  `,
  name: css`
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  tag: css`
    flex: none;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--app-accent-soft);
    color: var(--app-accent-text);
    font-size: 11px;
    font-weight: 500;
  `,
  footer: css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  `
}
