// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { h, render } from 'preact';
import { isMessagesRoute } from '../core/routeGuard';
import { hasMessengerWorkspace } from '../messenger/domDetector';
import { PopupApp } from '../popup/PopupApp';
import popupCss from '../popup/popup.css?inline';
import {
  MSG_TOGGLE_SETTINGS_MODAL,
  PENDING_SETTINGS_OPEN_KEY,
  PENDING_SETTINGS_TTL_MS,
} from '../../shared/messages';

export const SETTINGS_MODAL_HOST_ID = 'mui-settings-modal-host';

const CLOSE_ANIM_MS = 155;

const MODAL_SHELL_CSS = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483645;
  color-scheme: dark;
  color: #fafafa;
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
  font-size: 12.5px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}

.mui-settings-backdrop {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.42);
  opacity: 0;
  transition: opacity 180ms ease-out;
}

.mui-settings-backdrop.is-open {
  opacity: 1;
}

.mui-settings-backdrop.is-closing {
  opacity: 0;
  transition: opacity 140ms ease-in;
}

.mui-settings-card {
  /* Unitless px so the ratio below is valid calc(). The panels sit 15px in from the card edge, past
     half its radius, so their radius eases from that half towards their own 13px instead of going
     down to 18 - 1 - 14 = 3px. */
  --card-radius: 18;
  --card-border: 1;
  --card-pad: 14;
  --card-inset: calc(var(--card-border) + var(--card-pad));
  --popup-pad: calc(var(--card-pad) * 1px);
  --panel-radius: calc(
    (
        var(--card-radius) / 2 + (13 - var(--card-radius) / 2) *
          (var(--card-inset) - var(--card-radius) / 2) / (var(--card-radius) * 1.5)
      ) * 1px
  );
  border-radius: calc(var(--card-radius) * 1px);
  background: rgba(36, 37, 38, 0.95);
  backdrop-filter: blur(22px) saturate(140%);
  -webkit-backdrop-filter: blur(22px) saturate(140%);
  border: calc(var(--card-border) * 1px) solid rgba(255, 255, 255, 0.13);
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.62),
    0 4px 18px rgba(0, 0, 0, 0.36),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  overflow: hidden;
  transform-origin: center center;
  transform: translateY(8px) scale(0.96);
  opacity: 0;
  transition:
    transform 210ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 180ms ease-out;
}

.mui-settings-backdrop.is-open .mui-settings-card {
  transform: translateY(0) scale(1);
  opacity: 1;
}

.mui-settings-backdrop.is-closing .mui-settings-card {
  transform: translateY(6px) scale(0.97);
  opacity: 0;
  transition:
    transform 145ms cubic-bezier(0.4, 0, 1, 1),
    opacity 135ms ease-in;
}

.mui-settings-scroll {
  max-height: calc(100vh - 28px);
  max-width: calc(100vw - 32px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}

.mui-settings-scroll::-webkit-scrollbar {
  width: 6px;
}

.mui-settings-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.mui-settings-scroll::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 999px;
}

.mui-settings-card .popup-root {
  width: 590px;
  max-width: calc(100vw - 32px);
  background: transparent;
}

/* Added when "More animation" is off. The page's html attribute cannot be reached from inside this
   shadow root, so the controller reads it and sets this class instead. */
.mui-settings-backdrop.is-static,
.mui-settings-backdrop.is-static .mui-settings-card {
  transition: none !important;
}
`;

export interface SettingsModalController {
  start: () => void;
  open: () => void;
  close: (immediate?: boolean) => void;
  toggle: () => void;
  isOpen: () => boolean;
  destroy: () => void;
}

export function createSettingsModalController(doc: Document = document): SettingsModalController {
  let started = false;
  let openState = false;
  let hostEl: HTMLDivElement | null = null;
  let backdropEl: HTMLDivElement | null = null;
  let mountEl: HTMLDivElement | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let openRaf: number | null = null;
  let pointerDownOnBackdrop = false;
  let returnFocusEl: HTMLElement | null = null;

  /** True when "More animation" is off, so the dialog should appear and vanish without a glide. */
  const isStatic = (): boolean => doc.documentElement?.getAttribute('data-mui-more-anim') === 'off';

  /** Gives focus back to what had it before the dialog opened, unless the user moved it elsewhere. */
  const restoreFocus = (): void => {
    const target = returnFocusEl;
    returnFocusEl = null;
    if (!target || !target.isConnected) return;
    const active = doc.activeElement;
    if (active && active !== doc.body && active !== doc.documentElement && active !== hostEl)
      return;
    target.focus({ preventScroll: true });
  };

  const clearTimers = (): void => {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (openRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(openRaf);
      openRaf = null;
    }
  };

  const unmountDom = (): void => {
    clearTimers();
    restoreFocus();
    if (mountEl) {
      render(null, mountEl);
      mountEl = null;
    }
    backdropEl = null;
    hostEl?.remove();
    hostEl = null;
    doc.getElementById(SETTINGS_MODAL_HOST_ID)?.remove();
    openState = false;
    pointerDownOnBackdrop = false;
  };

  const close = (immediate = false): void => {
    if (!openState && !hostEl) return;
    clearTimers();
    openState = false;
    restoreFocus();

    if (immediate || !backdropEl || isStatic()) {
      unmountDom();
      return;
    }

    backdropEl.classList.remove('is-open');
    backdropEl.classList.add('is-closing');
    closeTimer = setTimeout(() => {
      closeTimer = null;
      unmountDom();
    }, CLOSE_ANIM_MS);
  };

  const open = (): void => {
    clearTimers();

    if (openState && hostEl && hostEl.isConnected && backdropEl) {
      backdropEl.classList.remove('is-closing');
      backdropEl.classList.add('is-open');
      return;
    }

    unmountDom();

    const active = doc.activeElement;
    returnFocusEl = active instanceof HTMLElement && active !== doc.body ? active : null;

    const host = doc.createElement('div');
    host.id = SETTINGS_MODAL_HOST_ID;
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-label', 'Messenger UX Revamp settings');

    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = doc.createElement('style');
    styleEl.textContent = `${popupCss}\n${MODAL_SHELL_CSS}`;

    const backdrop = doc.createElement('div');
    backdrop.className = 'mui-settings-backdrop';

    const card = doc.createElement('div');
    card.className = 'mui-settings-card';
    // Focusable by script only: gives the dialog somewhere to take focus without a visible ring.
    card.tabIndex = -1;

    const scrollWrap = doc.createElement('div');
    scrollWrap.className = 'mui-settings-scroll';

    const mount = doc.createElement('div');
    scrollWrap.appendChild(mount);
    card.appendChild(scrollWrap);
    backdrop.appendChild(card);
    shadow.append(styleEl, backdrop);

    backdrop.addEventListener('pointerdown', (e) => {
      pointerDownOnBackdrop = e.target === backdrop;
    });

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && pointerDownOnBackdrop) {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      }
      pointerDownOnBackdrop = false;
    });

    // Tab stays inside the dialog: it wraps from the last control to the first and back
    const keepTabInside = (keyEvt: KeyboardEvent): void => {
      const stops = Array.from(
        shadow.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [tabindex]',
        ),
      ).filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0);
      if (stops.length === 0) {
        keyEvt.preventDefault();
        card.focus({ preventScroll: true });
        return;
      }
      const first = stops[0];
      const last = stops[stops.length - 1];
      const current = shadow.activeElement;
      if (keyEvt.shiftKey) {
        if (!current || current === first || current === card) {
          keyEvt.preventDefault();
          last.focus();
        }
      } else if (current === last) {
        keyEvt.preventDefault();
        first.focus();
      }
    };

    // Prevent keystrokes inside the settings modal from bubbling into Facebook shortcuts
    shadow.addEventListener('keydown', (e) => {
      const keyEvt = e as KeyboardEvent;
      if (keyEvt.key === 'Tab') keepTabInside(keyEvt);
      if (keyEvt.key !== 'Escape') {
        keyEvt.stopPropagation();
      }
    });

    (doc.body ?? doc.documentElement)?.appendChild(host);

    hostEl = host;
    backdropEl = backdrop;
    mountEl = mount;
    openState = true;

    render(
      h(PopupApp, {
        mode: 'modal',
        showOpenMessages: !isMessagesRoute(window.location.pathname) && !hasMessengerWorkspace(doc),
        onClose: () => close(false),
      }),
      mount,
    );

    card.focus({ preventScroll: true });

    if (isStatic()) {
      backdrop.classList.add('is-static', 'is-open');
    } else if (typeof requestAnimationFrame === 'function') {
      openRaf = requestAnimationFrame(() => {
        openRaf = null;
        backdrop.classList.add('is-open');
      });
    } else {
      backdrop.classList.add('is-open');
    }
  };

  const toggle = (): void => {
    if (openState) {
      close(false);
    } else {
      open();
    }
  };

  const onKeyDownCapture = (event: KeyboardEvent): void => {
    if (!openState || event.key !== 'Escape') return;
    // If the fullscreen photo lightbox is open above settings, let lightbox close first
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    close(false);
  };

  const onRuntimeMessage = (
    message: unknown,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean | void => {
    if (
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: unknown }).type === MSG_TOGGLE_SETTINGS_MODAL
    ) {
      toggle();
      sendResponse({ ok: true, open: openState });
      return false;
    }
  };

  const consumePendingOpenFlag = async (): Promise<void> => {
    if (typeof chrome === 'undefined' || !chrome.storage?.local?.get) return;
    try {
      const res = await chrome.storage.local.get(PENDING_SETTINGS_OPEN_KEY);
      const ts = res?.[PENDING_SETTINGS_OPEN_KEY];
      if (typeof ts === 'number') {
        if (typeof chrome.storage.local.remove === 'function') {
          await chrome.storage.local.remove(PENDING_SETTINGS_OPEN_KEY);
        } else {
          await chrome.storage.local.set({ [PENDING_SETTINGS_OPEN_KEY]: null });
        }
        if (started && Date.now() - ts < PENDING_SETTINGS_TTL_MS) {
          open();
        }
      }
    } catch {
      // Ignore storage errors if extension context was invalidated
    }
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('keydown', onKeyDownCapture, true);
      if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage?.addListener) {
        chrome.runtime.onMessage.addListener(onRuntimeMessage);
      }
      void consumePendingOpenFlag();
    },

    open,
    close,
    toggle,

    isOpen() {
      return openState;
    },

    destroy() {
      if (started) {
        doc.removeEventListener('keydown', onKeyDownCapture, true);
        if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage?.removeListener) {
          chrome.runtime.onMessage.removeListener(onRuntimeMessage);
        }
        started = false;
      }
      unmountDom();
    },
  };
}
