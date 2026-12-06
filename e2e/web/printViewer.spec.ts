import { viewerPrintJourney } from '../support/printJourney'
import { test } from '../support/webTest'

test.use({ channel: 'chromium' })

test('print: Chromium prints the baked PDF through its own viewer', async ({ app }) => {
  await viewerPrintJourney(app)
})
