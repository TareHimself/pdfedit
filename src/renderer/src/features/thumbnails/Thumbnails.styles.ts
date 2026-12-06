import { css } from '@linaria/core'

const frame = css`
  position: relative;
  overflow: hidden;
  background: #ffffff;
  border-radius: 6px;
  box-shadow: 0 0 0 1px var(--app-line);
`

const deleteButton = css`
  position: absolute;
  top: 4px;
  right: 4px;
  opacity: 0;

  &:focus-visible {
    opacity: 1;
  }
`

const item = css`
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  touch-action: none;
  outline: none;

  &[data-dragging] {
    position: relative;
    z-index: 2;
    opacity: 0.85;
  }

  &:hover .${frame} {
    box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.45);
  }

  &[data-current] .${frame} {
    box-shadow: 0 0 0 2px #2f6fed;
  }

  &:focus-visible .${frame} {
    box-shadow: 0 0 0 2px #2f6fed;
  }

  &:hover .${deleteButton} {
    opacity: 1;
  }

  &[data-selected] .${frame} {
    box-shadow: 0 0 0 2px #2f6fed;
    background: #e8efff;
  }
`

const insertRow = css`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  opacity: 0.35;

  &:hover,
  &:focus-within {
    opacity: 1;
  }

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--app-line);
  }

  & > button {
    margin: 0 6px;
  }
`

const panel = css`
  min-height: 100%;
  display: flex;
  flex-direction: column;
  padding-top: 8px;

  &[data-drop-target] {
    background: rgba(47, 111, 237, 0.08);
  }
`

export const classes = { panel, item, frame, delete: deleteButton, insertRow }
