import type { DraftSummary } from '@shared/drafts'

export function splitDrafts(drafts: DraftSummary[]): { latest: DraftSummary | null; earlier: DraftSummary[] } {
  const [latest = null, ...earlier] = [...drafts].sort((a, b) => b.updatedAt - a.updatedAt)
  return { latest, earlier }
}
