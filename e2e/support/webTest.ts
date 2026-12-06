import { test as base } from '@playwright/test'
import { launchWeb, type WebApp } from './webHarness'

export const test = base.extend<{ app: WebApp }>({
  app: async ({ browser, baseURL }, use) => {
    const app = await launchWeb(browser, baseURL!)
    await use(app)
    await app.close()
  }
})

export { expect } from '@playwright/test'
