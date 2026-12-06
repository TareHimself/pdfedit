import type { SaveInput } from '@shared/types'
import type { FontBytesLoader, FontRequest } from '@/features/fonts/families'
import { describeError, type FontReply, type SaveWorkerMessage } from './saveWorkerMessages'

async function loadFontReply(loadFontBytes: FontBytesLoader, request: FontRequest): Promise<FontReply> {
  try {
    return { kind: 'loaded', bytes: await loadFontBytes(request) }
  } catch (error) {
    return { kind: 'failed', message: describeError(error) }
  }
}

export async function savePdfInWorker(input: SaveInput, loadFontBytes: FontBytesLoader): Promise<Uint8Array> {
  const worker = new Worker(new URL('./savePdf.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      worker.onerror = (event) => reject(new Error(event.message || 'The save worker could not start.'))
      worker.onmessageerror = () => reject(new Error('The save worker sent an unreadable reply.'))
      worker.onmessage = async ({ data: message }: MessageEvent<SaveWorkerMessage>) => {
        if (message.kind === 'built') resolve(message.bytes)
        else if (message.kind === 'failed') reject(new Error(message.message))
        else message.replyTo.postMessage(await loadFontReply(loadFontBytes, message.request))
      }
      worker.postMessage(input)
    })
  } finally {
    worker.terminate()
  }
}
