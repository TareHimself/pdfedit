import { test } from '@playwright/test'
import { launchDesktop } from '../support/desktopHarness'
import { fallbackPrintJourney, systemPrintJourney } from '../support/printJourney'

test('print: the system viewer prints vector pages without touching the document', async () => {
  const app = await launchDesktop()
  try {
    await systemPrintJourney(app)
  } finally {
    await app.close()
  }
})

test('print: falls back to raster pages when the system viewer cannot load', async () => {
  const app = await launchDesktop()
  try {
    await fallbackPrintJourney(app)
  } finally {
    await app.close()
  }
})
