import {
  app,
  BrowserView,
  BrowserWindow,
  clipboard,
  dialog,
  Menu,
  MenuItem,
  nativeImage,
  nativeTheme,
  session,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, SettingsPanelState } from '../shared/ipcContracts';
import { IPC_CHANNELS } from '../shared/ipcContracts';
import {
  getOtherService,
  getServiceHomeUrl,
  getServiceUserAgent,
  normalizeService,
  type ProfileRecord,
  SERVICE_DISCORD,
  SERVICE_MESSENGER,
  type ServiceType,
} from '../shared/serviceModel';
import { setupDownloadHandler } from './downloadManager';
import { loadUxSettings, saveAppSettings } from './globalStore';
import type { PrivacyController } from './privacyNetwork';
import {
  isExternalWebUrl,
  isInAppPopupUrl,
  isMessengerLoginCompleteUrl,
  isOAuthPopupUrl,
  isTrustedPermissionUrl,
} from './security';

const APP_NAME = 'Messenger';
const LEFT_SIDEBAR = 52;
const RIGHT_SIDEBAR = 42;

const PROFILE_SESSION_STORAGES: Array<
  | 'cookies'
  | 'localstorage'
  | 'cachestorage'
  | 'indexdb'
  | 'shadercache'
  | 'websql'
  | 'serviceworkers'
> = [
  'cookies',
  'localstorage',
  'cachestorage',
  'indexdb',
  'shadercache',
  'websql',
  'serviceworkers',
];

const MESSENGER_UNREAD_SELECTORS = [
  '[data-testid="MWJewelThreadListUnread"]',
  '[aria-label*="unread"]',
  '[aria-label*="ch\u01b0a \u0111\u1ecdc"]',
  'span.pq6dq46d',
];

export function parseUnreadCountFromTitle(title: string): number | null {
  const match = String(title || '').match(/\((\d+)\)/);
  return match ? parseInt(match[1], 10) : null;
}

function buildMessengerUnreadObserverScript(): string {
  return `
    (function() {
      if (window.__messengerUnreadObserverInstalled) return;
      window.__messengerUnreadObserverInstalled = true;

      ${parseUnreadCountFromTitle.toString()}
      var unreadSelectors = ${JSON.stringify(MESSENGER_UNREAD_SELECTORS)};
      var lastSignature = '';
      var pendingTimer = null;

      function readUnreadCount() {
        var titleCount = parseUnreadCountFromTitle(document.title);
        if (titleCount !== null) return titleCount;
        var total = 0;
        unreadSelectors.forEach(function(selector) {
          document.querySelectorAll(selector).forEach(function(node) {
            var source = node.textContent || node.getAttribute('aria-label') || '';
            var match = source.match(/\\d+/);
            if (match) {
              var n = parseInt(match[0], 10);
              if (!isNaN(n)) total += n;
            }
          });
        });
        return total;
      }

      function report(reason) {
        var count = readUnreadCount();
        var title = document.title || '';
        var signature = reason + '|' + count + '|' + title;
        if (signature === lastSignature) return;
        lastSignature = signature;
        if (window.messengerApp && typeof window.messengerApp.reportUnreadSignal === 'function') {
          window.messengerApp.reportUnreadSignal({ reason: reason, count: count, title: title, messageInfo: null });
        }
      }

      function scheduleReport(reason) {
        clearTimeout(pendingTimer);
        pendingTimer = setTimeout(function() { report(reason); }, 250);
      }

      var titleElement = document.querySelector('title');
      if (titleElement) {
        new MutationObserver(function() { scheduleReport('title'); }).observe(titleElement, {
          childList: true,
          characterData: true,
          subtree: true
        });
      }
      if (document.body) {
        new MutationObserver(function() { scheduleReport('dom'); }).observe(document.body, {
          childList: true,
          subtree: true
        });
      }
      report('init');
    })();
  `;
}

function buildDiscordUnreadObserverScript(): string {
  return `
    (function() {
      if (window.__discordUnreadObserverInstalled) return;
      window.__discordUnreadObserverInstalled = true;

      ${parseUnreadCountFromTitle.toString()}
      var lastSig = '';
      var timer = null;

      function readDiscordUnread() {
        var titleCount = parseUnreadCountFromTitle(document.title);
        if (titleCount !== null) return titleCount;
        var badges = document.querySelectorAll('[class*="numberBadge"], [class*="lowerBadge"] [class*="base"]');
        var total = 0;
        badges.forEach(function(el) {
          var n = parseInt((el.textContent || '').trim(), 10);
          if (!isNaN(n)) total += n;
        });
        return total;
      }

      function report(reason) {
        var count = readDiscordUnread();
        var title = document.title || '';
        var sig = count + '|' + title;
        if (sig === lastSig) return;
        lastSig = sig;
        if (window.messengerApp && typeof window.messengerApp.reportUnreadSignal === 'function') {
          window.messengerApp.reportUnreadSignal({ reason: reason, count: count, title: title, messageInfo: null });
        }
      }

      function schedule(reason) {
        clearTimeout(timer);
        timer = setTimeout(function() { report(reason); }, 300);
      }

      var titleEl = document.querySelector('title');
      if (titleEl) {
        new MutationObserver(function() { schedule('title'); }).observe(titleEl, {
          childList: true,
          characterData: true,
          subtree: true
        });
      }
      report('init');
    })();
  `;
}

function buildMessengerProfileAvatarScript(): string {
  return `
    (function() {
      function normalizeUrl(url) {
        if (!url) return null;
        try { return new URL(url, location.href).href; } catch { return null; }
      }
      function isAvatarUrl(url) {
        return !!url && (
          url.includes('scontent') || url.includes('fbcdn') ||
          url.includes('platform-lookaside') || url.includes('graph.facebook.com')
        );
      }
      function imageFromElement(element) {
        if (!element) return null;
        var img = element.querySelector && element.querySelector('img[src]');
        var src = normalizeUrl(img && img.getAttribute('src'));
        if (isAvatarUrl(src)) return src;
        var image = element.querySelector && element.querySelector('svg image');
        var href = normalizeUrl(image && (image.getAttribute('xlink:href') || image.getAttribute('href')));
        if (isAvatarUrl(href)) return href;
        return null;
      }
      var candidates = [
        'a[href*="/me/"]', 'a[aria-label*="profile" i]', 'a[aria-label*="trang cá nhân" i]',
        'div[aria-label*="account" i]', 'div[aria-label*="tài khoản" i]', '[data-testid*="profile"]'
      ];
      for (var c = 0; c < candidates.length; c += 1) {
        var elements = document.querySelectorAll(candidates[c]);
        for (var j = 0; j < elements.length; j += 1) {
          var found = imageFromElement(elements[j]);
          if (found) return found;
        }
      }
      return null;
    })();
  `;
}

let cachedUxRevampBundle: string | null = null;
function getUxRevampBundleSource(): string {
  if (cachedUxRevampBundle !== null) return cachedUxRevampBundle;
  try {
    cachedUxRevampBundle = fs.readFileSync(
      path.join(__dirname, '../ux-revamp/ux-revamp.js'),
      'utf8',
    );
  } catch {
    cachedUxRevampBundle = '';
  }
  return cachedUxRevampBundle;
}

export function installDevToolsPolicy(contents: Electron.WebContents): void {
  if (app.isPackaged) {
    contents.on('before-input-event', (event, input) => {
      if (input.key === 'F12' || (input.control && input.shift && input.key === 'I')) {
        event.preventDefault();
      }
    });
    contents.on('devtools-opened', () => contents.closeDevTools());
  } else {
    contents.on('before-input-event', (_event, input) => {
      if (input.key === 'F12' || (input.control && input.shift && input.key === 'I')) {
        contents.toggleDevTools();
      }
    });
  }
}

export function createBadgeIcon(count: number): Electron.NativeImage {
  const size = 18;
  const text = count > 9 ? '9+' : String(count);
  const fontSize = count > 9 ? 9 : 11;
  const svg = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#e74c3c"/>
      <text x="${size / 2}" y="${size / 2 + fontSize / 3}"
            text-anchor="middle" fill="white"
            font-size="${fontSize}" font-weight="bold"
            font-family="Arial, sans-serif">${text}</text>
    </svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
  );
}

export class WindowManager {
  mainWindow: BrowserWindow | null = null;
  settingsWindow: BrowserWindow | null = null;
  activeProfileId: string | null = null;
  browserViewVisible = true;
  isQuitting = false;
  unreadCount = 0;

  profileUnreadCounts: Record<string, number> = {};
  profileNames: Record<string, string> = {};
  profilePartitions: Record<string, string> = {};
  profileServices: Record<string, ServiceType> = {};
  views: Record<string, BrowserView> = {};
  webContentsProfiles = new Map<number, string>();
  profileSleepTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private settings: AppSettings;
  private privacy: PrivacyController;
  private getUpdaterState: () => SettingsPanelState['update'];
  private onTrayUpdate: () => void;

  constructor(opts: {
    settings: AppSettings;
    privacy: PrivacyController;
    getUpdaterState: () => SettingsPanelState['update'];
    onTrayUpdate: () => void;
  }) {
    this.settings = opts.settings;
    this.privacy = opts.privacy;
    this.getUpdaterState = opts.getUpdaterState;
    this.onTrayUpdate = opts.onTrayUpdate;
  }

  getPartitionWebPreferences(partition: string, service: ServiceType): Electron.WebPreferences {
    const svc = normalizeService(service);
    return {
      partition,
      preload: path.join(__dirname, '../preload/servicePreload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      additionalArguments: [`--mp-service=${svc}`],
    };
  }

  isMessengerAwayModeActive(): boolean {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return false;
    return !this.mainWindow.isVisible() || this.mainWindow.isMinimized();
  }

  getActiveWebContents(): Electron.WebContents | null {
    if (!this.activeProfileId || !this.views[this.activeProfileId]) return null;
    return this.views[this.activeProfileId].webContents;
  }

  getSettingsPanelState(): SettingsPanelState {
    const upd = this.getUpdaterState();
    return {
      appName: APP_NAME,
      version: app.getVersion(),
      update: upd,
      settings: {
        autoLaunch: !!this.settings.autoLaunch,
        minimizeToTray: !!this.settings.minimizeToTray,
        sleepBackgroundProfiles: !!this.settings.sleepBackgroundProfiles,
        exclusiveService: this.settings.exclusiveService !== false,
        activeService: normalizeService(this.settings.activeService),
        blockSeen: !!this.settings.blockSeen,
        blockTyping: !!this.settings.blockTyping,
      },
      uxSettings: loadUxSettings(),
    };
  }

  sendSettingsPanelState(): void {
    if (!this.settingsWindow || this.settingsWindow.isDestroyed()) return;
    this.settingsWindow.webContents.send(
      IPC_CHANNELS.EVT_SETTINGS_STATE,
      this.getSettingsPanelState(),
    );
  }

  broadcastToProfileViews(channel: string, payload: unknown): void {
    Object.values(this.views).forEach((view) => {
      if (view?.webContents && !view.webContents.isDestroyed()) {
        view.webContents.send(channel, payload);
      }
    });
  }

  updateViewBounds(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    if (!this.activeProfileId || !this.views[this.activeProfileId]) return;
    const bounds = this.mainWindow.getContentBounds();
    this.views[this.activeProfileId].setBounds({
      x: LEFT_SIDEBAR,
      y: 0,
      width: Math.max(bounds.width - LEFT_SIDEBAR - RIGHT_SIDEBAR, 0),
      height: Math.max(bounds.height, 0),
    });
  }

  attachActiveView(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    if (this.browserViewVisible && this.activeProfileId && this.views[this.activeProfileId]) {
      this.mainWindow.setBrowserView(this.views[this.activeProfileId]);
      this.updateViewBounds();
    } else {
      this.mainWindow.setBrowserView(null);
    }
  }

  hideAllViews(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    this.mainWindow.setBrowserView(null);
  }

  destroyView(profileId: string): void {
    const view = this.views[profileId];
    if (!view) return;
    try {
      if (
        this.mainWindow &&
        !this.mainWindow.isDestroyed() &&
        this.mainWindow.getBrowserView() === view
      ) {
        this.mainWindow.setBrowserView(null);
      }
    } catch {
      // ignore
    }
    try {
      if (view.webContents && !view.webContents.isDestroyed()) {
        (view.webContents as unknown as { destroy?: () => void }).destroy?.();
      }
    } catch {
      // ignore
    }
    delete this.views[profileId];
  }

  destroyAllViews(): void {
    Object.keys(this.views).forEach((id) => this.destroyView(id));
    this.profileSleepTimers.forEach((timer) => clearTimeout(timer));
    this.profileSleepTimers.clear();
  }

  destroyViewsByService(service: ServiceType): void {
    const target = normalizeService(service);
    Object.keys(this.views).forEach((profileId) => {
      const svc = normalizeService(this.profileServices[profileId] || SERVICE_MESSENGER);
      if (svc !== target) return;
      this.clearProfileSleepTimer(profileId);
      this.destroyView(profileId);
    });
  }

  clearProfileSleepTimer(profileId: string): void {
    const timerId = this.profileSleepTimers.get(profileId);
    if (timerId) clearTimeout(timerId);
    this.profileSleepTimers.delete(profileId);
  }

  scheduleProfileSleep(profileId: string): void {
    this.clearProfileSleepTimer(profileId);
    if (
      !this.settings.sleepBackgroundProfiles ||
      !profileId ||
      profileId === this.activeProfileId ||
      !this.views[profileId]
    ) {
      return;
    }
    const minutes = Math.max(1, Number(this.settings.backgroundSleepMinutes || 10));
    const timerId = setTimeout(() => {
      if (
        this.settings.sleepBackgroundProfiles &&
        profileId !== this.activeProfileId &&
        this.views[profileId]
      ) {
        this.destroyView(profileId);
      }
      this.profileSleepTimers.delete(profileId);
    }, minutes * 60 * 1000);
    timerId.unref?.();
    this.profileSleepTimers.set(profileId, timerId);
  }

  updateBadge(count: number): void {
    this.unreadCount = count;
    if (this.mainWindow && !this.mainWindow.isDestroyed() && process.platform === 'win32') {
      if (count > 0) {
        try {
          this.mainWindow.setOverlayIcon(createBadgeIcon(count), `${count} tin nhắn chưa đọc`);
        } catch {
          this.mainWindow.setOverlayIcon(null, '');
        }
      } else {
        this.mainWindow.setOverlayIcon(null, '');
      }
    }
    this.onTrayUpdate();
  }

  updateProfileUnreadCount(profileId: string, count: number): void {
    if (!profileId || typeof count !== 'number' || Number.isNaN(count)) return;
    const normalizedCount = Math.max(0, count);
    const previousCount = this.profileUnreadCounts[profileId];
    if (this.isMessengerAwayModeActive() && previousCount > 0 && normalizedCount === 0) {
      return;
    }
    if (previousCount === normalizedCount) return;

    this.profileUnreadCounts[profileId] = normalizedCount;
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(IPC_CHANNELS.EVT_PROFILE_BADGE, {
        id: profileId,
        count: normalizedCount,
      });
    }
  }

  async createProfileView(
    profileId: string,
    partition: string,
    service: ServiceType,
  ): Promise<BrowserView> {
    const view = new BrowserView({
      webPreferences: this.getPartitionWebPreferences(partition, service),
    });
    this.views[profileId] = view;
    if (this.activeProfileId === profileId) {
      this.attachActiveView();
    }
    await this.setupWebContents(view.webContents, profileId, partition, { service });
    view.webContents.on('did-fail-load', (_ev, code, desc, url) => {
      console.error('[VIEW FAIL LOAD]', code, desc, url);
    });
    void view.webContents
      .loadURL(getServiceHomeUrl(service), {
        userAgent: getServiceUserAgent(service),
      })
      .catch((err) => {
        console.error('[VIEW LOADURL ERR]', err?.message || err);
      });
    return view;
  }

  private async setupWebContents(
    contents: Electron.WebContents,
    profileId: string,
    partition: string,
    options: { service?: ServiceType; isPopup?: boolean } = {},
  ): Promise<void> {
    const service = normalizeService(
      options.service || (profileId && this.profileServices[profileId]) || SERVICE_MESSENGER,
    );
    const isMessengerService = service === SERVICE_MESSENGER;
    const homeUrl = getServiceHomeUrl(service);
    const userAgent = getServiceUserAgent(service);

    if (profileId) {
      this.profileServices[profileId] = service;
      this.webContentsProfiles.set(contents.id, profileId);
      contents.once('destroyed', () => this.webContentsProfiles.delete(contents.id));
    }

    setupDownloadHandler(contents.session, () => this.mainWindow);
    if (isMessengerService) {
      this.privacy.setupSessionRequestBlocker(contents.session);
      await this.privacy.prepareContents(contents);
    }

    contents.setWindowOpenHandler(({ url }) => {
      if (isInAppPopupUrl(url)) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 1100,
            height: 760,
            minWidth: 420,
            minHeight: 520,
            title: APP_NAME,
            icon: path.join(__dirname, '../../icon.png'),
            backgroundColor: this.settings.isDarkMode ? '#242526' : '#ffffff',
            autoHideMenuBar: true,
            webPreferences: this.getPartitionWebPreferences(partition, service),
          },
        };
      }
      if (isExternalWebUrl(url)) {
        void shell.openExternal(url);
      }
      return { action: 'deny' };
    });

    contents.on('did-create-window', async (childWindow) => {
      const childContents = childWindow.webContents;
      childContents.setUserAgent(userAgent);
      await this.setupWebContents(childContents, profileId, partition, {
        service,
        isPopup: true,
      });

      if (!isMessengerService) return;

      let sawOAuthHost = false;
      const closeCompletedOAuthPopup = (navUrl: string) => {
        if (isOAuthPopupUrl(navUrl)) {
          sawOAuthHost = true;
          return;
        }
        if (!sawOAuthHost || !isMessengerLoginCompleteUrl(navUrl)) return;
        void contents.loadURL(homeUrl, { userAgent });
        setTimeout(() => {
          if (!childWindow.isDestroyed()) childWindow.close();
        }, 500);
      };

      childContents.on('did-navigate', (_ev, navUrl) => closeCompletedOAuthPopup(navUrl));
      childContents.on('did-redirect-navigation', (_ev, navUrl) =>
        closeCompletedOAuthPopup(navUrl),
      );
    });

    contents.on('context-menu', (_event, params) => {
      const menu = new Menu();
      if (params.misspelledWord) {
        for (const suggestion of params.dictionarySuggestions) {
          menu.append(
            new MenuItem({ label: suggestion, click: () => contents.replaceMisspelling(suggestion) }),
          );
        }
        if (params.dictionarySuggestions.length > 0) menu.append(new MenuItem({ type: 'separator' }));
      }
      if (params.selectionText) menu.append(new MenuItem({ label: 'Sao chép', role: 'copy' }));
      if (params.isEditable) {
        menu.append(new MenuItem({ label: 'Dán', role: 'paste' }));
        menu.append(new MenuItem({ label: 'Cắt', role: 'cut' }));
        menu.append(new MenuItem({ label: 'Chọn tất cả', role: 'selectAll' }));
      }
      if (params.linkURL) {
        menu.append(new MenuItem({ type: 'separator' }));
        menu.append(
          new MenuItem({
            label: 'Mở liên kết',
            enabled: isExternalWebUrl(params.linkURL),
            click: () => {
              if (isExternalWebUrl(params.linkURL)) void shell.openExternal(params.linkURL);
            },
          }),
        );
        menu.append(
          new MenuItem({
            label: 'Sao chép liên kết',
            click: () => clipboard.writeText(params.linkURL),
          }),
        );
      }
      if (params.mediaType === 'image') {
        menu.append(new MenuItem({ type: 'separator' }));
        menu.append(new MenuItem({ label: 'Lưu ảnh', click: () => contents.downloadURL(params.srcURL) }));
      }
      menu.append(new MenuItem({ type: 'separator' }));
      menu.append(new MenuItem({ label: 'Tải lại trang', click: () => contents.reload() }));
      menu.append(
        new MenuItem({
          label: 'Quay lại',
          enabled: contents.canGoBack(),
          click: () => contents.goBack(),
        }),
      );
      if (menu.items.length > 0 && this.mainWindow) menu.popup({ window: this.mainWindow });
    });

    contents.on('did-finish-load', async () => {
      if (isMessengerService) {
        // Inject UX Revamp bundle (replaces legacy custom_style.css!)
        const uxSource = getUxRevampBundleSource();
        if (uxSource) {
          void contents.executeJavaScript(uxSource).catch(() => undefined);
        }
        void contents.executeJavaScript(buildMessengerUnreadObserverScript()).catch(() => undefined);
        if (!options.isPopup) {
          setTimeout(() => {
            if (contents.isDestroyed()) return;
            void this.resolveAndSendAvatar(contents, profileId);
          }, 2000);
        }
      } else {
        void contents.executeJavaScript(buildDiscordUnreadObserverScript()).catch(() => undefined);
      }
    });

    contents.on('page-title-updated', (_event, title) => {
      const count = parseUnreadCountFromTitle(title);
      if (count !== null) {
        this.updateProfileUnreadCount(profileId, count);
      }
    });

    installDevToolsPolicy(contents);
  }

  private async resolveAndSendAvatar(
    contents: Electron.WebContents,
    profileId: string,
  ): Promise<void> {
    try {
      let avatarUrl = (await contents.executeJavaScript(buildMessengerProfileAvatarScript())) as
        | string
        | null;
      if (!avatarUrl) {
        const cookies = await contents.session.cookies.get({ name: 'c_user' });
        const uid = cookies && cookies.length > 0 ? cookies[0].value : null;
        if (uid) avatarUrl = `https://graph.facebook.com/${uid}/picture?type=large&redirect=true`;
      }
      if (avatarUrl && this.mainWindow && !this.mainWindow.isDestroyed() && profileId) {
        this.mainWindow.webContents.send(IPC_CHANNELS.EVT_PROFILE_AVATAR, {
          id: profileId,
          avatarUrl,
        });
      }
    } catch {
      // ignore
    }
  }

  createMainWindow(): BrowserWindow {
    const { windowBounds } = this.settings;
    const win = new BrowserWindow({
      width: windowBounds.width || 1200,
      height: windowBounds.height || 800,
      x: windowBounds.x,
      y: windowBounds.y,
      minWidth: 400,
      minHeight: 300,
      title: APP_NAME,
      icon: path.join(__dirname, '../../icon.png'),
      backgroundColor: this.settings.isDarkMode ? '#242526' : '#ffffff',
      show: !this.settings.startMinimized,
      autoHideMenuBar: true,
      titleBarOverlay: false,
      webPreferences: {
        preload: path.join(__dirname, '../preload/shellPreload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    this.mainWindow = win;

    app.on('session-created', (sess) => {
      setupDownloadHandler(sess, () => this.mainWindow);
      this.privacy.setupSessionRequestBlocker(sess);

      sess.setPermissionRequestHandler((webContents, permission, callback, details) => {
        const currentUrl = webContents.getURL();
        const requestingUrl =
          details?.requestingUrl ||
          (details as { securityOrigin?: string } | undefined)?.securityOrigin ||
          currentUrl;
        if (isTrustedPermissionUrl(currentUrl) || isTrustedPermissionUrl(requestingUrl)) {
          const allowed = [
            'media',
            'mediaKeySystem',
            'microphone',
            'camera',
            'clipboard-read',
            'clipboard-sanitized-write',
          ];
          if (allowed.includes(permission)) {
            callback(true);
            return;
          }
        }
        callback(false);
      });

      sess.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
        const currentUrl = webContents?.getURL() || '';
        const requestingUrl = requestingOrigin || details?.requestingUrl || currentUrl;
        if (permission === 'notifications') return false;
        return isTrustedPermissionUrl(currentUrl) || isTrustedPermissionUrl(requestingUrl);
      });
    });

    void win.loadFile(path.join(__dirname, '../shell/index.html'));
    installDevToolsPolicy(win.webContents);

    win.on('focus', () => {
      win.flashFrame(false);
      void this.privacy.updateAllPages();
    });
    win.on('show', () => void this.privacy.updateAllPages());
    win.on('restore', () => void this.privacy.updateAllPages());
    win.on('minimize', () => void this.privacy.updateAllPages());
    win.on('hide', () => void this.privacy.updateAllPages());
    win.on('resize', () => this.updateViewBounds());
    win.on('maximize', () => this.updateViewBounds());
    win.on('unmaximize', () => this.updateViewBounds());

    win.on('close', (event) => {
      if (!this.isQuitting && this.settings.minimizeToTray && process.env.NODE_ENV !== 'test') {
        event.preventDefault();
        win.hide();
        return;
      }
      if (process.env.NODE_ENV === 'test') {
        this.isQuitting = true;
        this.destroyAllViews();
      }
      this.settings.windowBounds = win.getBounds();
      saveAppSettings(this.settings);
    });

    return win;
  }

  showSettingsWindow(): void {
    if (this.settingsWindow && !this.settingsWindow.isDestroyed()) {
      this.settingsWindow.show();
      this.settingsWindow.focus();
      this.sendSettingsPanelState();
      return;
    }

    const win = new BrowserWindow({
      width: 620,
      height: 700,
      resizable: true,
      minimizable: false,
      maximizable: false,
      title: 'Cài đặt Messenger & UX Revamp',
      parent: this.mainWindow || undefined,
      modal: false,
      show: false,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#18181b' : '#ffffff',
      icon: path.join(__dirname, '../../icon.ico'),
      webPreferences: {
        preload: path.join(__dirname, '../preload/shellPreload.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    this.settingsWindow = win;

    win.setMenu(null);
    void win.loadFile(path.join(__dirname, '../settings/settings.html'));
    win.once('ready-to-show', () => {
      if (!this.settingsWindow || this.settingsWindow.isDestroyed()) return;
      this.settingsWindow.show();
      this.sendSettingsPanelState();
    });
    win.on('closed', () => {
      this.settingsWindow = null;
    });
  }

  async clearAppCache(clearSessionData = false): Promise<void> {
    const title = clearSessionData ? 'Dọn cache và đăng xuất tất cả' : 'Dọn cache';
    const message = clearSessionData
      ? 'Thao tác này sẽ xóa cache, cookies và session của tất cả tài khoản. Bạn sẽ cần đăng nhập lại.'
      : 'Thao tác này chỉ xóa cache tạm để giảm dung lượng và xử lý lỗi tải trang. Tài khoản vẫn được giữ đăng nhập.';

    const result = await dialog.showMessageBox({
      type: clearSessionData ? 'warning' : 'question',
      title,
      message,
      buttons: [clearSessionData ? 'Xóa và đăng xuất' : 'Dọn cache', 'Hủy'],
      defaultId: 0,
      cancelId: 1,
    });
    if (result.response !== 0) return;

    const partitions = new Set(Object.values(this.profilePartitions).filter(Boolean));
    try {
      const sessions = [
        session.defaultSession,
        ...[...partitions].map((p) => session.fromPartition(p)),
      ];
      await Promise.all(
        sessions.map(async (sess) => {
          await sess.clearCache();
          if (clearSessionData) {
            await sess.clearStorageData({ storages: PROFILE_SESSION_STORAGES });
            await sess.clearAuthCache();
          }
        }),
      );

      if (clearSessionData) {
        this.destroyAllViews();
        this.profileUnreadCounts = {};
        this.updateBadge(0);
        const activePartition =
          this.activeProfileId && this.profilePartitions[this.activeProfileId];
        if (activePartition && this.mainWindow && !this.mainWindow.isDestroyed()) {
          const service = normalizeService(
            this.profileServices[this.activeProfileId!] || this.settings.activeService,
          );
          await this.createProfileView(this.activeProfileId!, activePartition, service);
          this.attachActiveView();
          void this.privacy.updateAllPages();
        }
      } else {
        Object.values(this.views).forEach((view) => {
          if (view?.webContents && !view.webContents.isDestroyed()) {
            view.webContents.reloadIgnoringCache();
          }
        });
      }

      void dialog.showMessageBox({
        type: 'info',
        title: 'Hoàn tất',
        message: clearSessionData ? 'Đã xóa cache và session.' : 'Đã dọn cache.',
      });
    } catch (error) {
      dialog.showErrorBox(
        'Không thể dọn cache',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async logoutProfile(profile: ProfileRecord): Promise<{ id: string; success: boolean; error?: string }> {
    const { id, partition } = profile;
    const service = normalizeService(profile.service || this.profileServices[id] || SERVICE_MESSENGER);
    if (profile.name) this.profileNames[id] = profile.name;
    this.profileServices[id] = service;

    try {
      if (this.views[id]) this.destroyView(id);
      const sess = session.fromPartition(partition);
      await sess.clearStorageData({ storages: PROFILE_SESSION_STORAGES });
      await sess.clearCache();
      await sess.clearAuthCache();

      await this.createProfileView(id, partition, service);
      if (this.activeProfileId === id) {
        this.attachActiveView();
        void this.privacy.updateAllPages();
      }
      return { id, success: true };
    } catch (err) {
      return { id, success: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}
