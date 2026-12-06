import { describe, expect, it, vi } from 'vitest'
import type { PrintProgress } from '@shared/platform'
import { PrintRouteUnavailable } from './printDialogHook'
import { printWithFallback } from './printWithFallback'

const progress: PrintProgress = { onPage: () => undefined, onDialogOpen: () => undefined }
const pdf = new Uint8Array([1, 2, 3])

describe('printWithFallback', () => {
  it('uses only the vector route when it succeeds', async () => {
    const vector = vi.fn().mockResolvedValue(undefined)
    const raster = vi.fn().mockResolvedValue(undefined)
    await printWithFallback({ vector, raster }, pdf, progress)
    expect(vector).toHaveBeenCalledWith(pdf, progress)
    expect(raster).not.toHaveBeenCalled()
  })

  it('falls back to raster when the vector route is unavailable', async () => {
    const vector = vi.fn().mockRejectedValue(new PrintRouteUnavailable())
    const raster = vi.fn().mockResolvedValue(undefined)
    await printWithFallback({ vector, raster }, pdf, progress)
    expect(raster).toHaveBeenCalledWith(pdf, progress)
  })

  it('does not hide other failures behind the raster route', async () => {
    const vector = vi.fn().mockRejectedValue(new Error('boom'))
    const raster = vi.fn().mockResolvedValue(undefined)
    await expect(printWithFallback({ vector, raster }, pdf, progress)).rejects.toThrow('boom')
    expect(raster).not.toHaveBeenCalled()
  })
})
