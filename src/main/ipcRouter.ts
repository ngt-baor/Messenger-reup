import { app, dialog, ipcMain, nativeTheme, session, shell } from 'electron';
import type {
  AppSettings,
  BgSide,
  SafeShellSettings,
  UnreadSignal,
} from '../shared/ipcContracts';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import {
  getOtherService,
  getServiceHomeUrl,
  getServiceUserAgent,
  normalizeService,
  type ProfileRecord,
  type ServiceType,
} from '../shared/serviceModel';
import type { PolishSettings, SidebarBackground } from '../shared/settings';
import { queryBgRemovalStatus, runBgRemoval } from './bgRemovalHost';
import { cancelDownload, openDownloadFile, openDownloadFolder } from './downloadManager';
import {
  addSticker,
  clearSidebarBg,
  listStickers,
  loadProfiles,
  loadSidebarBg,
  loadUxSettings,
  removeSticker,
  saveAppSettings,
  saveProfiles,
  saveSidebarBg,
  saveUxSettingsPatch,
} from './globalStore';
import type { PrivacyController } from './privacyNetwork';
import { hashPinScrypt, isExternalWebUrl, verifyPin } from './security';
import type { AutoUpdaterManager } from './autoUpdater';
import type { WindowManager } from './windowManager';

const PRIVACY_SETTING_KEYS = new Set(['blockSeen', 'blockTyping']);

function toSafeShellSettings(settings: AppSettings): SafeShellSettings {
  return {
    isDarkMode: !!settings.isDarkMode,
    alwaysOnTop: !!settings.alwaysOnTop,
    blockSeen: !!settings.blockSeen,
    blockTyping: !!settings.blockTyping,
    appLockEnabled: !!settings.appLockEnabled,
    appLockTimeout: settings.appLockTimeout ?? 5,
    hasPinHash: !!settings.appLockHash,
    activeService: normalizeService(settings.activeService),
    exclusiveService: settings.exclusiveService !== false,
    lastProfileByService: {
      messenger: settings.lastProfileByService?.messenger ?? null,
      discord: settings.lastProfileByService?.discord ?? null,
    },
  };
}

export function registerAllIpcHandlers(deps: {
  settings: AppSettings;
  wm: WindowManager;
  privacy: PrivacyController;
  updater: AutoUpdaterManager;
  onTrayUpdate: () => void;
}): void {
  const { settings, wm, privacy, updater, onTrayUpdate } = deps;

  const syncProfilesMetadata = (profiles: ProfileRecord[]) => {
    profiles.forEach((p) => {
      if (!p?.id) return;
      if (p.name) wm.profileNames[p.id] = p.name;
      if (p.partition) wm.profilePartitions[p.id] = p.partition;
      if (p.service) wm.profileServices[p.id] = normalizeService(p.service);
    });
  };

  syncProfilesMetadata(loadProfiles());

  // ── Shell & Profiles ──
  ipcMain.handle(IPC_CHANNELS.SHELL_INIT_STATE, () => {
    const profiles = loadProfiles();
    syncProfilesMetadata(profiles);
    return {
      settings: toSafeShellSettings(settings),
      profiles,
      uxSettings: loadUxSettings(),
    };
  });

  ipcMain.handle(IPC_CHANNELS.PROFILES_LIST, () => loadProfiles());

  ipcMain.handle(IPC_CHANNELS.PROFILES_SAVE, (_event, list: unknown) => {
    const saved = saveProfiles(list);
    syncProfilesMetadata(saved);
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.PROFILE_SWITCH, async (_event, profile: ProfileRecord) => {
    const previousProfileId = wm.activeProfileId;
    const previousService = previousProfileId
      ? normalizeService(wm.profileServices[previousProfileId] || settings.activeService)
      : normalizeService(settings.activeService);
    const service = normalizeService(profile.service);

    wm.activeProfileId = profile.id;
    wm.profileNames[profile.id] =
      profile.name || (service === 'discord' ? 'Discord' : 'Messenger');
    wm.profilePartitions[profile.id] = profile.partition;
    wm.profileServices[profile.id] = service;

    settings.activeService = service;
    settings.lastProfileByService = {
      ...settings.lastProfileByService,
      [service]: profile.id,
    };
    saveAppSettings(settings);

    if (settings.exclusiveService !== false && previousService !== service) {
      wm.destroyViewsByService(getOtherService(service));
    }

    wm.clearProfileSleepTimer(profile.id);
    if (
      previousProfileId &&
      previousProfileId !== profile.id &&
      normalizeService(wm.profileServices[previousProfileId] || previousService) === service
    ) {
      wm.scheduleProfileSleep(previousProfileId);
    }

    if (!wm.views[profile.id]) {
      await wm.createProfileView(profile.id, profile.partition, service);
    }
    wm.attachActiveView();
    void privacy.updateAllPages();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.SERVICE_SET_ACTIVE, (_event, service: ServiceType) => {
    const nextService = normalizeService(service);
    settings.activeService = nextService;
    if (
      wm.activeProfileId &&
      normalizeService(wm.profileServices[wm.activeProfileId] || 'messenger') !== nextService
    ) {
      wm.activeProfileId = null;
    }
    saveAppSettings(settings);
    if (settings.exclusiveService !== false) {
      wm.destroyViewsByService(getOtherService(nextService));
    }
    void privacy.updateAllPages();
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.PROFILE_DELETE, (_event, id: string) => {
    if (wm.views[id]) wm.destroyView(id);
    delete wm.profileUnreadCounts[id];
    delete wm.profileNames[id];
    delete wm.profilePartitions[id];
    delete wm.profileServices[id];
    wm.clearProfileSleepTimer(id);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.PROFILE_LOGOUT, (_event, profile: ProfileRecord) =>
    wm.logoutProfile(profile),
  );

  ipcMain.handle(IPC_CHANNELS.PROFILE_CLEAR_SESSION, async (_event, partition: string) => {
    try {
      const sess = session.fromPartition(partition);
      await sess.clearStorageData();
      await sess.clearCache();
    } catch {
      // ignore
    }
    return { ok: true };
  });

  ipcMain.on(IPC_CHANNELS.VIEW_SET_VISIBILITY, (_event, visible: boolean) => {
    wm.browserViewVisible = visible === true;
    if (wm.browserViewVisible) {
      wm.attachActiveView();
    } else {
      wm.hideAllViews();
    }
  });

  // ── App Lock (scrypt + safeStorage) ──
  ipcMain.handle(IPC_CHANNELS.LOCK_VERIFY_PIN, (_event, pin: string) => {
    const { valid, needsUpgrade } = verifyPin(pin, settings.appLockHash);
    if (valid && needsUpgrade) {
      settings.appLockHash = hashPinScrypt(pin);
      saveAppSettings(settings);
    }
    return { valid };
  });

  ipcMain.handle(IPC_CHANNELS.LOCK_SET_PIN, (_event, pin: string) => {
    if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
      return { ok: false };
    }
    settings.appLockEnabled = true;
    settings.appLockHash = hashPinScrypt(pin);
    saveAppSettings(settings);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOCK_DISABLE, () => {
    settings.appLockEnabled = false;
    settings.appLockHash = '';
    saveAppSettings(settings);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOCK_SET_TIMEOUT, (_event, timeout: number) => {
    settings.appLockTimeout = Math.max(0, Number(timeout) || 0);
    saveAppSettings(settings);
    return { ok: true };
  });

  // ── Window & Toolbar ──
  ipcMain.on(IPC_CHANNELS.WINDOW_SET_THEME, (_event, isDark: boolean) => {
    settings.isDarkMode = !!isDark;
    saveAppSettings(settings);
    nativeTheme.themeSource = settings.isDarkMode ? 'dark' : 'light';
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_TOGGLE_PIN, () => {
    if (!wm.mainWindow || wm.mainWindow.isDestroyed()) return;
    settings.alwaysOnTop = !settings.alwaysOnTop;
    wm.mainWindow.setAlwaysOnTop(settings.alwaysOnTop);
    saveAppSettings(settings);
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_TOGGLE_FULLSCREEN, () => {
    if (!wm.mainWindow || wm.mainWindow.isDestroyed()) return;
    wm.mainWindow.setFullScreen(!wm.mainWindow.isFullScreen());
    setTimeout(() => wm.updateViewBounds(), 100);
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_ZOOM_IN, () => {
    const contents = wm.getActiveWebContents();
    if (contents) contents.setZoomLevel(contents.getZoomLevel() + 0.5);
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_ZOOM_OUT, () => {
    const contents = wm.getActiveWebContents();
    if (contents) contents.setZoomLevel(contents.getZoomLevel() - 0.5);
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_RELOAD, () => {
    const contents = wm.getActiveWebContents();
    if (contents) contents.reload();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_GO_HOME, () => {
    const contents = wm.getActiveWebContents();
    if (!contents) return;
    const service = normalizeService(
      (wm.activeProfileId && wm.profileServices[wm.activeProfileId]) || settings.activeService,
    );
    void contents.loadURL(getServiceHomeUrl(service), {
      userAgent: getServiceUserAgent(service),
    });
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_GO_BACK, () => {
    const contents = wm.getActiveWebContents();
    if (contents && contents.canGoBack()) contents.goBack();
  });

  ipcMain.on(IPC_CHANNELS.WINDOW_UPDATE_BADGE, (_event, count: number) => {
    if (count !== wm.unreadCount) {
      const hadNew = count > wm.unreadCount;
      wm.updateBadge(count);
      if (hadNew && wm.mainWindow && !wm.mainWindow.isFocused()) {
        wm.mainWindow.flashFrame(true);
      }
    }
  });

  ipcMain.on(IPC_CHANNELS.OPEN_SETTINGS, () => wm.showSettingsWindow());

  ipcMain.on(IPC_CHANNELS.OPEN_EXTERNAL, (_event, url: string) => {
    if (isExternalWebUrl(url)) {
      void shell.openExternal(url);
    }
  });

  ipcMain.handle(IPC_CHANNELS.PICK_AVATAR_FILE, async () => {
    if (!wm.mainWindow || wm.mainWindow.isDestroyed()) return null;
    const res = await dialog.showOpenDialog(wm.mainWindow, {
      title: 'Chọn ảnh đại diện',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  // ── Downloads ──
  ipcMain.on(IPC_CHANNELS.DOWNLOAD_OPEN_FILE, (_event, filePath: string) =>
    openDownloadFile(filePath),
  );
  ipcMain.on(IPC_CHANNELS.DOWNLOAD_OPEN_FOLDER, (_event, filePath: string) =>
    openDownloadFolder(filePath),
  );
  ipcMain.on(IPC_CHANNELS.DOWNLOAD_CANCEL, (_event, id: number) => cancelDownload(id));

  // ── Settings Window ──
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_STATE, () => wm.getSettingsPanelState());

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_SET_OPTION,
    async (_event, { key, value }: { key?: string; value?: unknown } = {}) => {
      const enabled = !!value;
      if (key === 'autoLaunch') {
        settings.autoLaunch = enabled;
        saveAppSettings(settings);
        app.setLoginItemSettings({ openAtLogin: enabled, path: app.getPath('exe') });
        onTrayUpdate();
        wm.sendSettingsPanelState();
      } else if (key === 'minimizeToTray') {
        settings.minimizeToTray = enabled;
        saveAppSettings(settings);
        onTrayUpdate();
        wm.sendSettingsPanelState();
      } else if (key === 'sleepBackgroundProfiles') {
        settings.sleepBackgroundProfiles = enabled;
        saveAppSettings(settings);
        if (!enabled) {
          wm.profileSleepTimers.forEach((t) => clearTimeout(t));
          wm.profileSleepTimers.clear();
        } else {
          Object.keys(wm.views).forEach((id) => wm.scheduleProfileSleep(id));
        }
        onTrayUpdate();
        wm.sendSettingsPanelState();
      } else if (key === 'exclusiveService') {
        settings.exclusiveService = enabled;
        saveAppSettings(settings);
        if (enabled) {
          const activeSvc = normalizeService(
            (wm.activeProfileId && wm.profileServices[wm.activeProfileId]) ||
              settings.activeService,
          );
          wm.destroyViewsByService(getOtherService(activeSvc));
        }
        wm.sendSettingsPanelState();
      } else if (key && PRIVACY_SETTING_KEYS.has(key)) {
        if (key === 'blockSeen') settings.blockSeen = enabled;
        if (key === 'blockTyping') settings.blockTyping = enabled;
        saveAppSettings(settings);
        await privacy.updateAllPages();
        wm.sendSettingsPanelState();
      }
      return wm.getSettingsPanelState();
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_CLEAR_CACHE,
    async (_event, { clearSessionData = false }: { clearSessionData?: boolean } = {}) => {
      await wm.clearAppCache(!!clearSessionData);
      wm.sendSettingsPanelState();
      return wm.getSettingsPanelState();
    },
  );

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE_ACTION, async () => {
    await updater.handleSettingsAction();
    wm.sendSettingsPanelState();
    return wm.getSettingsPanelState();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_OPEN_USER_DATA, () => {
    void shell.openPath(app.getPath('userData'));
  });

  // ── Update Progress ──
  ipcMain.on(IPC_CHANNELS.UPDATE_CLOSE_PROGRESS, () => updater.closeUpdateProgress());
  ipcMain.on(IPC_CHANNELS.UPDATE_INSTALL_NOW, () => updater.installDownloadedUpdate());
  ipcMain.on(IPC_CHANNELS.UPDATE_INSTALL_LATER, () => updater.handleInstallLater());

  // ── UX Revamp Global Store ──
  ipcMain.handle(IPC_CHANNELS.UX_GET_SETTINGS, () => loadUxSettings());

  ipcMain.handle(IPC_CHANNELS.UX_SAVE_SETTINGS, (_event, patch: Partial<PolishSettings>) => {
    const next = saveUxSettingsPatch(patch || {});
    wm.broadcastToProfileViews(IPC_CHANNELS.EVT_UX_SETTINGS_CHANGED, next);
    if (wm.mainWindow && !wm.mainWindow.isDestroyed()) {
      wm.mainWindow.webContents.send(IPC_CHANNELS.EVT_UX_SETTINGS_CHANGED, next);
    }
    wm.sendSettingsPanelState();
    return next;
  });

  ipcMain.handle(IPC_CHANNELS.UX_GET_BG, (_event, side: BgSide) => loadSidebarBg(side));

  ipcMain.handle(
    IPC_CHANNELS.UX_SAVE_BG,
    (_event, { side, bg }: { side: BgSide; bg: SidebarBackground }) => {
      const saved = saveSidebarBg(side, bg);
      wm.broadcastToProfileViews(IPC_CHANNELS.EVT_UX_BG_CHANGED, { side, bg: saved });
      return saved;
    },
  );

  ipcMain.handle(IPC_CHANNELS.UX_CLEAR_BG, (_event, side: BgSide) => {
    clearSidebarBg(side);
    wm.broadcastToProfileViews(IPC_CHANNELS.EVT_UX_BG_CHANGED, { side, bg: null });
    return null;
  });

  ipcMain.handle(IPC_CHANNELS.UX_STICKERS_LIST, () => listStickers());

  ipcMain.handle(
    IPC_CHANNELS.UX_STICKERS_ADD,
    (_event, input: { dataBase64: string; mime: string; width: number; height: number }) =>
      addSticker(input),
  );

  ipcMain.handle(IPC_CHANNELS.UX_STICKERS_REMOVE, (_event, id: string) => {
    removeSticker(id);
    return { ok: true };
  });

  // ── AI Background Removal ──
  ipcMain.handle(IPC_CHANNELS.BG_REMOVE_STATUS, () => queryBgRemovalStatus());

  ipcMain.handle(
    IPC_CHANNELS.BG_REMOVE_RUN,
    (event, { image, download }: { image: string; download: boolean }) =>
      runBgRemoval(image, !!download, event.sender),
  );

  // ── Service Unread Signal (Messenger + Discord!) ──
  ipcMain.on(IPC_CHANNELS.SERVICE_UNREAD_SIGNAL, (event, data: UnreadSignal) => {
    if (!data || typeof data !== 'object') return;
    const profileId = wm.webContentsProfiles.get(event.sender.id);
    if (!profileId) return;
    let count = Number.isFinite(data.count) ? data.count : null;
    if (count === null) {
      const match = String(data.title || '').match(/\((\d+)\)/);
      count = match ? parseInt(match[1], 10) : null;
    }
    if (typeof count === 'number' && !Number.isNaN(count)) {
      wm.updateProfileUnreadCount(profileId, count);
    }
  });
}
