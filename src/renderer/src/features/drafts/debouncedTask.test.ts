import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDebouncedTask } from './debouncedTask'

describe('createDebouncedTask', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('runs once after the delay following the last schedule', () => {
    const run = vi.fn()
    const task = createDebouncedTask(run, 2000)
    task.schedule()
    vi.advanceTimersByTime(1500)
    task.schedule()
    vi.advanceTimersByTime(1500)
    expect(run).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(run).toHaveBeenCalledTimes(1)
    expect(task.isPending()).toBe(false)
  })

  it('flush runs a pending task immediately and not again later', async () => {
    const run = vi.fn()
    const task = createDebouncedTask(run, 2000)
    task.schedule()
    await task.flush()
    expect(run).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('flush does nothing when nothing is pending', async () => {
    const run = vi.fn()
    await createDebouncedTask(run, 2000).flush()
    expect(run).not.toHaveBeenCalled()
  })

  it('cancel drops the pending run', () => {
    const run = vi.fn()
    const task = createDebouncedTask(run, 2000)
    task.schedule()
    task.cancel()
    vi.advanceTimersByTime(5000)
    expect(run).not.toHaveBeenCalled()
  })

  it('survives a failing run', async () => {
    const task = createDebouncedTask(() => Promise.reject(new Error('boom')), 100)
    task.schedule()
    await vi.advanceTimersByTimeAsync(200)
    expect(task.isPending()).toBe(false)
  })
})
