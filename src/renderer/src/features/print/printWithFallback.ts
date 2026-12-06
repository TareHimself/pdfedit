import type { PrintProgress } from '@shared/platform'
import { PrintRouteUnavailable } from './printDialogHook'

export type PrintRoute = (pdf: Uint8Array, progress: PrintProgress) => Promise<void>

export async function printWithFallback(
  routes: { vector: PrintRoute; raster: PrintRoute },
  pdf: Uint8Array,
  progress: PrintProgress
): Promise<void> {
  try {
    await routes.vector(pdf, progress)
  } catch (error) {
    if (!(error instanceof PrintRouteUnavailable)) throw error
    await routes.raster(pdf, progress)
  }
}
