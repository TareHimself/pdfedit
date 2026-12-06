import react from '@vitejs/plugin-react'
import wyw from '@wyw-in-js/vite'
import { resolve } from 'node:path'
import type { UserConfig } from 'vite'
import { fontLicenses } from './vite.fontLicenses.ts'
import { pdfjsAssets } from './vite.pdfjsAssets.ts'

export const rendererConfig: UserConfig = {
  root: resolve(import.meta.dirname, 'src/renderer'),
  base: './',
  plugins: [
    react(),
    wyw({ include: ['**/*.{ts,tsx}'] }),
    pdfjsAssets(),
    fontLicenses()
  ],
  build: { license: { fileName: 'licenses/third-party.md' } },
  resolve: {
    alias: {
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@': resolve(import.meta.dirname, 'src/renderer/src')
    }
  }
}
