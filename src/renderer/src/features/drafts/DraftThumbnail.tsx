import { css } from '@linaria/core'
import { useEffect, useState } from 'react'
import type { DraftSummary } from '@shared/drafts'

const classes = {
  frame: css`
    flex: none;
    box-sizing: border-box;
    overflow: hidden;
    background: #ffffff;
    border: 1px solid var(--app-line);
  `,
  image: css`
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top;
  `,
  placeholder: css`
    display: flex;
    flex-direction: column;
    gap: 6px;
    height: 100%;
    box-sizing: border-box;
    padding: 12%;

    & > span {
      display: block;
      height: 4px;
      border-radius: 2px;
      background: #dfe2e8;
    }

    & > span:first-child {
      width: 60%;
      background: #aab1bd;
    }
  `
}

export function DraftThumbnail({
  draft,
  width,
  height,
  radius
}: {
  draft: DraftSummary
  width: number
  height: number
  radius: number
}) {
  const { thumbnail } = draft
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!thumbnail) {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(new Blob([thumbnail.slice()], { type: 'image/png' }))
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [thumbnail])

  return (
    <div
      className={classes.frame}
      style={{ width, height, borderRadius: radius }}
      data-testid="draft-thumbnail"
      data-has-image={url !== null}
      aria-hidden="true"
    >
      {url ? (
        <img className={classes.image} src={url} alt="" draggable={false} />
      ) : (
        <div className={classes.placeholder}>
          <span />
          <span />
          <span />
          <span style={{ width: '80%' }} />
        </div>
      )}
    </div>
  )
}
