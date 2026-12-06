import { useCallback, useEffect, useState } from 'react'
import type { DraftSummary } from '@shared/drafts'
import { usePlatform } from '@/platform/PlatformContext'

export function useDrafts(): { drafts: DraftSummary[] | null; discard(draft: DraftSummary): Promise<void> } {
  const platform = usePlatform()
  const available = platform.capabilities.drafts
  const [drafts, setDrafts] = useState<DraftSummary[] | null>(available ? null : [])

  useEffect(() => {
    if (!available) return
    let cancelled = false
    void platform.drafts.list().then((list) => {
      if (!cancelled) setDrafts(list)
    })
    return () => {
      cancelled = true
    }
  }, [available, platform])

  const discard = useCallback(
    async (draft: DraftSummary) => {
      await platform.drafts.delete(draft.id)
      setDrafts((current) => current?.filter((candidate) => candidate.id !== draft.id) ?? current)
    },
    [platform]
  )

  return { drafts, discard }
}
