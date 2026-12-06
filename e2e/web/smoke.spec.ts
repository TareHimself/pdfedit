import { openEditSaveReopen } from '../support/smokeJourney'
import { test } from '../support/webTest'

test('smoke: open, edit, save and reopen', async ({ app }) => {
  await openEditSaveReopen(app)
})
