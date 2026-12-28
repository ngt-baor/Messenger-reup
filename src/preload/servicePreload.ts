import { contextBridge, ipcRenderer } from 'electron';
import type { BgRemovalProgress, BgSide } from '../shared/ipcContracts';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import type { PolishSettings, SidebarBackground } from '../shared/settings';

function getPreloadService(): 'messenger' | 'discord' {
  const arg = process.argv.find(
    (item) => typeof item === 'string' && item.startsWith('--mp-service='),
  );
  if (!arg) return 'messenger';
  return arg.slice('--mp-service='.length) === 'discord' ? 'discord' : 'messenger';
}

const PRELOAD_SERVICE = getPreloadService();

function normalizeUnreadSignal(data: unknown) {
  if (!data || typeof data !== 'object') return null;
  const raw = data as Record<string, unknown>;
  const hasCount = Number.isFinite(raw.count);
  const hasTitle = typeof raw.title === 'string';
  if (!hasCount && !hasTitle) return null;

  let messageInfo: { sender: string; message: string } | null = null;
  if (raw.messageInfo && typeof raw.messageInfo === 'object') {
    const info = raw.messageInfo as Record<string, unknown>;
    const sender = typeof info.sender === 'string' ? info.sender.slice(0, 80) : '';
    const message = typeof info.message === 'string' ? info.message.slice(0, 180) : '';
    if (sender || message) messageInfo = { sender, message };
  }

  return {
    count: hasCount
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(raw.count as number)))
      : null,
    title: hasTitle ? (raw.title as string).slice(0, 512) : '',
    reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 64) : '',
    messageInfo,
  };
}

contextBridge.exposeInMainWorld('messengerApp', {
  service: PRELOAD_SERVICE,
  toggleDarkMode: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_THEME),
  toggleAlwaysOnTop: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_PIN),
  reloadPage: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_RELOAD),
  zoomIn: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_ZOOM_IN),
  zoomOut: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_ZOOM_OUT),
  toggleFullscreen: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_FULLSCREEN),

  // Both Messenger and Discord report unread signals!
  reportUnreadSignal: (data: unknown) => {
    const signal = normalizeUnreadSignal(data);
    if (signal) ipcRenderer.send(IPC_CHANNELS.SERVICE_UNREAD_SIGNAL, signal);
  },

  // UX Revamp Global Storage Bridge (Messenger only)
  uxStorage: {
    getSettings: (): Promise<PolishSettings> => ipcRenderer.invoke(IPC_CHANNELS.UX_GET_SETTINGS),
    saveSettings: (patch: Partial<PolishSettings>): Promise<PolishSettings> =>
      ipcRenderer.invoke(IPC_CHANNELS.UX_SAVE_SETTINGS, patch),
    getBg: (side: BgSide): Promise<SidebarBackground | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.UX_GET_BG, side),
    onSettingsChanged: (cb: (next: PolishSettings) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, next: PolishSettings) => cb(next);
      ipcRenderer.on(IPC_CHANNELS.EVT_UX_SETTINGS_CHANGED, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.EVT_UX_SETTINGS_CHANGED, handler);
    },
    onBgChanged: (cb: (payload: { side: BgSide; bg: SidebarBackground | null }) => void) => {
      const handler = (
        _ev: Electron.IpcRendererEvent,
        payload: { side: BgSide; bg: SidebarBackground | null },
      ) => cb(payload);
      ipcRenderer.on(IPC_CHANNELS.EVT_UX_BG_CHANGED, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.EVT_UX_BG_CHANGED, handler);
    },
  },

  // Global Custom Stickers Bridge
  stickers: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.UX_STICKERS_LIST),
    add: (input: { dataBase64: string; mime: string; width: number; height: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.UX_STICKERS_ADD, input),
    remove: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.UX_STICKERS_REMOVE, id),
  },

  // AI Background Removal Bridge (Main -> Hidden BrowserWindow)
  bgRemoval: {
    status: () => ipcRenderer.invoke(IPC_CHANNELS.BG_REMOVE_STATUS),
    run: (image: string, download: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.BG_REMOVE_RUN, { image, download }),
    onProgress: (cb: (p: BgRemovalProgress) => void) => {
      const handler = (_ev: Electron.IpcRendererEvent, p: BgRemovalProgress) => cb(p);
      ipcRenderer.on(IPC_CHANNELS.EVT_BG_PROGRESS, handler);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.EVT_BG_PROGRESS, handler);
    },
  },
});
