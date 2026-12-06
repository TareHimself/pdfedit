import { STANDARD_FONT_FAMILIES } from '@shared/fonts'

export interface FontRequest {
  family: string
  bold: boolean
  italic: boolean
}

export type FontBytesLoader = (request: FontRequest) => Promise<Uint8Array>

export const FALLBACK_FAMILY = 'Noto Sans'

export function isStandardFamily(family: string): boolean {
  return (STANDARD_FONT_FAMILIES as readonly string[]).includes(family)
}
