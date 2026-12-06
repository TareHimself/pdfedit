import { defineConfig } from '@playwright/test'
import { WEB_PORT } from './e2e/support/webUrl'

const runsWeb = !process.argv.includes('--project=desktop')

export default defineConfig({
  timeout: 180_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  webServer: runsWeb
    ? {
        command: `pnpm exec vite preview --config vite.web.config.ts --port ${WEB_PORT} --strictPort`,
        url: `http://localhost:${WEB_PORT}`,
        reuseExistingServer: false
      }
    : undefined,
  projects: [
    {
      name: 'web',
      testDir: './e2e/web',
      testMatch: '*.spec.ts',
      use: { trace: 'retain-on-failure', browserName: 'chromium', baseURL: `http://localhost:${WEB_PORT}` }
    },
    {
      name: 'desktop',
      testDir: './e2e/desktop',
      testMatch: '*.spec.ts'
    }
  ]
})
