import { css } from '@linaria/core'

export const FRAME_GAP_PX = 8
export const MARKER_GAP_PX = 5
export const MARKER_TAG_HEIGHT_PX = 18
export const MARKER_TAG_OFFSET_PX = 4

const frame = css`
  position: absolute;
  inset: -${FRAME_GAP_PX}px;
  box-sizing: border-box;
  border: 1.5px solid transparent;
  border-radius: 4px;
  pointer-events: none;
`

const object = css`
  position: absolute;
  box-sizing: border-box;
  touch-action: none;

  &:hover > .${frame} {
    border-color: rgba(36, 87, 214, 0.45);
  }
`

const selected = css`
  & > .${frame} {
    border-color: #2457d6;
  }
`

export const classes = {
  layer: css`
    position: absolute;
    inset: 0;
    overflow: visible;
    user-select: none;
  `,
  object,
  selected,
  frame,
  text: css`
    position: absolute;
    inset: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.2;
    pointer-events: none;
  `,
  editor: css`
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 2px;
    outline: 0;
    background: rgba(255, 255, 255, 0.85);
    resize: none;
    line-height: 1.2;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    overflow: hidden;
    user-select: text;
  `,
  image: css`
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: fill;
    pointer-events: none;
    -webkit-user-drag: none;
  `,
  field: css`
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 4px;
    overflow: hidden;
    border: 1px solid rgba(36, 87, 214, 0.65);
    border-radius: 3px;
    background: rgba(36, 87, 214, 0.08);
    white-space: nowrap;
    pointer-events: none;
  `,
  fieldLabel: css`
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    opacity: 0.55;
  `,
  checkMark: css`
    flex: none;
    border: 1.5px solid #2457d6;
    background: #ffffff;
    border-radius: 3px;
  `,
  radioMark: css`
    flex: none;
    border: 1.5px solid #2457d6;
    background: #ffffff;
    border-radius: 50%;
  `,
  caret: css`
    flex: none;
    width: 0;
    height: 0;
    border-left: 4px solid transparent;
    border-right: 4px solid transparent;
    border-top: 5px solid #2457d6;
  `,
  tab: css`
    position: absolute;
    display: flex;
    align-items: center;
    height: 32px;
    border-radius: 8px;
    background: #171a21;
    color: #ffffff;
    pointer-events: auto;
    user-select: none;
  `,
  tabButton: css`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &:hover {
      background: rgba(255, 255, 255, 0.14);
    }
  `,
  tabGrip: css`
    cursor: move;
  `,
  tabLabel: css`
    padding: 0 6px 0 2px;
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
  `,
  moveStrip: css`
    position: absolute;
    pointer-events: auto;
    cursor: move;
  `,
  handle: css`
    pointer-events: auto;
    position: absolute;
    width: 10px;
    height: 10px;
    box-sizing: border-box;
    transform: translate(-50%, -50%);
    border: 1.5px solid #2457d6;
    border-radius: 3px;
    background: #ffffff;
  `,
  guide: css`
    position: absolute;
    background: #e0307a;
    pointer-events: none;
  `,
  rubber: css`
    position: absolute;
    box-sizing: border-box;
    border: 1px dashed #2457d6;
    border-radius: 2px;
    background: rgba(36, 87, 214, 0.08);
    pointer-events: none;
  `,
  marker: css`
    position: absolute;
    inset: -${MARKER_GAP_PX}px;
    box-sizing: border-box;
    border: 1px dashed #7f9be6;
    border-radius: 4px;
    pointer-events: none;
  `,
  markerTag: css`
    position: absolute;
    left: -${MARKER_GAP_PX}px;
    padding: 2px 6px;
    border-radius: 4px;
    background: #e6ecfc;
    color: #1d45ab;
    font-size: 10px;
    font-weight: 600;
    line-height: 14px;
    white-space: nowrap;
    pointer-events: none;
    user-select: none;
  `,
  previewInput: css`
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0 4px;
    border: 1px solid #8a8f99;
    border-radius: 2px;
    background: transparent;
    resize: none;
    pointer-events: auto;
  `,
  previewToggle: css`
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    accent-color: #2457d6;
    pointer-events: auto;
  `,
  hiddenInput: css`
    display: none;
  `
}
