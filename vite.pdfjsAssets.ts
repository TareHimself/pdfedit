import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

const FOLDERS = ['cmaps', 'standard_fonts']
const URL_PREFIX = '/pdfjs/'

export function pdfjsAssets(): Plugin {
  const pdfjsRoot = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? '').split('?')[0])
        const folder = FOLDERS.find((name) => path.startsWith(`${URL_PREFIX}${name}/`))
        const file = path.slice(`${URL_PREFIX}${folder}/`.length)
        if (!folder || !file || file.includes('..') || file.includes('/')) return next()
        try {
          response.setHeader('Content-Type', 'application/octet-stream')
          response.end(readFileSync(join(pdfjsRoot, folder, file)))
        } catch {
          next()
        }
      })
    },
    generateBundle() {
      for (const folder of FOLDERS) {
        for (const name of readdirSync(join(pdfjsRoot, folder))) {
          this.emitFile({
            type: 'asset',
            fileName: `pdfjs/${folder}/${name}`,
            source: readFileSync(join(pdfjsRoot, folder, name))
          })
        }
      }
    }
  }
}
