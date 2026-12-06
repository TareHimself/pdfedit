import { localStorageColorSchemeManager, type MantineColorScheme } from '@mantine/core'

export const DEFAULT_COLOR_SCHEME: MantineColorScheme = 'dark'

export const colorSchemeManager = localStorageColorSchemeManager({ key: 'pdfedit-color-scheme' })

export function applyInitialColorScheme(): void {
  const chosen = colorSchemeManager.get(DEFAULT_COLOR_SCHEME)
  const resolved =
    chosen === 'auto' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : chosen
  document.documentElement.setAttribute('data-mantine-color-scheme', resolved)
}
