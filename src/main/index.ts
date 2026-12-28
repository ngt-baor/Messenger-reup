import { app, BrowserWindow, globalShortcut, Menu, nativeImage, nativeTheme, Tray, webContents } from 'electron';
import path from 'node:path';
import { AutoUpdaterManager } from './autoUpdater';
import { destroyBgRemovalWorker, registerBgRemovalWorkerIpc } from './bgRemovalHost';
import { loadAppSettings, saveAppSettings } from './globalStore';
import { registerAllIpcHandlers } from './ipcRouter';
import { PrivacyController } from './privacyNetwork';
import { WindowManager } from './windowManager';

const APP_NAME = 'Messenger';
const APP_ID = 'com.messenger.desktop';

if (process.env.MESSENGER_USER_DATA_DIR) {
  app.setPath('userData', process.env.MESSENGER_USER_DATA_DIR);
}

const isTestEnv = process.env.NODE_ENV === 'test';
const gotTheLock = isTestEnv ? true : app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.exit(0);
  process.exit(0);
}

if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

const settings = loadAppSettings();
let tray: Tray | null = null;

let wm: WindowManager;
let updater: AutoUpdaterManager;

const privacy = new PrivacyController(
  () => ({ blockSeen: settings.blockSeen, blockTyping: settings.blockTyping }),
  () => wm?.isMessengerAwayModeActive() ?? false,
);

function buildTrayTooltip(): string {
  const upd = updater?.getState();
  const unreadPart = wm?.unreadCount > 0 ? ` — ${wm.unreadCount} tin nhắn chưa đọc` : '';
  const updatePart = upd?.downloaded
    ? ` — bản v${upd.version} đã tải xong`
    : upd?.available
      ? ` — có bản mới v${upd.version}`
      : '';
  return `${APP_NAME}${unreadPart}${updatePart}`;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Mở Messenger', click: () => showExistingInstance() },
    {
      label: 'Tải lại trang',
      click: () => {
        const contents = wm.getActiveWebContents();
        if (contents) contents.reload();
      },
    },
    { label: 'Cài đặt', click: () => wm.showSettingsWindow() },
    { type: 'separator' },
    { label: 'Thoát', click: () => quitAppCompletely() },
  ]);
  tray.setContextMenu(contextMenu);
  tray.setToolTip(buildTrayTooltip());
}

updater = new AutoUpdaterManager({
  getMainWindow: () => wm?.mainWindow ?? null,
  onStateChanged: () => {
    updateTrayMenu();
    wm?.sendSettingsPanelState();
  },
  onBeforeQuitForUpdate: () => prepareForFullQuit(),
  onRestoreView: () => {
    wm?.attachActiveView();
    void privacy.updateAllPages();
  },
  onHideViewForProgress: () => wm?.hideAllViews(),
});

wm = new WindowManager({
  settings,
  privacy,
  getUpdaterState: () => updater.getState(),
  onTrayUpdate: () => updateTrayMenu(),
});

function showExistingInstance(): void {
  const win = wm.mainWindow;
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  wm.updateViewBounds();
  void privacy.updateAllPages();
}

function toggleMainWindowVisibility(): void {
  const win = wm.mainWindow;
  if (!win) return;
  if (win.isVisible() && win.isFocused()) {
    win.hide();
  } else {
    showExistingInstance();
  }
}

function createTray(): void {
  const iconPath = path.join(__dirname, '../../icon.png');
  let trayIcon: Electron.NativeImage;
  try {
    trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } catch {
    trayIcon = nativeImage.createEmpty();
  }
  tray = new Tray(trayIcon);
  updateTrayMenu();
  tray.on('click', toggleMainWindowVisibility);
  tray.on('double-click', showExistingInstance);
}

function prepareForFullQuit(): void {
  wm.isQuitting = true;
  if (wm.mainWindow && !wm.mainWindow.isDestroyed()) {
    try {
      settings.windowBounds = wm.mainWindow.getBounds();
      saveAppSettings(settings);
    } catch {
      // ignore
    }
  }
  wm.destroyAllViews();
  destroyBgRemovalWorker();
  if (tray) {
    try {
      tray.destroy();
    } catch {
      // ignore
    }
    tray = null;
  }
  try {
    globalShortcut.unregisterAll();
  } catch {
    // ignore
  }
}

function quitAppCompletely(): void {
  prepareForFullQuit();
  if (wm.mainWindow && !wm.mainWindow.isDestroyed()) {
    try {
      wm.mainWindow.removeAllListeners('close');
      wm.mainWindow.destroy();
    } catch {
      // ignore
    }
  }
  setTimeout(() => app.exit(0), 1000).unref();
  app.quit();
}

app.on('second-instance', () => {
  showExistingInstance();
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = settings.isDarkMode ? 'dark' : 'light';

  registerBgRemovalWorkerIpc();
  registerAllIpcHandlers({
    settings,
    wm,
    privacy,
    updater,
    onTrayUpdate: updateTrayMenu,
  });

  wm.createMainWindow();
  if (isTestEnv) {
    (globalThis as unknown as Record<string, unknown>).__e2eInspect = () => ({
      hasView: !!wm.mainWindow?.getBrowserView(),
      bounds: wm.mainWindow?.getBrowserView()?.getBounds() ?? null,
      urls: webContents.getAllWebContents().map((wc) => wc.getURL()),
    });
  }
  createTray();

  const hotkey = settings.globalHotkey || 'Ctrl+Shift+M';
  try {
    globalShortcut.register(hotkey, toggleMainWindowVisibility);
  } catch {
    // ignore
  }

  updater.setup();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      wm.createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  prepareForFullQuit();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    prepareForFullQuit();
    if (isTestEnv) {
      app.exit(0);
    } else {
      app.quit();
    }
  }
});
