import type { DraftAutosaver } from './draftAutosaver'

let active: DraftAutosaver | null = null

export function setActiveAutosaver(autosaver: DraftAutosaver | null): void {
  active = autosaver
}

export async function flushActiveDrafts(): Promise<void> {
  await active?.flush()
}
