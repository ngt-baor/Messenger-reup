import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipcContracts';

contextBridge.exposeInMainWorld('bgWorkerBridge', {
  onRequest: (cb: (req: { id: number; op: 'status' | 'remove'; image?: string; download?: boolean }) => void) => {
    const handler = (
      _ev: Electron.IpcRendererEvent,
      req: { id: number; op: 'status' | 'remove'; image?: string; download?: boolean },
    ) => cb(req);
    ipcRenderer.on(IPC_CHANNELS.BG_WORKER_REQUEST, handler);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.BG_WORKER_REQUEST, handler);
  },
  sendEvent: (payload: Record<string, unknown>) => {
    ipcRenderer.send(IPC_CHANNELS.BG_WORKER_EVENT, payload);
  },
});
