import type { PolishSettings, SidebarBackground } from './settings';
import type { LastProfileByService, ProfileRecord, ServiceType } from './serviceModel';

export interface AppSettings {
  windowBounds: { width: number; height: number; x?: number; y?: number };
  startMinimized: boolean;
  autoLaunch: boolean;
  minimizeToTray: boolean;
  globalHotkey: string;
  currentTheme: string;
  isDarkMode: boolean;
  alwaysOnTop: boolean;
  blockSeen: boolean;
  blockTyping: boolean;
  appLockEnabled: boolean;
  appLockHash: string;
  appLockTimeout: number;
  sleepBackgroundProfiles: boolean;
  backgroundSleepMinutes: number;
  activeService: ServiceType;
  lastProfileByService: LastProfileByService;
  exclusiveService: boolean;
}

export interface SafeShellSettings {
  isDarkMode: boolean;
  alwaysOnTop: boolean;
  blockSeen: boolean;
  blockTyping: boolean;
  appLockEnabled: boolean;
  appLockTimeout: number;
  hasPinHash: boolean;
  activeService: ServiceType;
  exclusiveService: boolean;
  lastProfileByService: LastProfileByService;
}

export interface UpdateTrayState {
  available: boolean;
  downloaded: boolean;
  downloading: boolean;
  version: string;
  releaseNotes: string;
  error: string;
  percent?: number;
}

export interface SettingsPanelState {
  appName: string;
  version: string;
  update: UpdateTrayState;
  settings: {
    autoLaunch: boolean;
    minimizeToTray: boolean;
    sleepBackgroundProfiles: boolean;
    exclusiveService: boolean;
    activeService: ServiceType;
    blockSeen: boolean;
    blockTyping: boolean;
  };
  uxSettings: PolishSettings;
}

export interface SerializedStickerRecord {
  id: string;
  dataBase64: string;
  mime: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface UnreadSignal {
  count: number | null;
  title: string;
  reason: string;
  messageInfo: { sender: string; message: string } | null;
}

export interface BgRemovalProgress {
  phase: 'downloading' | 'processing';
  loaded: number;
  total: number;
}

export interface BgRemovalResult {
  ok: boolean;
  image?: string;
  code?: string;
  message?: string;
}

export const IPC_CHANNELS = {
  // Shell & Profiles
  SHELL_INIT_STATE: 'shell:init-state',
  PROFILES_LIST: 'profiles:list',
  PROFILES_SAVE: 'profiles:save',
  PROFILE_SWITCH: 'profiles:switch',
  PROFILE_DELETE: 'profiles:delete',
  PROFILE_LOGOUT: 'profiles:logout',
  PROFILE_CLEAR_SESSION: 'profiles:clear-session',
  SERVICE_SET_ACTIVE: 'service:set-active',
  VIEW_SET_VISIBILITY: 'view:set-visibility',

  // Lock (scrypt + safeStorage in Main)
  LOCK_VERIFY_PIN: 'lock:verify-pin',
  LOCK_SET_PIN: 'lock:set-pin',
  LOCK_DISABLE: 'lock:disable',
  LOCK_SET_TIMEOUT: 'lock:set-timeout',

  // Window & Toolbar
  WINDOW_SET_THEME: 'window:set-theme',
  WINDOW_TOGGLE_PIN: 'window:toggle-pin',
  WINDOW_TOGGLE_FULLSCREEN: 'window:toggle-fullscreen',
  WINDOW_ZOOM_IN: 'window:zoom-in',
  WINDOW_ZOOM_OUT: 'window:zoom-out',
  WINDOW_RELOAD: 'window:reload',
  WINDOW_GO_HOME: 'window:go-home',
  WINDOW_GO_BACK: 'window:go-back',
  WINDOW_UPDATE_BADGE: 'window:update-badge',
  OPEN_SETTINGS: 'window:open-settings',
  OPEN_EXTERNAL: 'window:open-external',
  PICK_AVATAR_FILE: 'dialog:pick-avatar-file',

  // Downloads
  DOWNLOAD_OPEN_FILE: 'download:open-file',
  DOWNLOAD_OPEN_FOLDER: 'download:open-folder',
  DOWNLOAD_CANCEL: 'download:cancel',

  // Settings Window
  SETTINGS_GET_STATE: 'settings:get-state',
  SETTINGS_SET_OPTION: 'settings:set-option',
  SETTINGS_CLEAR_CACHE: 'settings:clear-cache',
  SETTINGS_UPDATE_ACTION: 'settings:update-action',
  SETTINGS_OPEN_USER_DATA: 'settings:open-user-data',

  // Update Progress
  UPDATE_CLOSE_PROGRESS: 'update:close-progress',
  UPDATE_INSTALL_NOW: 'update:install-now',
  UPDATE_INSTALL_LATER: 'update:install-later',

  // UX Revamp Global Store & Stickers & AI
  UX_GET_SETTINGS: 'ux:get-settings',
  UX_SAVE_SETTINGS: 'ux:save-settings',
  UX_GET_BG: 'ux:get-bg',
  UX_SAVE_BG: 'ux:save-bg',
  UX_CLEAR_BG: 'ux:clear-bg',
  UX_STICKERS_LIST: 'ux:stickers:list',
  UX_STICKERS_ADD: 'ux:stickers:add',
  UX_STICKERS_REMOVE: 'ux:stickers:remove',
  UX_OPEN_CROP_STUDIO: 'ux:open-crop-studio',

  // AI Background Removal (Main <-> Hidden BrowserWindow)
  BG_REMOVE_STATUS: 'bg:status',
  BG_REMOVE_RUN: 'bg:run',
  BG_WORKER_REQUEST: 'bg-worker:request',
  BG_WORKER_EVENT: 'bg-worker:event',

  // Service Preload -> Main
  SERVICE_UNREAD_SIGNAL: 'service:unread-signal',

  // Main -> Renderer Push Events
  EVT_PROFILE_BADGE: 'evt:profile-badge',
  EVT_PROFILE_AVATAR: 'evt:profile-avatar',
  EVT_SETTINGS_STATE: 'evt:settings-state',
  EVT_UX_SETTINGS_CHANGED: 'evt:ux-settings-changed',
  EVT_UX_BG_CHANGED: 'evt:ux-bg-changed',
  EVT_DOWNLOAD_STARTED: 'evt:download-started',
  EVT_DOWNLOAD_PROGRESS: 'evt:download-progress',
  EVT_DOWNLOAD_DONE: 'evt:download-done',
  EVT_UPDATE_PROGRESS: 'evt:update-progress',
  EVT_BG_PROGRESS: 'evt:bg-progress',
  EVT_PRIVACY_UPDATED: 'evt:privacy-updated',
} as const;

export type BgSide = 'left' | 'right';
