import type { SaveInput } from '@shared/types'
import type { FontBytesLoader } from '@/features/fonts/families'
import { savePdf } from './savePdf'
import { describeError, type FontReply, type SaveWorkerMessage } from './saveWorkerMessages'

function post(message: SaveWorkerMessage, transfer: Transferable[] = []): void {
  self.postMessage(message, { transfer })
}

const loadFontFromPage: FontBytesLoader = (request) =>
  new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = ({ data: reply }: MessageEvent<FontReply>) => {
      port1.close()
      if (reply.kind === 'loaded') resolve(reply.bytes)
      else reject(new Error(reply.message))
    }
    post({ kind: 'font-needed', request, replyTo: port2 }, [port2])
  })

self.onmessage = async ({ data: input }: MessageEvent<SaveInput>) => {
  try {
    const bytes = await savePdf(input, loadFontFromPage)
    post({ kind: 'built', bytes }, [bytes.buffer as ArrayBuffer])
  } catch (error) {
    post({ kind: 'failed', message: describeError(error) })
  }
}
