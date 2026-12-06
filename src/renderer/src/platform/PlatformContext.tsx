import { createContext, useContext, type ReactNode } from 'react'
import { BRIDGE_KEY, type PdfEditBridge } from '@shared/ipc'
import type { Platform } from '@shared/platform'
import { createElectronPlatform } from './electronPlatform'
import { createWebPlatform } from './webPlatform'

const PlatformContext = createContext<Platform | null>(null)

export function createPlatform(): Platform {
  const bridge = (window as unknown as Record<string, PdfEditBridge | undefined>)[BRIDGE_KEY]
  return bridge ? createElectronPlatform(bridge) : createWebPlatform()
}

export function PlatformProvider({ platform, children }: { platform: Platform; children: ReactNode }) {
  return <PlatformContext.Provider value={platform}>{children}</PlatformContext.Provider>
}

export function usePlatform(): Platform {
  const platform = useContext(PlatformContext)
  if (!platform) throw new Error('usePlatform must be used inside PlatformProvider')
  return platform
}
