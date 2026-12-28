// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { createBackgroundRemoval } from '../bgremoval/client';
import { isExtensionGone } from '../../shared/extensionContext';
import { createRouteGuard, isMessagesRoute, type RouteGuard } from '../core/routeGuard';
import {
  findActiveMainContainer,
  findBubbleGradientLayer,
  findRightSidebarContainer,
  hasMessengerWorkspace,
  isDarkTheme,
} from '../messenger/domDetector';
import { createChatRowEnhancer, type ChatRowEnhancer } from '../polish/chatRowEnhancer';
import {
  createContextMenuController,
  type ContextMenuController,
} from '../polish/contextMenuController';
import { createEnterSwapController, type EnterSwapController } from '../polish/enterSwapController';
import {
  createInstantTypeController,
  type InstantTypeController,
} from '../polish/instantTypeController';
import {
  createLeftSidebarController,
  type LeftSidebarController,
} from '../polish/leftSidebarController';
import {
  createLikeConfirmController,
  type LikeConfirmController,
} from '../polish/likeConfirmController';
import {
  createMediaLightboxController,
  type MediaLightboxController,
} from '../polish/mediaLightboxController';
import { injectPolishStyles, removePolishStyles } from '../polish/polishStyles';
import {
  createPrivacyShieldController,
  type PrivacyShieldController,
} from '../polish/privacyShieldController';
import {
  createRailTooltipController,
  type RailTooltipController,
} from '../polish/railTooltipController';
import {
  createInboxSwitcherController,
  type InboxSwitcherController,
} from '../polish/inboxSwitcherController';
import {
  createSettingsModalController,
  type SettingsModalController,
} from '../polish/settingsModalController';
import { createSidebarController, type SidebarController } from '../polish/sidebarController';
import {
  createStickerPickerController,
  type StickerPickerController,
} from '../polish/stickerPickerController';
import {
  createThreadShortcutController,
  type ThreadShortcutController,
} from '../polish/threadShortcutController';
import { createTopBarController, type TopBarController } from '../polish/topBarController';
import {
  getDefaultSettings,
  getLeftSidebarBg,
  getRightSidebarBg,
  getSettings,
  isSidebarSlideEnabled,
  saveSettings,
  subscribeLeftSidebarBg,
  subscribeRightSidebarBg,
  subscribeSettings,
  type PolishSettings,
  type SidebarBackground,
} from '../../shared/settings';

export interface PolishController {
  start: () => Promise<void>;
  stop: () => void;
}

const ROOT_ATTRS = [
  'data-mui-plus',
  'data-mui-skin',
  'data-mui-theme',
  'data-mui-hover',
  'data-mui-intensity',
  'data-mui-press',
  'data-mui-more-anim',
  'data-mui-sidebar-anim',
  'data-mui-left-collapsed',
  'data-mui-left-anim',
  'data-mui-left-search-open',
  'data-mui-native-polish',
  'data-mui-rs-bg',
  'data-mui-rs-blur',
  'data-mui-ls-bg',
  'data-mui-ls-blur',
  'data-mui-topbar',
  'data-mui-topbar-revealed',
  'data-mui-privacy',
  'data-mui-privacy-auto',
  'data-mui-reading-width',
] as const;

export function createPolishController(doc: Document = document): PolishController {
  let settings: PolishSettings = getDefaultSettings();
  let rightSidebarBg: SidebarBackground | null = null;
  let leftSidebarBg: SidebarBackground | null = null;
  let routeGuard: RouteGuard | null = null;
  let chatRowEnhancer: ChatRowEnhancer | null = null;
  let contextMenuController: ContextMenuController | null = null;
  let leftSidebarController: LeftSidebarController | null = null;
  let railTooltipController: RailTooltipController | null = null;
  let inboxSwitcherController: InboxSwitcherController | null = null;
  let topBarController: TopBarController | null = null;
  let instantTypeController: InstantTypeController | null = null;
  let enterSwapController: EnterSwapController | null = null;
  let threadShortcutController: ThreadShortcutController | null = null;
  let likeConfirmController: LikeConfirmController | null = null;
  let mediaLightboxController: MediaLightboxController | null = null;
  let privacyShieldController: PrivacyShieldController | null = null;
  let stickerPickerController: StickerPickerController | null = null;
  let sidebarController: SidebarController | null = null;
  let settingsModalController: SettingsModalController | null = null;
  let observer: MutationObserver | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubSettings: (() => void) | null = null;
  let unsubRightBg: (() => void) | null = null;
  let unsubLeftBg: (() => void) | null = null;
  let mounted = false;
  let taggedMsgStream: HTMLElement | null = null;
  let taggedBubbleGradient: HTMLElement | null = null;

  const clearBubbleGradient = (): void => {
    taggedBubbleGradient?.removeAttribute('data-mui-bubble-gradient');
    taggedBubbleGradient?.style.removeProperty('--mui-bubble-shift');
    taggedBubbleGradient?.style.removeProperty('--mui-bubble-gradient');
    taggedBubbleGradient = null;
  };

  // After the rows are narrowed, so that their real place can be read. Privacy blur needs it too,
  // and can go up (idle, focus lost) without the page changing at all
  const syncBubbleGradient = (): void => {
    const { readingWidth, privacyMode } = settings;
    const main =
      mounted && settings.enabled && (readingWidth !== 'full' || privacyMode !== 'off')
        ? findActiveMainContainer(doc)
        : null;
    const columnWidth = { full: Infinity, comfortable: 720, compact: 580 }[readingWidth];
    const found = main
      ? findBubbleGradientLayer(main, columnWidth, findRightSidebarContainer(doc))
      : null;
    if (taggedBubbleGradient !== found?.layer) clearBubbleGradient();
    if (!found) return;
    taggedBubbleGradient = found.layer;
    found.layer.setAttribute('data-mui-bubble-gradient', 'true');
    found.layer.style.setProperty('--mui-bubble-shift', `${found.shift.toFixed(2)}px`);
    // For a row revealed under the privacy blur to take its colour from
    const image = doc.defaultView?.getComputedStyle(found.layer).backgroundImage ?? '';
    found.layer.style.setProperty('--mui-bubble-gradient', image);
  };

  const syncReadingStreamTarget = (): void => {
    let nextStream: HTMLElement | null = null;
    if (mounted && settings.enabled && settings.readingWidth !== 'full') {
      const main = findActiveMainContainer(doc);
      if (main) {
        const rightSidebar = findRightSidebarContainer(doc);
        const composer = main.querySelector<HTMLElement>('[role="textbox"]');
        const isOutsideRightSidebar = (el: HTMLElement): boolean =>
          !rightSidebar ||
          (el !== rightSidebar && !rightSidebar.contains(el) && !el.contains(rightSidebar));

        // Only tag fallback [data-mui-msg-stream] when [role="row"] messages are absent (e.g. Community Channels),
        // so normal chats using [role="row"] never risk stretching floating siblings like the scroll-to-bottom button!
        const hasMainRows = Array.from(main.querySelectorAll<HTMLElement>('[role="row"]')).some(
          (r) => isOutsideRightSidebar(r),
        );
        if (!hasMainRows) {
          const semanticStreams = Array.from(
            main.querySelectorAll<HTMLElement>('[role="grid"], [role="log"], [role="list"]'),
          ).filter((el) => isOutsideRightSidebar(el) && (!composer || !el.contains(composer)));
          if (semanticStreams.length > 0) {
            const candidate = semanticStreams[0];
            const innerScroller = Array.from(candidate.querySelectorAll<HTMLElement>('div')).find(
              (d) => {
                const st = window.getComputedStyle(d);
                return (
                  (st.overflowY === 'auto' || st.overflowY === 'scroll') &&
                  (!composer || !d.contains(composer))
                );
              },
            );
            nextStream = innerScroller ?? candidate;
          } else {
            const divs = Array.from(main.querySelectorAll<HTMLElement>('div'));
            for (const div of divs) {
              if (!isOutsideRightSidebar(div)) continue;
              if (composer && (div === composer || div.contains(composer))) continue;
              if (div.getAttribute('data-mui-chat-header') === 'true') continue;
              const st = window.getComputedStyle(div);
              if (st.overflowY === 'auto' || st.overflowY === 'scroll') {
                const r = div.getBoundingClientRect();
                if (r.height >= 200 || r.height === 0) {
                  nextStream = div;
                  break;
                }
              }
            }
          }
        }
      }
    }

    if (taggedMsgStream && taggedMsgStream !== nextStream) {
      taggedMsgStream.removeAttribute('data-mui-msg-stream');
      taggedMsgStream = null;
    }
    if (nextStream) {
      taggedMsgStream = nextStream;
      if (nextStream.getAttribute('data-mui-msg-stream') !== 'true') {
        nextStream.setAttribute('data-mui-msg-stream', 'true');
      }
    }
  };

  const applyBackgroundStyles = (): void => {
    const root = doc.documentElement;
    if (!root) return;
    if (mounted && settings.enabled && rightSidebarBg) {
      const rBlur = rightSidebarBg.blurPx ?? 0;
      root.setAttribute('data-mui-rs-bg', 'on');
      root.style.setProperty('--mui-rs-bg-image', `url("${rightSidebarBg.dataUrl}")`);
      root.style.setProperty('--mui-rs-bg-dim', String(rightSidebarBg.dimOpacity));
      root.style.setProperty('--mui-rs-bg-blur', `${rBlur}px`);
      if (rBlur > 0) {
        root.setAttribute('data-mui-rs-blur', 'on');
      } else {
        root.removeAttribute('data-mui-rs-blur');
      }
    } else {
      root.removeAttribute('data-mui-rs-bg');
      root.removeAttribute('data-mui-rs-blur');
      root.style.removeProperty('--mui-rs-bg-image');
      root.style.removeProperty('--mui-rs-bg-dim');
      root.style.removeProperty('--mui-rs-bg-blur');
    }

    if (mounted && settings.enabled && leftSidebarBg) {
      const lBlur = leftSidebarBg.blurPx ?? 0;
      root.setAttribute('data-mui-ls-bg', 'on');
      root.style.setProperty('--mui-ls-bg-image', `url("${leftSidebarBg.dataUrl}")`);
      root.style.setProperty('--mui-ls-bg-dim', String(leftSidebarBg.dimOpacity));
      root.style.setProperty('--mui-ls-bg-blur', `${lBlur}px`);
      if (lBlur > 0) {
        root.setAttribute('data-mui-ls-blur', 'on');
      } else {
        root.removeAttribute('data-mui-ls-blur');
      }
    } else {
      root.removeAttribute('data-mui-ls-bg');
      root.removeAttribute('data-mui-ls-blur');
      root.style.removeProperty('--mui-ls-bg-image');
      root.style.removeProperty('--mui-ls-bg-dim');
      root.style.removeProperty('--mui-ls-bg-blur');
    }
  };

  const applyRootAttributes = (): void => {
    const root = doc.documentElement;
    if (!root) return;
    root.setAttribute('data-mui-plus', 'on');
    root.setAttribute('data-mui-skin', settings.skin);
    root.setAttribute('data-mui-theme', isDarkTheme(doc) ? 'dark' : 'light');
    root.setAttribute('data-mui-hover', settings.chatRowHover ? 'on' : 'off');
    root.setAttribute('data-mui-intensity', settings.hoverIntensity);
    root.setAttribute('data-mui-press', settings.chatRowPress ? 'on' : 'off');
    root.setAttribute('data-mui-more-anim', settings.moreAnimation ? 'on' : 'off');
    root.setAttribute('data-mui-sidebar-anim', isSidebarSlideEnabled(settings) ? 'on' : 'off');
    root.setAttribute('data-mui-native-polish', settings.nativePolish ? 'on' : 'off');
    root.setAttribute('data-mui-reading-width', settings.readingWidth);
    applyBackgroundStyles();
  };

  const clearRootAttributes = (): void => {
    const root = doc.documentElement;
    if (!root) return;
    for (const attr of ROOT_ATTRS) {
      root.removeAttribute(attr);
    }
    root.style.removeProperty('--mui-rs-bg-image');
    root.style.removeProperty('--mui-rs-bg-dim');
    root.style.removeProperty('--mui-rs-bg-blur');
    root.style.removeProperty('--mui-ls-bg-image');
    root.style.removeProperty('--mui-ls-bg-dim');
    root.style.removeProperty('--mui-ls-bg-blur');
    root.style.removeProperty('--mui-ls-expanded-width');
    root.style.removeProperty('--mui-topbar-h');
  };

  const runSync = (): void => {
    if (!mounted) return;
    if (isExtensionGone()) {
      observer?.disconnect();
      observer = null;
      return;
    }
    applyRootAttributes();
    syncReadingStreamTarget();
    syncBubbleGradient();
    topBarController?.sync();
    privacyShieldController?.sync();
    mediaLightboxController?.sync();
    stickerPickerController?.sync();
    chatRowEnhancer?.sync();
    leftSidebarController?.sync();
    railTooltipController?.sync();
    inboxSwitcherController?.sync();
    sidebarController?.sync();
  };

  const scheduleSync = (): void => {
    if (syncTimer !== null) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      runSync();
    }, 80);
  };

  const unmountSession = (): void => {
    if (syncTimer !== null) {
      clearTimeout(syncTimer);
      syncTimer = null;
    }
    observer?.disconnect();
    observer = null;
    chatRowEnhancer?.destroy();
    chatRowEnhancer = null;
    contextMenuController?.destroy();
    contextMenuController = null;
    leftSidebarController?.destroy();
    leftSidebarController = null;
    railTooltipController?.destroy();
    railTooltipController = null;
    inboxSwitcherController?.destroy();
    inboxSwitcherController = null;
    topBarController?.destroy();
    topBarController = null;
    instantTypeController?.destroy();
    instantTypeController = null;
    enterSwapController?.destroy();
    enterSwapController = null;
    threadShortcutController?.destroy();
    threadShortcutController = null;
    likeConfirmController?.destroy();
    likeConfirmController = null;
    mediaLightboxController?.destroy();
    mediaLightboxController = null;
    privacyShieldController?.destroy();
    privacyShieldController = null;
    stickerPickerController?.destroy();
    stickerPickerController = null;
    sidebarController?.destroy();
    sidebarController = null;
    if (taggedMsgStream) {
      taggedMsgStream.removeAttribute('data-mui-msg-stream');
      taggedMsgStream = null;
    }
    clearBubbleGradient();
    clearRootAttributes();
    removePolishStyles(doc);
    mounted = false;
  };

  const mountSession = (): void => {
    if (!settings.enabled) {
      unmountSession();
      return;
    }
    if (mounted) {
      runSync();
      return;
    }

    mounted = true;
    injectPolishStyles(doc);
    applyRootAttributes();

    chatRowEnhancer = createChatRowEnhancer(doc);
    chatRowEnhancer.start();

    contextMenuController = createContextMenuController(doc, () => settings);
    contextMenuController.start();

    topBarController = createTopBarController(doc, {
      getMode: () => settings.topBarMode,
      onLayoutShift: () => {
        if (!mounted) return;
        leftSidebarController?.sync();
        sidebarController?.sync();
      },
    });
    topBarController.start();

    leftSidebarController = createLeftSidebarController(doc, {
      isCollapsed: () => settings.leftSidebarCollapsed,
      isAnimated: () => settings.moreAnimation,
      onToggleCollapse: (next) => {
        settings = { ...settings, leftSidebarCollapsed: next };
        void saveSettings({ leftSidebarCollapsed: next });
        railTooltipController?.hide();
      },
    });
    leftSidebarController.start();

    railTooltipController = createRailTooltipController(doc, {
      isEnabled: () => settings.enabled,
    });
    railTooltipController.start();

    inboxSwitcherController = createInboxSwitcherController(doc);
    inboxSwitcherController.sync();

    instantTypeController = createInstantTypeController(doc, {
      isEnabled: () => settings.enabled && settings.instantType,
    });
    instantTypeController.start();

    enterSwapController = createEnterSwapController(doc, {
      isEnabled: () => settings.enabled && settings.enterForNewline,
    });
    enterSwapController.start();

    threadShortcutController = createThreadShortcutController(doc, {
      isEnabled: () => settings.enabled && settings.threadShortcuts,
    });
    threadShortcutController.start();

    likeConfirmController = createLikeConfirmController(doc, {
      isEnabled: () => settings.enabled && settings.likeConfirm,
    });
    likeConfirmController.start();

    mediaLightboxController = createMediaLightboxController(doc, {
      isEnabled: () => settings.enabled && settings.mediaLightbox,
    });
    mediaLightboxController.start();

    privacyShieldController = createPrivacyShieldController(doc, {
      isEnabled: () => settings.enabled,
      getMode: () => settings.privacyMode,
      getBlurOnFocusLoss: () => settings.privacyBlurOnFocusLoss,
      getIdleSeconds: () => settings.privacyIdleSeconds,
      onModeChange: (next) => {
        settings = { ...settings, privacyMode: next };
        void saveSettings({ privacyMode: next });
      },
    });
    privacyShieldController.start();

    stickerPickerController = createStickerPickerController(doc, {
      isEnabled: () => settings.enabled && settings.customStickers,
      isRealStickerEnabled: () => settings.realStickers,
      backgroundRemoval:
        (typeof chrome !== 'undefined' && chrome.runtime !== undefined) ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (typeof window !== 'undefined' && !!(window as any).messengerApp?.bgRemoval)
          ? createBackgroundRemoval()
          : undefined,
    });
    stickerPickerController.start();

    sidebarController = createSidebarController(doc, () => settings, {
      getPreferredOpen: () => settings.rightSidebarPreferredOpen,
      onPreferredOpenChange: (next) => {
        settings = { ...settings, rightSidebarPreferredOpen: next };
        void saveSettings({ rightSidebarPreferredOpen: next });
      },
    });
    sidebarController.start();

    observer = new MutationObserver(() => {
      scheduleSync();
    });

    if (doc.body) {
      observer.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
          'aria-current',
          'aria-pressed',
          'aria-expanded',
          'aria-label',
          'src',
          'hidden',
        ],
      });
    }

    runSync();
  };

  return {
    async start() {
      // Listen before reading: a value saved while the first read is under way is newer than what
      // that read returns, so it must not be overwritten by it.
      const changedWhileLoading = new Set<'settings' | 'rightBg' | 'leftBg'>();

      unsubSettings = subscribeSettings((next) => {
        changedWhileLoading.add('settings');
        settings = next;
        if (!routeGuard?.isActive()) return;
        if (!settings.enabled) {
          unmountSession();
        } else {
          mountSession();
        }
      });

      unsubRightBg = subscribeRightSidebarBg((bg) => {
        changedWhileLoading.add('rightBg');
        rightSidebarBg = bg;
        if (!routeGuard?.isActive()) return;
        applyBackgroundStyles();
      });

      unsubLeftBg = subscribeLeftSidebarBg((bg) => {
        changedWhileLoading.add('leftBg');
        leftSidebarBg = bg;
        if (!routeGuard?.isActive()) return;
        applyBackgroundStyles();
      });

      const [loadedSettings, loadedRightBg, loadedLeftBg] = await Promise.all([
        getSettings(),
        getRightSidebarBg(),
        getLeftSidebarBg(),
      ]);
      if (!changedWhileLoading.has('settings')) settings = loadedSettings;
      if (!changedWhileLoading.has('rightBg')) rightSidebarBg = loadedRightBg;
      if (!changedWhileLoading.has('leftBg')) leftSidebarBg = loadedLeftBg;

      settingsModalController = createSettingsModalController(doc);
      settingsModalController.start();

      routeGuard = createRouteGuard({
        // The workspace counts wherever the address points: Facebook keeps Messenger under a post or
        // photo dialog it opens over it, and the extension's changes must stay on it.
        isWorkspacePresent: () => hasMessengerWorkspace(doc),
        onEnter: () => mountSession(),
        onRouteChange: (pathname) => {
          if (mounted) {
            // A dialog over Messenger changes the address, but that is not another conversation
            if (isMessagesRoute(pathname)) {
              sidebarController?.onRouteChange();
              likeConfirmController?.onRouteChange();
              instantTypeController?.onRouteChange();
            }
            runSync();
          }
        },
        onLeave: () => unmountSession(),
      });
      routeGuard.start();
    },

    stop() {
      routeGuard?.stop();
      routeGuard = null;
      settingsModalController?.destroy();
      settingsModalController = null;
      unsubSettings?.();
      unsubSettings = null;
      unsubRightBg?.();
      unsubRightBg = null;
      unsubLeftBg?.();
      unsubLeftBg = null;
      unmountSession();
    },
  };
}
