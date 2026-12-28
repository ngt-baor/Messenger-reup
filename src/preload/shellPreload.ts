import { contextBridge, ipcRenderer } from 'electron';
import type { BgSide, SettingsPanelState } from '../shared/ipcContracts';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import type { ProfileRecord, ServiceType } from '../shared/serviceModel';
import type { PolishSettings, SidebarBackground } from '../shared/settings';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('desktopApi', {
  // Shell & Profiles
  getInitState: () => ipcRenderer.invoke(IPC_CHANNELS.SHELL_INIT_STATE),
  saveProfiles: (profiles: ProfileRecord[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILES_SAVE, profiles),
  switchProfile: (profile: ProfileRecord) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_SWITCH, profile),
  deleteProfile: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_DELETE, id),
  logoutProfile: (profile: ProfileRecord) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_LOGOUT, profile),
  clearNewProfileSession: (partition: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_CLEAR_SESSION, partition),
  setActiveService: (service: ServiceType) =>
    ipcRenderer.invoke(IPC_CHANNELS.SERVICE_SET_ACTIVE, service),
  setViewVisibility: (visible: boolean) =>
    ipcRenderer.send(IPC_CHANNELS.VIEW_SET_VISIBILITY, visible),

  // App Lock (Main Process scrypt + safeStorage)
  verifyPin: (pin: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCK_VERIFY_PIN, pin),
  setPin: (pin: string) => ipcRenderer.invoke(IPC_CHANNELS.LOCK_SET_PIN, pin),
  disableLock: () => ipcRenderer.invoke(IPC_CHANNELS.LOCK_DISABLE),
  setLockTimeout: (timeout: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.LOCK_SET_TIMEOUT, timeout),

  // Window & Toolbar
  setTheme: (isDark: boolean) => ipcRenderer.send(IPC_CHANNELS.WINDOW_SET_THEME, isDark),
  toggleAlwaysOnTop: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_PIN),
  toggleFullscreen: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_TOGGLE_FULLSCREEN),
  zoomIn: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_ZOOM_IN),
  zoomOut: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_ZOOM_OUT),
  reloadPage: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_RELOAD),
  goHome: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_GO_HOME),
  goBack: () => ipcRenderer.send(IPC_CHANNELS.WINDOW_GO_BACK),
  updateBadge: (count: number) => ipcRenderer.send(IPC_CHANNELS.WINDOW_UPDATE_BADGE, count),
  openSettings: () => ipcRenderer.send(IPC_CHANNELS.OPEN_SETTINGS),
  openExternal: (url: string) => ipcRenderer.send(IPC_CHANNELS.OPEN_EXTERNAL, url),
  pickAvatarFile: () => ipcRenderer.invoke(IPC_CHANNELS.PICK_AVATAR_FILE),

  // Downloads
  openDownloadFile: (filePath: string) =>
    ipcRenderer.send(IPC_CHANNELS.DOWNLOAD_OPEN_FILE, filePath),
  openDownloadFolder: (filePath: string) =>
    ipcRenderer.send(IPC_CHANNELS.DOWNLOAD_OPEN_FOLDER, filePath),
  cancelDownload: (id: number) => ipcRenderer.send(IPC_CHANNELS.DOWNLOAD_CANCEL, id),

  // Settings Window
  getSettingsState: (): Promise<SettingsPanelState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_STATE),
  setOption: (key: string, value: unknown): Promise<SettingsPanelState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET_OPTION, { key, value }),
  clearCache: (clearSessionData: boolean): Promise<SettingsPanelState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_CLEAR_CACHE, { clearSessionData }),
  updateAction: (): Promise<SettingsPanelState> =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE_ACTION),
  openUserData: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_OPEN_USER_DATA),

  // Update Progress
  closeUpdateProgress: () => ipcRenderer.send(IPC_CHANNELS.UPDATE_CLOSE_PROGRESS),
  installUpdateNow: () => ipcRenderer.send(IPC_CHANNELS.UPDATE_INSTALL_NOW),
  installUpdateLater: () => ipcRenderer.send(IPC_CHANNELS.UPDATE_INSTALL_LATER),

  // UX Revamp Settings & Wallpapers (for Settings Window UI)
  getUxSettings: (): Promise<PolishSettings> => ipcRenderer.invoke(IPC_CHANNELS.UX_GET_SETTINGS),
  saveUxSettings: (patch: Partial<PolishSettings>): Promise<PolishSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.UX_SAVE_SETTINGS, patch),
  getSidebarBg: (side: BgSide): Promise<SidebarBackground | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.UX_GET_BG, side),
  saveSidebarBg: (side: BgSide, bg: SidebarBackground): Promise<SidebarBackground | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.UX_SAVE_BG, { side, bg }),
  clearSidebarBg: (side: BgSide): Promise<null> =>
    ipcRenderer.invoke(IPC_CHANNELS.UX_CLEAR_BG, side),

  // Event Subscriptions
  onProfileBadge: (cb: (data: { id: string; count: number }) => void) =>
    subscribe(IPC_CHANNELS.EVT_PROFILE_BADGE, cb),
  onProfileAvatar: (cb: (data: { id: string; avatarUrl: string }) => void) =>
    subscribe(IPC_CHANNELS.EVT_PROFILE_AVATAR, cb),
  onSettingsStateUpdated: (cb: (state: SettingsPanelState) => void) =>
    subscribe(IPC_CHANNELS.EVT_SETTINGS_STATE, cb),
  onUxSettingsChanged: (cb: (settings: PolishSettings) => void) =>
    subscribe(IPC_CHANNELS.EVT_UX_SETTINGS_CHANGED, cb),
  onDownloadStarted: (
    cb: (data: { id: number; filename: string; savePath: string; total: number }) => void,
  ) => subscribe(IPC_CHANNELS.EVT_DOWNLOAD_STARTED, cb),
  onDownloadProgress: (
    cb: (data: { id: number; received: number; total: number; state: string }) => void,
  ) => subscribe(IPC_CHANNELS.EVT_DOWNLOAD_PROGRESS, cb),
  onDownloadDone: (
    cb: (data: { id: number; state: string; savePath: string; filename: string }) => void,
  ) => subscribe(IPC_CHANNELS.EVT_DOWNLOAD_DONE, cb),
  onUpdateProgress: (cb: (state: Record<string, unknown>) => void) =>
    subscribe(IPC_CHANNELS.EVT_UPDATE_PROGRESS, cb),
});
