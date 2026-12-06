import type { OverlayObject, PageId } from '@shared/types'

export function nextFieldName(objectsByPageId: Record<PageId, OverlayObject[]>): string {
  const taken = new Set<string>()
  for (const objects of Object.values(objectsByPageId)) {
    for (const object of objects) {
      if (object.kind === 'field') taken.add(object.name)
    }
  }
  let index = 1
  while (taken.has(`Field${index}`)) index += 1
  return `Field${index}`
}
