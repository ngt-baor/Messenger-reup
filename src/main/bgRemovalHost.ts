import { BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import type { BgRemovalResult } from '../shared/ipcContracts';
import { IPC_CHANNELS } from '../shared/ipcContracts';

const IDLE_CLOSE_MS = 120_000;

let workerWindow: BrowserWindow | null = null;
let readyPromise: Promise<BrowserWindow> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let reqCounter = 0;

interface PendingRequest {
  resolve: (value: BgRemovalResult & { cached?: boolean }) => void;
  sender?: Electron.WebContents;
}

const pendingRequests = new Map<number, PendingRequest>();

function armIdleClose(): void {
  if (idleTimer !== null) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (workerWindow && !workerWindow.isDestroyed()) {
      workerWindow.close();
    }
    workerWindow = null;
    readyPromise = null;
  }, IDLE_CLOSE_MS);
  idleTimer.unref?.();
}

function getOrCreateWorkerWindow(): Promise<BrowserWindow> {
  if (workerWindow && !workerWindow.isDestroyed()) {
    armIdleClose();
    return Promise.resolve(workerWindow);
  }
  if (readyPromise) return readyPromise;

  readyPromise = new Promise<BrowserWindow>((resolve, reject) => {
    const win = new BrowserWindow({
      show: false,
      width: 400,
      height: 400,
      webPreferences: {
        preload: path.join(__dirname, '../preload/bgWorkerPreload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    win.once('closed', () => {
      workerWindow = null;
      readyPromise = null;
      for (const [, pending] of pendingRequests) {
        pending.resolve({ ok: false, code: 'cancelled', message: 'Background worker closed' });
      }
      pendingRequests.clear();
    });

    win.webContents.once('did-finish-load', () => {
      workerWindow = win;
      readyPromise = null;
      armIdleClose();
      resolve(win);
    });

    win.webContents.once('did-fail-load', (_ev, _code, desc) => {
      readyPromise = null;
      win.destroy();
      reject(new Error(`Failed to load AI worker: ${desc}`));
    });

    void win.loadFile(path.join(__dirname, '../ux-revamp/offscreen.html'));
  });

  return readyPromise;
}

export function registerBgRemovalWorkerIpc(): void {
  ipcMain.on(
    IPC_CHANNELS.BG_WORKER_EVENT,
    (_event, payload: { id: number; type: string; [key: string]: unknown }) => {
      armIdleClose();
      const pending = pendingRequests.get(payload.id);
      if (!pending) return;

      if (payload.type === 'progress') {
        if (pending.sender && !pending.sender.isDestroyed()) {
          pending.sender.send(IPC_CHANNELS.EVT_BG_PROGRESS, {
            phase: payload.phase,
            loaded: payload.loaded,
            total: payload.total,
          });
        }
        return;
      }

      pendingRequests.delete(payload.id);
      if (payload.type === 'status') {
        pending.resolve({ ok: true, cached: !!payload.cached });
      } else if (payload.type === 'done') {
        pending.resolve({ ok: true, image: String(payload.image || '') });
      } else if (payload.type === 'error') {
        pending.resolve({
          ok: false,
          code: String(payload.code || 'failed'),
          message: String(payload.message || 'Background removal failed'),
        });
      }
    },
  );
}

export async function queryBgRemovalStatus(): Promise<{ cached: boolean }> {
  try {
    const win = await getOrCreateWorkerWindow();
    const id = ++reqCounter;
    const res = await new Promise<BgRemovalResult & { cached?: boolean }>((resolve) => {
      pendingRequests.set(id, { resolve });
      win.webContents.send(IPC_CHANNELS.BG_WORKER_REQUEST, { id, op: 'status' });
    });
    return { cached: !!res.cached };
  } catch {
    return { cached: false };
  }
}

export async function runBgRemoval(
  imageBase64: string,
  download: boolean,
  sender?: Electron.WebContents,
): Promise<BgRemovalResult> {
  try {
    const win = await getOrCreateWorkerWindow();
    const id = ++reqCounter;
    return await new Promise<BgRemovalResult>((resolve) => {
      pendingRequests.set(id, { resolve, sender });
      win.webContents.send(IPC_CHANNELS.BG_WORKER_REQUEST, {
        id,
        op: 'remove',
        image: imageBase64,
        download,
      });
    });
  } catch (err) {
    return {
      ok: false,
      code: 'failed',
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export function destroyBgRemovalWorker(): void {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (workerWindow && !workerWindow.isDestroyed()) {
    workerWindow.destroy();
  }
  workerWindow = null;
  readyPromise = null;
}
