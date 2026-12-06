import type { Page } from '@playwright/test'

export interface AppHarness {
  readonly kind: 'web' | 'desktop'
  readonly errors: string[]
  page: Page
  stubOpen(paths: string | string[]): Promise<void>
  stubSave(path: string | null): Promise<void>
  saveCalls(): Promise<number>
  printHtmlToPdf(html: string): Promise<Buffer>
  restart(): Promise<void>
  close(): Promise<void>
}
