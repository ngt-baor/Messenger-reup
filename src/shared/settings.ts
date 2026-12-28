// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

export type HoverIntensity = 'subtle' | 'medium' | 'snappy';
/** Native+ follows Facebook's own colours; every other skin forces its own dark palette. */
export const SKIN_IDS = ['native-plus', 'oled', 'midnight', 'graphite', 'mocha'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
export type DarkSkinId = Exclude<SkinId, 'native-plus'>;
export const DARK_SKIN_IDS: readonly DarkSkinId[] = SKIN_IDS.filter(
  (id): id is DarkSkinId => id !== 'native-plus',
);
export type TopBarMode = 'visible' | 'auto-hide' | 'hidden';
export type PrivacyMode = 'off' | 'auto' | 'on';

export const PRIVACY_IDLE_SECONDS_DEFAULT = 120;
export const PRIVACY_IDLE_SECONDS_MAX = 3600;

/** Whole seconds between 0 (switched off) and the maximum; anything that is not a number gives the default. */
export function normalizeIdleSeconds(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return PRIVACY_IDLE_SECONDS_DEFAULT;
  return Math.min(PRIVACY_IDLE_SECONDS_MAX, Math.max(0, Math.round(raw)));
}
export type ReadingWidthMode = 'full' | 'comfortable' | 'compact';

export interface PolishSettings {
  enabled: boolean;
  skin: SkinId;
  topBarMode: TopBarMode;
  privacyMode: PrivacyMode;
  privacyBlurOnFocusLoss: boolean;
  privacyIdleSeconds: number;
  readingWidth: ReadingWidthMode;
  chatRowHover: boolean;
  hoverIntensity: HoverIntensity;
  chatRowPress: boolean;
  /** Master switch for slide, fade and pop animations. Hover motion and tactile press are separate. */
  moreAnimation: boolean;
  sidebarAnimation: boolean;
  leftSidebarCollapsed: boolean;
  instantType: boolean;
  enterForNewline: boolean;
  likeConfirm: boolean;
  /** Adds a "your stickers" tab to Messenger's sticker picker. */
  customStickers: boolean;
  /** In encrypted chats, custom stickers go out as real stickers rather than pictures. */
  realStickers: boolean;
  mediaLightbox: boolean;
  rightSidebarPreferredOpen: boolean | null;
  rightClickMenus: boolean;
  nativePolish: boolean;
  threadShortcuts: boolean;
}

export const DEFAULT_SETTINGS: PolishSettings = {
  enabled: true,
  skin: 'native-plus',
  topBarMode: 'hidden',
  privacyMode: 'off',
  privacyBlurOnFocusLoss: true,
  privacyIdleSeconds: PRIVACY_IDLE_SECONDS_DEFAULT,
  readingWidth: 'full',
  chatRowHover: true,
  hoverIntensity: 'medium',
  chatRowPress: true,
  moreAnimation: true,
  sidebarAnimation: true,
  leftSidebarCollapsed: false,
  instantType: true,
  enterForNewline: false,
  likeConfirm: true,
  customStickers: true,
  realStickers: true,
  mediaLightbox: true,
  rightSidebarPreferredOpen: null,
  rightClickMenus: true,
  nativePolish: true,
  threadShortcuts: true,
};

/** True when the operating system asks apps to reduce motion (reads the live media query). */
export function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

/** Settings used when nothing is stored yet. People who asked their system for less motion start with all motion off. */
export function getDefaultSettings(): PolishSettings {
  if (!prefersReducedMotion()) return { ...DEFAULT_SETTINGS };
  return { ...DEFAULT_SETTINGS, chatRowHover: false, chatRowPress: false, moreAnimation: false };
}

/** The right sidebar slide needs its own switch and the master animation switch both on. */
export function isSidebarSlideEnabled(
  s: Pick<PolishSettings, 'sidebarAnimation' | 'moreAnimation'>,
): boolean {
  return s.sidebarAnimation && s.moreAnimation;
}

export interface SidebarBackground {
  dataUrl: string;
  dimOpacity: number;
  blurPx?: number;
}

export type RightSidebarBackground = SidebarBackground;

export const STORAGE_KEYS = {
  SETTINGS: 'mui_plus_settings',
  RIGHT_SIDEBAR_BG: 'mui_plus_rs_bg',
  LEFT_SIDEBAR_BG: 'mui_plus_ls_bg',
} as const;

function getStorage(): chrome.storage.LocalStorageArea | null {
  try {
    if (typeof chrome === 'undefined') return null;
    // In real Chrome, an invalidated extension runtime loses `chrome.runtime.id`
    if (chrome.runtime !== undefined && !chrome.runtime.id) return null;
    if (chrome.storage?.local) {
      return chrome.storage.local;
    }
  } catch {
    return null;
  }
  return null;
}

function mergeSettings(raw: unknown): PolishSettings {
  const defaults = getDefaultSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<PolishSettings>;
  // Settings saved before the master animation switch existed have no `moreAnimation` key. For people
  // who ask their system for less motion, the old CSS already suppressed hover and press movement, so
  // their stored `true` values were never an explicit choice; keep them off until they opt in.
  const legacyReducedMotion = prefersReducedMotion() && typeof obj.moreAnimation !== 'boolean';
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : defaults.enabled,
    skin: SKIN_IDS.find((id) => id === obj.skin) ?? defaults.skin,
    topBarMode:
      obj.topBarMode === 'visible' || obj.topBarMode === 'auto-hide' || obj.topBarMode === 'hidden'
        ? obj.topBarMode
        : defaults.topBarMode,
    privacyMode:
      obj.privacyMode === 'off' || obj.privacyMode === 'auto' || obj.privacyMode === 'on'
        ? obj.privacyMode
        : defaults.privacyMode,
    privacyBlurOnFocusLoss:
      typeof obj.privacyBlurOnFocusLoss === 'boolean'
        ? obj.privacyBlurOnFocusLoss
        : defaults.privacyBlurOnFocusLoss,
    privacyIdleSeconds: normalizeIdleSeconds(obj.privacyIdleSeconds),
    readingWidth:
      obj.readingWidth === 'full' ||
      obj.readingWidth === 'comfortable' ||
      obj.readingWidth === 'compact'
        ? obj.readingWidth
        : defaults.readingWidth,
    chatRowHover: legacyReducedMotion
      ? false
      : typeof obj.chatRowHover === 'boolean'
        ? obj.chatRowHover
        : defaults.chatRowHover,
    hoverIntensity:
      obj.hoverIntensity === 'subtle' ||
      obj.hoverIntensity === 'medium' ||
      obj.hoverIntensity === 'snappy'
        ? obj.hoverIntensity
        : defaults.hoverIntensity,
    chatRowPress: legacyReducedMotion
      ? false
      : typeof obj.chatRowPress === 'boolean'
        ? obj.chatRowPress
        : defaults.chatRowPress,
    moreAnimation:
      typeof obj.moreAnimation === 'boolean' ? obj.moreAnimation : defaults.moreAnimation,
    sidebarAnimation:
      typeof obj.sidebarAnimation === 'boolean' ? obj.sidebarAnimation : defaults.sidebarAnimation,
    leftSidebarCollapsed:
      typeof obj.leftSidebarCollapsed === 'boolean'
        ? obj.leftSidebarCollapsed
        : defaults.leftSidebarCollapsed,
    instantType: typeof obj.instantType === 'boolean' ? obj.instantType : defaults.instantType,
    enterForNewline:
      typeof obj.enterForNewline === 'boolean' ? obj.enterForNewline : defaults.enterForNewline,
    likeConfirm: typeof obj.likeConfirm === 'boolean' ? obj.likeConfirm : defaults.likeConfirm,
    customStickers:
      typeof obj.customStickers === 'boolean' ? obj.customStickers : defaults.customStickers,
    realStickers: typeof obj.realStickers === 'boolean' ? obj.realStickers : defaults.realStickers,
    mediaLightbox:
      typeof obj.mediaLightbox === 'boolean' ? obj.mediaLightbox : defaults.mediaLightbox,
    rightSidebarPreferredOpen:
      typeof obj.rightSidebarPreferredOpen === 'boolean'
        ? obj.rightSidebarPreferredOpen
        : obj.rightSidebarPreferredOpen === null
          ? null
          : defaults.rightSidebarPreferredOpen,
    rightClickMenus:
      typeof obj.rightClickMenus === 'boolean' ? obj.rightClickMenus : defaults.rightClickMenus,
    nativePolish: typeof obj.nativePolish === 'boolean' ? obj.nativePolish : defaults.nativePolish,
    threadShortcuts:
      typeof obj.threadShortcuts === 'boolean' ? obj.threadShortcuts : defaults.threadShortcuts,
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function getElectronUxStorage(): any {
  try {
    return typeof window !== 'undefined' ? (window as any).messengerApp?.uxStorage : null;
  } catch {
    return null;
  }
}

function getElectronDesktopApi(): any {
  try {
    return typeof window !== 'undefined' ? (window as any).desktopApi : null;
  } catch {
    return null;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function getSettings(): Promise<PolishSettings> {
  const uxStorage = getElectronUxStorage();
  if (uxStorage) {
    try {
      return mergeSettings(await uxStorage.getSettings());
    } catch {
      return getDefaultSettings();
    }
  }
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.getUxSettings) {
    try {
      return mergeSettings(await desktopApi.getUxSettings());
    } catch {
      return getDefaultSettings();
    }
  }
  const storage = getStorage();
  if (!storage) return getDefaultSettings();
  try {
    const result = await storage.get(STORAGE_KEYS.SETTINGS);
    return mergeSettings(result[STORAGE_KEYS.SETTINGS]);
  } catch {
    return getDefaultSettings();
  }
}

async function applySettingsPatch(patch: Partial<PolishSettings>): Promise<PolishSettings> {
  const uxStorage = getElectronUxStorage();
  if (uxStorage) {
    try {
      return mergeSettings(await uxStorage.saveSettings(patch));
    } catch {
      return mergeSettings({ ...getDefaultSettings(), ...patch });
    }
  }
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.saveUxSettings) {
    try {
      return mergeSettings(await desktopApi.saveUxSettings(patch));
    } catch {
      return mergeSettings({ ...getDefaultSettings(), ...patch });
    }
  }
  const storage = getStorage();
  if (storage) {
    try {
      const result = await storage.get(STORAGE_KEYS.SETTINGS);
      const next = mergeSettings({ ...mergeSettings(result[STORAGE_KEYS.SETTINGS]), ...patch });
      await storage.set({ [STORAGE_KEYS.SETTINGS]: next });
      return next;
    } catch {
      // The context may be invalidated after an extension reload. After a failed read nothing is
      // written: saving the patch on top of defaults would wipe every other setting.
    }
  }
  return mergeSettings({ ...getDefaultSettings(), ...patch });
}

let saveQueue: Promise<unknown> = Promise.resolve();

/** Saves run one at a time: each one reads, merges and writes, so overlapping saves would drop changes. */
export function saveSettings(patch: Partial<PolishSettings>): Promise<PolishSettings> {
  const run = saveQueue.then(() => applySettingsPatch(patch));
  saveQueue = run;
  return run;
}

export function subscribeSettings(cb: (next: PolishSettings) => void): () => void {
  const uxStorage = getElectronUxStorage();
  if (uxStorage?.onSettingsChanged) {
    return uxStorage.onSettingsChanged((next: unknown) => cb(mergeSettings(next)));
  }
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.onUxSettingsChanged) {
    return desktopApi.onUxSettingsChanged((next: unknown) => cb(mergeSettings(next)));
  }
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
      return () => {};
    }
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName !== 'local') return;
      if (STORAGE_KEYS.SETTINGS in changes) {
        cb(mergeSettings(changes[STORAGE_KEYS.SETTINGS].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      try {
        chrome.storage.onChanged.removeListener(listener);
      } catch {
        // Ignore invalidated context on teardown
      }
    };
  } catch {
    return () => {};
  }
}

/**
 * The wallpaper is placed inside `url("...")` in a stylesheet, so only a plain base64 raster image
 * is accepted: no quotes, parentheses, spaces, backslashes or line breaks that could end the string.
 */
const WALLPAPER_DATA_URL_RX =
  /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/_-]+={0,2}$/;

function normalizeSidebarBg(raw: unknown): SidebarBackground | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SidebarBackground>;
  if (typeof obj.dataUrl !== 'string' || !WALLPAPER_DATA_URL_RX.test(obj.dataUrl)) {
    return null;
  }
  const rawDim =
    typeof obj.dimOpacity === 'number' && Number.isFinite(obj.dimOpacity) ? obj.dimOpacity : 0.4;
  const dimOpacity = Math.min(0.85, Math.max(0, Math.round(rawDim * 100) / 100));
  const rawBlur = typeof obj.blurPx === 'number' && Number.isFinite(obj.blurPx) ? obj.blurPx : 0;
  const blurPx = Math.min(16, Math.max(0, Math.round(rawBlur)));
  return blurPx > 0
    ? { dataUrl: obj.dataUrl, dimOpacity, blurPx }
    : { dataUrl: obj.dataUrl, dimOpacity };
}

async function getSidebarBgByKey(key: string): Promise<SidebarBackground | null> {
  const side = key === STORAGE_KEYS.LEFT_SIDEBAR_BG ? 'left' : 'right';
  const uxStorage = getElectronUxStorage();
  if (uxStorage?.getBg) {
    try {
      return normalizeSidebarBg(await uxStorage.getBg(side));
    } catch {
      return null;
    }
  }
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.getSidebarBg) {
    try {
      return normalizeSidebarBg(await desktopApi.getSidebarBg(side));
    } catch {
      return null;
    }
  }
  const storage = getStorage();
  if (!storage) return null;
  try {
    const result = await storage.get(key);
    return normalizeSidebarBg(result[key]);
  } catch {
    return null;
  }
}

async function saveSidebarBgByKey(key: string, bg: SidebarBackground): Promise<void> {
  const normalized = normalizeSidebarBg(bg);
  if (!normalized) return;
  const side = key === STORAGE_KEYS.LEFT_SIDEBAR_BG ? 'left' : 'right';
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.saveSidebarBg) {
    try {
      await desktopApi.saveSidebarBg(side, normalized);
    } catch {
      // ignore
    }
    return;
  }
  const storage = getStorage();
  if (storage) {
    try {
      await storage.set({ [key]: normalized });
    } catch {
      // Ignore invalidated extension context after reload
    }
  }
}

async function clearSidebarBgByKey(key: string): Promise<void> {
  const side = key === STORAGE_KEYS.LEFT_SIDEBAR_BG ? 'left' : 'right';
  const desktopApi = getElectronDesktopApi();
  if (desktopApi?.clearSidebarBg) {
    try {
      await desktopApi.clearSidebarBg(side);
    } catch {
      // ignore
    }
    return;
  }
  const storage = getStorage();
  if (storage) {
    try {
      await storage.remove(key);
    } catch {
      // Ignore invalidated extension context after reload
    }
  }
}

function subscribeSidebarBgByKey(
  key: string,
  cb: (bg: SidebarBackground | null) => void,
): () => void {
  const side = key === STORAGE_KEYS.LEFT_SIDEBAR_BG ? 'left' : 'right';
  const uxStorage = getElectronUxStorage();
  if (uxStorage?.onBgChanged) {
    return uxStorage.onBgChanged((payload: { side: string; bg: unknown }) => {
      if (payload?.side === side) cb(normalizeSidebarBg(payload.bg));
    });
  }
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
      return () => {};
    }
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName !== 'local') return;
      if (key in changes) {
        cb(normalizeSidebarBg(changes[key].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      try {
        chrome.storage.onChanged.removeListener(listener);
      } catch {
        // Ignore invalidated context on teardown
      }
    };
  } catch {
    return () => {};
  }
}

export function getRightSidebarBg(): Promise<SidebarBackground | null> {
  return getSidebarBgByKey(STORAGE_KEYS.RIGHT_SIDEBAR_BG);
}

export function saveRightSidebarBg(bg: SidebarBackground): Promise<void> {
  return saveSidebarBgByKey(STORAGE_KEYS.RIGHT_SIDEBAR_BG, bg);
}

export function clearRightSidebarBg(): Promise<void> {
  return clearSidebarBgByKey(STORAGE_KEYS.RIGHT_SIDEBAR_BG);
}

export function subscribeRightSidebarBg(cb: (bg: SidebarBackground | null) => void): () => void {
  return subscribeSidebarBgByKey(STORAGE_KEYS.RIGHT_SIDEBAR_BG, cb);
}

export function getLeftSidebarBg(): Promise<SidebarBackground | null> {
  return getSidebarBgByKey(STORAGE_KEYS.LEFT_SIDEBAR_BG);
}

export function saveLeftSidebarBg(bg: SidebarBackground): Promise<void> {
  return saveSidebarBgByKey(STORAGE_KEYS.LEFT_SIDEBAR_BG, bg);
}

export function clearLeftSidebarBg(): Promise<void> {
  return clearSidebarBgByKey(STORAGE_KEYS.LEFT_SIDEBAR_BG);
}

export function subscribeLeftSidebarBg(cb: (bg: SidebarBackground | null) => void): () => void {
  return subscribeSidebarBgByKey(STORAGE_KEYS.LEFT_SIDEBAR_BG, cb);
}
