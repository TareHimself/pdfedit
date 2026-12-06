import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { contentSecurityPolicy } from './vite.contentSecurityPolicy.ts'
import { rendererConfig } from './vite.renderer.ts'

export default defineConfig({
  ...rendererConfig,
  plugins: [...(rendererConfig.plugins ?? []), contentSecurityPolicy()],
  build: {
    ...rendererConfig.build,
    outDir: resolve(import.meta.dirname, 'out/web'),
    emptyOutDir: true
  }
})
