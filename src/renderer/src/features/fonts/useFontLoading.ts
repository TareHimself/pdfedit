import { useEffect, useState } from 'react'
import type { TextStyle } from '@shared/types'
import { usePlatform } from '@/platform/PlatformContext'
import { editorStore, isStyledObject, useEditorStore } from '@/store/editorStore'
import type { FontRequest } from './families'
import { BUNDLED_FONT_FAMILIES, fontRegistry } from './registry'

function requestOf(style: TextStyle): FontRequest {
  return { family: style.fontFamily, bold: style.bold, italic: style.italic }
}

function requestsInUse(): FontRequest[] {
  const { objectsByPageId, toolbarStyle } = editorStore.getState()
  const styles = [toolbarStyle]
  for (const objects of Object.values(objectsByPageId)) {
    for (const object of objects) if (isStyledObject(object)) styles.push(object.style)
  }
  return styles.map(requestOf)
}

export function useFontLoading(): void {
  const platform = usePlatform()

  useEffect(() => {
    fontRegistry.attachPlatform(platform)
    const load = (): void => {
      for (const request of requestsInUse()) void fontRegistry.ensureFace(request)
    }
    for (const family of BUNDLED_FONT_FAMILIES) {
      for (const bold of [false, true]) {
        for (const italic of [false, true]) void fontRegistry.ensureFace({ family, bold, italic })
      }
    }
    load()
    return editorStore.subscribe(load)
  }, [platform])
}

export function useFontFamilies(): string[] {
  const platform = usePlatform()
  const current = useEditorStore((state) => state.toolbarStyle.fontFamily)
  const [families, setFamilies] = useState<string[]>([])

  useEffect(() => {
    fontRegistry.attachPlatform(platform)
    let cancelled = false
    void fontRegistry.listFamilies().then((list) => {
      if (!cancelled) setFamilies(list)
    })
    return () => {
      cancelled = true
    }
  }, [platform])

  return families.includes(current) ? families : [current, ...families]
}
