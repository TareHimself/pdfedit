import { test } from '@playwright/test'
import { launchDesktop } from '../support/desktopHarness'
import { openEditSaveReopen } from '../support/smokeJourney'

test('smoke: open, edit, save and reopen', async () => {
  const app = await launchDesktop()
  try {
    await openEditSaveReopen(app)
  } finally {
    await app.close()
  }
})
