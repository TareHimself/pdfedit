import { contextBridge, ipcRenderer } from 'electron'
import { BRIDGE_KEY, IpcChannel, type BridgeFile, type PdfEditBridge } from '@shared/ipc'

let flushHandler: (() => Promise<void>) | null = null

ipcRenderer.on(IpcChannel.draftsFlushRequest, () => {
  void (flushHandler?.() ?? Promise.resolve())
    .catch(() => undefined)
    .finally(() => ipcRenderer.send(IpcChannel.draftsFlushed))
})

const bridge: PdfEditBridge = {
  openFiles: () => ipcRenderer.invoke(IpcChannel.openFiles),
  saveFile: (bytes, suggestedName, startPath) =>
    ipcRenderer.invoke(IpcChannel.saveFile, bytes, suggestedName, startPath),
  listFonts: () => ipcRenderer.invoke(IpcChannel.listFonts),
  loadFont: (fontId) => ipcRenderer.invoke(IpcChannel.loadFont, fontId),
  printPdf: (bytes) => ipcRenderer.invoke(IpcChannel.printPdf, bytes),
  onOpenRequest: (handler) => {
    ipcRenderer.on(IpcChannel.openRequest, (_event, file: BridgeFile) => handler(file))
    ipcRenderer.send(IpcChannel.openRequestReady)
  },
  drafts: {
    list: () => ipcRenderer.invoke(IpcChannel.draftsList),
    write: (draft) => ipcRenderer.invoke(IpcChannel.draftsWrite, draft),
    read: (id) => ipcRenderer.invoke(IpcChannel.draftsRead, id),
    delete: (id) => ipcRenderer.invoke(IpcChannel.draftsDelete, id),
    onFlushRequest: (handler) => {
      flushHandler = handler
    }
  }
}

contextBridge.exposeInMainWorld(BRIDGE_KEY, bridge)
