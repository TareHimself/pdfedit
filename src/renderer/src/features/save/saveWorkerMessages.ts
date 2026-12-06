import type { FontRequest } from '@/features/fonts/families'

export type SaveWorkerMessage =
  | { kind: 'font-needed'; request: FontRequest; replyTo: MessagePort }
  | { kind: 'built'; bytes: Uint8Array }
  | { kind: 'failed'; message: string }

export type FontReply = { kind: 'loaded'; bytes: Uint8Array } | { kind: 'failed'; message: string }

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
