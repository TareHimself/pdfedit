import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

const FONTS_DIR = resolve(import.meta.dirname, 'src/renderer/src/features/fonts/files')
const LICENSES = ['OFL-Inter.txt', 'OFL-NotoSans.txt']

export function fontLicenses(): Plugin {
  return {
    name: 'font-licenses',
    generateBundle() {
      for (const name of LICENSES) {
        this.emitFile({ type: 'asset', fileName: `licenses/${name}`, source: readFileSync(resolve(FONTS_DIR, name)) })
      }
    }
  }
}
