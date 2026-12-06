import { describe, expect, it } from 'vitest'
import type { DraftSummary } from '@shared/drafts'
import { splitDrafts } from './draftOrder'

const draft = (id: string, updatedAt: number): DraftSummary => ({
  id,
  name: `${id}.pdf`,
  updatedAt,
  handle: null,
  source: { kind: 'blank' },
  thumbnail: null,
  originalChanged: false
})

describe('splitDrafts', () => {
  it('puts the newest draft first and the rest newest first', () => {
    const { latest, earlier } = splitDrafts([draft('b', 20), draft('c', 5), draft('a', 90)])
    expect(latest?.id).toBe('a')
    expect(earlier.map((d) => d.id)).toEqual(['b', 'c'])
  })

  it('has no latest draft when there are none', () => {
    expect(splitDrafts([])).toEqual({ latest: null, earlier: [] })
  })
})
