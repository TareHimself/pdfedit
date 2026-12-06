import type { ReactNode } from 'react'
import { ThemeSection } from './ThemeSection'

export interface SettingsSection {
  id: string
  title: string
  render(): ReactNode
}

export const SETTINGS_SECTIONS: SettingsSection[] = [{ id: 'theme', title: 'Theme', render: () => <ThemeSection /> }]
