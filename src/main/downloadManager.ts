import { app, BrowserWindow, session, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import { isSafeDownloadPath } from './security';

interface ActiveDownload {
  item: Electron.DownloadItem;
  filename: string;
  savePath: string;
  received: number;
  total: number;
}

const activeDownloads = new Map<number, ActiveDownload>();
let completedDownloadPaths = new Set<string>();
let downloadCounter = 0;
const configuredSessions = new WeakSet<Electron.Session>();

export function setupDownloadHandler(
  sess: Electron.Session,
  getMainWindow: () => BrowserWindow | null,
): void {
  if (!sess || configuredSessions.has(sess)) return;
  configuredSessions.add(sess);

  sess.on('will-download', (_event, item) => {
    const id = ++downloadCounter;
    const filename = path.basename(item.getFilename() || 'download') || 'download';
    const downloadsPath = app.getPath('downloads');
    const savePath = path.join(downloadsPath, filename);
    item.setSavePath(savePath);

    const total = item.getTotalBytes();
    activeDownloads.set(id, { item, filename, savePath, received: 0, total });

    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.EVT_DOWNLOAD_STARTED, {
        id,
        filename,
        savePath,
        total,
      });
    }

    item.on('updated', (_ev, state) => {
      const received = item.getReceivedBytes();
      const dl = activeDownloads.get(id);
      if (dl) dl.received = received;

      const currentWin = getMainWindow();
      if (currentWin && !currentWin.isDestroyed()) {
        currentWin.webContents.send(IPC_CHANNELS.EVT_DOWNLOAD_PROGRESS, {
          id,
          received,
          total: item.getTotalBytes(),
          state,
        });
      }
    });

    item.once('done', (_ev, state) => {
      if (state === 'completed') {
        completedDownloadPaths.add(path.resolve(savePath));
        if (completedDownloadPaths.size > 200) {
          completedDownloadPaths = new Set([...completedDownloadPaths].slice(-100));
        }
      }
      const currentWin = getMainWindow();
      if (currentWin && !currentWin.isDestroyed()) {
        currentWin.webContents.send(IPC_CHANNELS.EVT_DOWNLOAD_DONE, {
          id,
          state,
          savePath,
          filename,
        });
      }
      activeDownloads.delete(id);
    });
  });
}

export function openDownloadFile(filePath: string): void {
  if (isSafeDownloadPath(filePath, completedDownloadPaths) && fs.existsSync(filePath)) {
    void shell.openPath(filePath);
  }
}

export function openDownloadFolder(filePath: string): void {
  if (isSafeDownloadPath(filePath, completedDownloadPaths) && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
  } else {
    void shell.openPath(app.getPath('downloads'));
  }
}

export function cancelDownload(id: number): void {
  const dl = activeDownloads.get(id);
  if (dl && dl.item) {
    dl.item.cancel();
    activeDownloads.delete(id);
  }
}

export function clearDefaultDownloadSession(): void {
  void session.defaultSession;
}
