import { rasterPrintJourney } from '../support/printJourney'
import { test } from '../support/webTest'

test('print: browsers without a PDF viewer print raster pages, Ctrl+P is intercepted, layout is exact', async ({ app }) => {
  await rasterPrintJourney(app)
})
