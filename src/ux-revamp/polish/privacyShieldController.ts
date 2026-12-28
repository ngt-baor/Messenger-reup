// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import {
  findActiveMainContainer,
  findInfoButton,
  findRightSidebarContainer,
} from '../messenger/domDetector';
import type { PrivacyMode } from '../../shared/settings';

export interface PrivacyShieldOptions {
  isEnabled: () => boolean;
  getMode: () => PrivacyMode;
  /** Auto mode: blur as soon as the window or tab loses focus. */
  getBlurOnFocusLoss: () => boolean;
  /** Auto mode: blur after this many seconds without mouse or keyboard activity; 0 turns it off. */
  getIdleSeconds: () => number;
  onModeChange: (next: PrivacyMode) => void;
}

/** Why Auto mode is blurring right now: focus left, nobody is around, or Alt+B was pressed. */
type AutoReason = 'focus' | 'idle' | 'manual';

const ACTIVITY_EVENTS = ['mousemove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

export interface PrivacyShieldController {
  start: () => void;
  sync: () => void;
  destroy: () => void;
}

export const PRIVACY_TOAST_ID = 'mui-privacy-toast';
/** On <html> while Auto's own blur is up: the hover rules stand down. */
const AUTO_SEAL_ATTR = 'data-mui-privacy-auto';
const TOAST_DURATION_MS = 1350;

export function createPrivacyShieldController(
  doc: Document,
  options: PrivacyShieldOptions,
): PrivacyShieldController {
  let started = false;
  let toastEl: HTMLDivElement | null = null;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let taggedChatHeader: HTMLElement | null = null;
  let taggedMessageScroller: HTMLElement | null = null;
  let autoReason: AutoReason | null = null;
  let wasAuto = false;
  let lastActivity = Date.now();
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const findStrictChatHeader = (
    main: HTMLElement,
    rightSidebar: HTMLElement | null,
  ): HTMLElement | null => {
    const grid = main.querySelector<HTMLElement>('[role="grid"]');
    const log = main.querySelector<HTMLElement>('[role="log"]');
    const composer = main.querySelector<HTMLElement>('[role="textbox"]');

    const isSafeHeader = (el: HTMLElement): boolean => {
      if (
        rightSidebar &&
        (el === rightSidebar || el.contains(rightSidebar) || rightSidebar.contains(el))
      ) {
        return false;
      }
      if (grid && (el === grid || el.contains(grid))) return false;
      if (log && (el === log || el.contains(log))) return false;
      if (composer && (el === composer || el.contains(composer))) return false;
      const rect = el.getBoundingClientRect();
      if (rect.height > 110) return false;
      return true;
    };

    const explicit = main.querySelector<HTMLElement>('header');
    if (explicit && isSafeHeader(explicit)) {
      return explicit;
    }

    const infoBtn = findInfoButton(doc);
    if (infoBtn && main.contains(infoBtn)) {
      let curr = infoBtn.parentElement;
      // Pick the INNERMOST safe header bar holding the conversation title/avatar + "i" button
      // (NEVER walk up to a shared ancestor wrapping messages or the right sidebar!)
      while (curr && curr !== main) {
        if (!isSafeHeader(curr)) break;
        if (curr.querySelector('h1, h2, h3, a[href], img')) {
          return curr;
        }
        curr = curr.parentElement;
      }
    }

    return null;
  };

  const findFallbackMessageScroller = (
    main: HTMLElement,
    rightSidebar: HTMLElement | null,
    chatHeader: HTMLElement | null,
  ): HTMLElement | null => {
    // Only needed if Facebook renders messages WITHOUT [role="row"] inside [role="main"]
    const rows = Array.from(main.querySelectorAll<HTMLElement>('[role="row"]')).filter(
      (r) => !rightSidebar || !rightSidebar.contains(r),
    );
    if (rows.length > 0) return null;

    const composer = main.querySelector<HTMLElement>('[role="textbox"]');
    const candidates = Array.from(main.querySelectorAll<HTMLElement>('div'));
    for (const el of candidates) {
      if (
        rightSidebar &&
        (el === rightSidebar || el.contains(rightSidebar) || rightSidebar.contains(el))
      ) {
        continue;
      }
      if (chatHeader && (el === chatHeader || el.contains(chatHeader) || chatHeader.contains(el))) {
        continue;
      }
      if (composer && (el === composer || el.contains(composer))) continue;
      const style = window.getComputedStyle(el);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        const rect = el.getBoundingClientRect();
        if (rect.height >= 200 || rect.height === 0) {
          return el;
        }
      }
    }
    return null;
  };

  const syncPrivacyRegions = (active: boolean): void => {
    let nextHeader: HTMLElement | null = null;
    let nextScroller: HTMLElement | null = null;

    if (active) {
      const main = findActiveMainContainer(doc);
      if (main) {
        const rightSidebar = findRightSidebarContainer(doc);
        nextHeader = findStrictChatHeader(main, rightSidebar);
        nextScroller = findFallbackMessageScroller(main, rightSidebar, nextHeader);
      }
    }

    if (taggedChatHeader && taggedChatHeader !== nextHeader) {
      taggedChatHeader.removeAttribute('data-mui-chat-header');
      taggedChatHeader = null;
    }
    if (nextHeader) {
      taggedChatHeader = nextHeader;
      if (nextHeader.getAttribute('data-mui-chat-header') !== 'true') {
        nextHeader.setAttribute('data-mui-chat-header', 'true');
      }
    }

    if (taggedMessageScroller && taggedMessageScroller !== nextScroller) {
      taggedMessageScroller.removeAttribute('data-mui-privacy-msgs');
      taggedMessageScroller = null;
    }
    if (nextScroller) {
      taggedMessageScroller = nextScroller;
      if (nextScroller.getAttribute('data-mui-privacy-msgs') !== 'true') {
        nextScroller.setAttribute('data-mui-privacy-msgs', 'true');
      }
    }
  };

  const hideToast = (): void => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl) {
      toastEl.setAttribute('data-visible', 'false');
    }
  };

  const showToast = (message: string): void => {
    if (!toastEl || !toastEl.isConnected) {
      doc.getElementById(PRIVACY_TOAST_ID)?.remove();
      toastEl = doc.createElement('div');
      toastEl.id = PRIVACY_TOAST_ID;
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      (doc.body ?? doc.documentElement)?.appendChild(toastEl);
    }

    toastEl.textContent = message;
    toastEl.setAttribute('data-visible', 'true');

    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      toastEl?.setAttribute('data-visible', 'false');
    }, TOAST_DURATION_MS);
  };

  const cancelIdleTimer = (): void => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const isAutoActive = (): boolean => options.isEnabled() && options.getMode() === 'auto';

  /** Runs once the idle time is up; it only blurs if nothing happened in the meantime. */
  const onIdleTimer = (): void => {
    idleTimer = null;
    if (!isAutoActive() || autoReason !== null) return;
    const idleMs = options.getIdleSeconds() * 1000;
    if (idleMs <= 0) return;
    const remaining = lastActivity + idleMs - Date.now();
    if (remaining <= 0) {
      autoReason = 'idle';
      applyPrivacyAttr();
    } else {
      idleTimer = setTimeout(onIdleTimer, remaining);
    }
  };

  /** Keeps one timer aimed at "last activity + idle time", also after the setting changes. */
  const scheduleIdleTimer = (): void => {
    cancelIdleTimer();
    if (!isAutoActive() || autoReason !== null) return;
    const idleMs = options.getIdleSeconds() * 1000;
    if (idleMs <= 0) return;
    idleTimer = setTimeout(onIdleTimer, Math.max(0, lastActivity + idleMs - Date.now()));
  };

  const applyPrivacyAttr = (): void => {
    const root = doc.documentElement;
    if (!root) return;

    const mode = options.getMode();
    const autoNow = isAutoActive();
    if (autoNow && !wasAuto) {
      lastActivity = Date.now();
      // No blur event fires for a window that never had focus (a tab opened in the background),
      // so ask for the current state when Auto starts.
      const withoutFocus = doc.hidden || (typeof doc.hasFocus === 'function' && !doc.hasFocus());
      if (withoutFocus && options.getBlurOnFocusLoss()) autoReason = 'focus';
    }
    if (!autoNow) autoReason = null;
    wasAuto = autoNow;
    scheduleIdleTimer();

    const active =
      options.isEnabled() && (mode === 'on' || (mode === 'auto' && autoReason !== null));
    if (active) {
      root.setAttribute('data-mui-privacy', 'on');
    } else {
      root.removeAttribute('data-mui-privacy');
    }
    // Auto blurring by itself means nobody is looking, so the cursor reveals nothing. A shield put
    // up by hand (On, or Alt+B) is for reading along, and does.
    root.toggleAttribute(
      AUTO_SEAL_ATTR,
      active && mode === 'auto' && (autoReason === 'focus' || autoReason === 'idle'),
    );
    syncPrivacyRegions(active);
  };

  /** Clicking into an iframe fires blur on the window, but the window still has focus. */
  const focusMovedIntoFrame = (): boolean =>
    doc.activeElement?.tagName === 'IFRAME' && typeof doc.hasFocus === 'function' && doc.hasFocus();

  const onFocusLost = (): void => {
    if (!isAutoActive() || !options.getBlurOnFocusLoss()) return;
    if (autoReason === 'manual') return;
    if (focusMovedIntoFrame()) return;
    autoReason = 'focus';
    applyPrivacyAttr();
  };

  const onFocusBack = (): void => {
    if (!isAutoActive()) return;
    lastActivity = Date.now();
    if (autoReason === 'focus') {
      autoReason = null;
      applyPrivacyAttr();
    }
  };

  const onVisibilityChange = (): void => {
    if (doc.hidden) onFocusLost();
    else onFocusBack();
  };

  /** Only records the time, so a mouse move costs next to nothing; the timer does the checking. */
  const onActivity = (): void => {
    lastActivity = Date.now();
    if (autoReason === 'idle') {
      autoReason = null;
      applyPrivacyAttr();
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!options.isEnabled()) return;
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Check event.code === 'KeyB' first so macOS Option+B (which outputs 'âˆ«') works reliably!
    if (event.code !== 'KeyB' && event.key.toLowerCase() !== 'b') return;

    event.preventDefault();
    event.stopPropagation();

    if (options.getMode() === 'auto') {
      // In Auto, Alt+B is a temporary override: the saved mode stays Auto.
      const wasShielded = autoReason !== null;
      autoReason = wasShielded ? null : 'manual';
      applyPrivacyAttr();
      showToast(wasShielded ? 'Privacy Shield: OFF' : 'Privacy Shield: ON');
      return;
    }

    const next: PrivacyMode = options.getMode() === 'on' ? 'off' : 'on';
    options.onModeChange(next);
    applyPrivacyAttr();
    showToast(next === 'on' ? 'Privacy Shield: ON' : 'Privacy Shield: OFF');
  };

  return {
    start() {
      if (!started) {
        started = true;
        // Alt+B must run before the activity listener below, so it sees the blur that is showing.
        doc.addEventListener('keydown', onKeyDown, true);
        for (const type of ACTIVITY_EVENTS) {
          doc.addEventListener(type, onActivity, { capture: true, passive: true });
        }
        window.addEventListener('blur', onFocusLost);
        window.addEventListener('focus', onFocusBack);
        doc.addEventListener('visibilitychange', onVisibilityChange);
      }
      applyPrivacyAttr();
    },

    sync() {
      applyPrivacyAttr();
    },

    destroy() {
      if (started) {
        doc.removeEventListener('keydown', onKeyDown, true);
        for (const type of ACTIVITY_EVENTS) {
          doc.removeEventListener(type, onActivity, true);
        }
        window.removeEventListener('blur', onFocusLost);
        window.removeEventListener('focus', onFocusBack);
        doc.removeEventListener('visibilitychange', onVisibilityChange);
        started = false;
      }
      cancelIdleTimer();
      autoReason = null;
      wasAuto = false;
      hideToast();
      syncPrivacyRegions(false);
      toastEl?.remove();
      toastEl = null;
      doc.documentElement?.removeAttribute('data-mui-privacy');
      doc.documentElement?.removeAttribute(AUTO_SEAL_ATTR);
    },
  };
}
