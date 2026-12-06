export interface TimerApi {
  setTimeout(callback: () => void, delayMs: number): unknown
  clearTimeout(handle: unknown): void
}

export interface DebouncedTask {
  schedule(): void
  cancel(): void
  isPending(): boolean
  flush(): Promise<void>
}

export function createDebouncedTask(
  run: () => Promise<void> | void,
  delayMs: number,
  timers: TimerApi = globalThis
): DebouncedTask {
  let handle: unknown = null

  const cancel = (): void => {
    if (handle === null) return
    timers.clearTimeout(handle)
    handle = null
  }

  return {
    schedule() {
      cancel()
      handle = timers.setTimeout(() => {
        handle = null
        void Promise.resolve(run()).catch(() => undefined)
      }, delayMs)
    },
    cancel,
    isPending: () => handle !== null,
    async flush() {
      if (handle === null) return
      cancel()
      await run()
    }
  }
}
