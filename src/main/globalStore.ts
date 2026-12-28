import { app } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, BgSide, SerializedStickerRecord } from '../shared/ipcContracts';
import {
  applyMultiServiceSettings,
  migrateProfiles,
  type ProfileRecord,
  SERVICE_MESSENGER,
} from '../shared/serviceModel';
import {
  DEFAULT_SETTINGS as DEFAULT_UX_SETTINGS,
  SKIN_IDS,
  normalizeIdleSeconds,
  type PolishSettings,
  type SidebarBackground,
} from '../shared/settings';
import { decryptSensitiveString, encryptSensitiveString } from './security';

const WALLPAPER_DATA_URL_RX =
  /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/_-]+={0,2}$/;

const STICKER_LIMIT = 300;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  windowBounds: { width: 1200, height: 800 },
  startMinimized: false,
  autoLaunch: false,
  minimizeToTray: true,
  globalHotkey: 'Ctrl+Shift+M',
  currentTheme: 'default',
  isDarkMode: true,
  alwaysOnTop: false,
  blockSeen: false,
  blockTyping: false,
  appLockEnabled: false,
  appLockHash: '',
  appLockTimeout: 5,
  sleepBackgroundProfiles: true,
  backgroundSleepMinutes: 10,
  activeService: SERVICE_MESSENGER,
  lastProfileByService: {
    messenger: null,
    discord: null,
  },
  exclusiveService: true,
};

function getUserDataDir(): string {
  return app.getPath('userData');
}

function getSettingsPath(): string {
  return path.join(getUserDataDir(), 'settings.json');
}

function getProfilesPath(): string {
  return path.join(getUserDataDir(), 'profiles.json');
}

function getUxSettingsPath(): string {
  return path.join(getUserDataDir(), 'ux-settings.json');
}

function getWallpapersDir(): string {
  return path.join(getUserDataDir(), 'wallpapers');
}

function getStickersDir(): string {
  return path.join(getUserDataDir(), 'stickers');
}

export function normalizeAppSettings(raw: Partial<AppSettings> = {}): AppSettings {
  return applyMultiServiceSettings(raw, { ...DEFAULT_APP_SETTINGS, ...raw }) as AppSettings;
}

export function loadAppSettings(): AppSettings {
  try {
    const rawText = fs.readFileSync(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(rawText) as Partial<AppSettings>;
    const normalized = normalizeAppSettings(parsed);
    if (normalized.appLockHash) {
      normalized.appLockHash = decryptSensitiveString(normalized.appLockHash);
    }
    return normalized;
  } catch {
    return normalizeAppSettings({});
  }
}

export function saveAppSettings(data: AppSettings): void {
  try {
    const normalized = normalizeAppSettings(data);
    const toWrite: AppSettings = {
      ...normalized,
      appLockHash: normalized.appLockHash ? encryptSensitiveString(normalized.appLockHash) : '',
    };
    fs.writeFileSync(getSettingsPath(), JSON.stringify(toWrite, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function loadProfiles(): ProfileRecord[] {
  try {
    const rawText = fs.readFileSync(getProfilesPath(), 'utf8');
    const parsed = JSON.parse(rawText);
    const { profiles, changed } = migrateProfiles(parsed);
    if (profiles.length > 0) {
      if (changed) saveProfiles(profiles);
      return profiles;
    }
  } catch {
    // first run or missing file
  }
  const id = Date.now().toString();
  const initial: ProfileRecord[] = [
    {
      id,
      name: 'Nick 1',
      service: SERVICE_MESSENGER,
      partition: `persist:nick_${id}`,
      avatar: null,
    },
  ];
  saveProfiles(initial);
  return initial;
}

export function saveProfiles(list: unknown): ProfileRecord[] {
  const { profiles } = migrateProfiles(list);
  try {
    fs.writeFileSync(getProfilesPath(), JSON.stringify(profiles, null, 2), 'utf8');
  } catch {
    // ignore
  }
  return profiles;
}

function mergeUxSettings(raw: unknown): PolishSettings {
  const defaults = { ...DEFAULT_UX_SETTINGS };
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<PolishSettings>;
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
    chatRowHover: typeof obj.chatRowHover === 'boolean' ? obj.chatRowHover : defaults.chatRowHover,
    hoverIntensity:
      obj.hoverIntensity === 'subtle' ||
      obj.hoverIntensity === 'medium' ||
      obj.hoverIntensity === 'snappy'
        ? obj.hoverIntensity
        : defaults.hoverIntensity,
    chatRowPress: typeof obj.chatRowPress === 'boolean' ? obj.chatRowPress : defaults.chatRowPress,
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
      typeof obj.rightSidebarPreferredOpen === 'boolean' || obj.rightSidebarPreferredOpen === null
        ? obj.rightSidebarPreferredOpen
        : defaults.rightSidebarPreferredOpen,
    rightClickMenus:
      typeof obj.rightClickMenus === 'boolean' ? obj.rightClickMenus : defaults.rightClickMenus,
    nativePolish: typeof obj.nativePolish === 'boolean' ? obj.nativePolish : defaults.nativePolish,
    threadShortcuts:
      typeof obj.threadShortcuts === 'boolean' ? obj.threadShortcuts : defaults.threadShortcuts,
  };
}

export function loadUxSettings(): PolishSettings {
  try {
    const rawText = fs.readFileSync(getUxSettingsPath(), 'utf8');
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed._v131TopBarHidden) {
      parsed.topBarMode = 'hidden';
      parsed._v131TopBarHidden = true;
      fs.writeFileSync(getUxSettingsPath(), JSON.stringify(parsed, null, 2), 'utf8');
    }
    return mergeUxSettings(parsed);
  } catch {
    return mergeUxSettings({});
  }
}

export function saveUxSettingsPatch(patch: Partial<PolishSettings>): PolishSettings {
  const current = loadUxSettings();
  const next = mergeUxSettings({ ...current, ...patch });
  try {
    fs.writeFileSync(
      getUxSettingsPath(),
      JSON.stringify({ ...next, _v131TopBarHidden: true }, null, 2),
      'utf8',
    );
  } catch {
    // ignore
  }
  return next;
}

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

export function loadSidebarBg(side: BgSide): SidebarBackground | null {
  try {
    const filePath = path.join(getWallpapersDir(), `${side}.json`);
    const raw = fs.readFileSync(filePath, 'utf8');
    return normalizeSidebarBg(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSidebarBg(side: BgSide, bg: SidebarBackground): SidebarBackground | null {
  const normalized = normalizeSidebarBg(bg);
  if (!normalized) return null;
  try {
    fs.mkdirSync(getWallpapersDir(), { recursive: true });
    fs.writeFileSync(
      path.join(getWallpapersDir(), `${side}.json`),
      JSON.stringify(normalized),
      'utf8',
    );
  } catch {
    // ignore
  }
  return normalized;
}

export function clearSidebarBg(side: BgSide): void {
  try {
    fs.rmSync(path.join(getWallpapersDir(), `${side}.json`), { force: true });
  } catch {
    // ignore
  }
}

interface StickerMeta {
  id: string;
  mime: string;
  width: number;
  height: number;
  createdAt: number;
}

function readStickerIndex(): StickerMeta[] {
  try {
    const raw = fs.readFileSync(path.join(getStickersDir(), 'index.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StickerMeta[]) : [];
  } catch {
    return [];
  }
}

function writeStickerIndex(list: StickerMeta[]): void {
  fs.mkdirSync(getStickersDir(), { recursive: true });
  fs.writeFileSync(path.join(getStickersDir(), 'index.json'), JSON.stringify(list), 'utf8');
}

export function listStickers(): SerializedStickerRecord[] {
  const dir = getStickersDir();
  const metas = readStickerIndex().sort((a, b) => b.createdAt - a.createdAt);
  const out: SerializedStickerRecord[] = [];
  for (const meta of metas) {
    try {
      const data = fs.readFileSync(path.join(dir, `${meta.id}.bin`));
      out.push({
        id: meta.id,
        dataBase64: data.toString('base64'),
        mime: meta.mime || 'image/png',
        width: meta.width,
        height: meta.height,
        createdAt: meta.createdAt,
      });
    } catch {
      // skip missing blob
    }
  }
  return out;
}

export function addSticker(input: {
  dataBase64: string;
  mime: string;
  width: number;
  height: number;
}): SerializedStickerRecord {
  const dir = getStickersDir();
  fs.mkdirSync(dir, { recursive: true });
  const metas = readStickerIndex();
  if (metas.length >= STICKER_LIMIT) {
    // Evict oldest to stay within limit
    const sorted = [...metas].sort((a, b) => a.createdAt - b.createdAt);
    const oldest = sorted[0];
    if (oldest) removeSticker(oldest.id);
  }
  const id = crypto.randomUUID();
  const createdAt = Date.now();
  const meta: StickerMeta = {
    id,
    mime: input.mime || 'image/png',
    width: Math.max(1, Math.round(input.width)),
    height: Math.max(1, Math.round(input.height)),
    createdAt,
  };
  const buf = Buffer.from(input.dataBase64, 'base64');
  fs.writeFileSync(path.join(dir, `${id}.bin`), buf);
  const nextMetas = [meta, ...readStickerIndex()];
  writeStickerIndex(nextMetas);
  return {
    ...meta,
    dataBase64: input.dataBase64,
  };
}

export function removeSticker(id: string): void {
  const safeId = path.basename(String(id || ''));
  if (!safeId) return;
  try {
    fs.rmSync(path.join(getStickersDir(), `${safeId}.bin`), { force: true });
  } catch {
    // ignore
  }
  const next = readStickerIndex().filter((m) => m.id !== safeId);
  try {
    writeStickerIndex(next);
  } catch {
    // ignore
  }
}
