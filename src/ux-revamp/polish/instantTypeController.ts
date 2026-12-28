// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { isMessengerMediaRoute } from '../core/routeGuard';
import {
  findActiveMainContainer,
  findRightSidebarContainer,
  hasOpenFacebookDialogOrMenu,
} from '../messenger/domDetector';

export interface InstantTypeOptions {
  isEnabled: () => boolean;
}

export interface InstantTypeController {
  start: () => void;
  onRouteChange: () => void;
  destroy: () => void;
}

const EDITABLE_ROLES = new Set(['textbox', 'searchbox', 'combobox']);

// Strictly interactive controls only — NEVER include [tabindex="0"] because Facebook's
// full-width message rows (`div[data-scope="messages_table"]`) use roving tabindex="0"!
const INTERACTIVE_SELECTOR = [
  'button',
  '[role="button"]',
  'a[href]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="slider"]',
  'summary',
  'label',
  'video',
  'audio',
  'iframe',
  '[aria-haspopup]',
  '[aria-expanded]',
  '[aria-pressed]',
].join(', ');

const EXCLUDED_CONTEXT_SELECTOR = [
  '[role="navigation"]',
  '[role="banner"]',
  '[role="dialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[role="tooltip"]',
  '[aria-modal="true"]',
  '[data-mui-right-sidebar="true"]',
  '[data-mui-chat-header="true"]',
  'header',
  '#mui-lightbox-modal',
  '#mui-settings-modal-host',
  '#mui-media-controls',
].join(', ');

const MESSAGE_ROW_FOCUS_STEAL_SELECTOR =
  '[data-scope="messages_table"], [role="row"], [role="grid"], [role="log"], [role="article"], article';

const DRAG_THRESHOLD_PX = 6;

export function isEditableElement(node: EventTarget | Element | null): boolean {
  if (!(node instanceof HTMLElement)) return false;
  const tag = node.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (node.isContentEditable || node.getAttribute('contenteditable') === 'true') return true;
  const role = node.getAttribute('role');
  if (role && EDITABLE_ROLES.has(role)) return true;
  if (
    node.closest(
      '[contenteditable="true"], [role="textbox"], [role="combobox"], [role="searchbox"]',
    )
  ) {
    return true;
  }
  return false;
}

function isInteractiveClickTarget(target: Element, main: HTMLElement): boolean {
  if (target instanceof HTMLImageElement) return true;
  if (target.closest(INTERACTIVE_SELECTOR)) return true;

  // Guard against unlabeled Facebook clickable widgets (reaction chips, attachment cards, etc.)
  let curr: Element | null = target;
  for (let depth = 0; depth < 4 && curr && curr !== main; depth++) {
    const role = curr.getAttribute('role');
    if (
      role === 'row' ||
      role === 'grid' ||
      role === 'log' ||
      role === 'article' ||
      curr.tagName === 'ARTICLE' ||
      curr.getAttribute('data-scope') === 'messages_table'
    ) {
      break;
    }
    if (curr instanceof HTMLElement) {
      if (curr.style.cursor === 'pointer' || window.getComputedStyle(curr).cursor === 'pointer') {
        return true;
      }
    }
    curr = curr.parentElement;
  }
  return false;
}

export function findChatComposer(doc: Document): HTMLElement | null {
  const main = findActiveMainContainer(doc);
  if (!main) return null;

  const candidates = Array.from(
    main.querySelectorAll<HTMLElement>('[role="textbox"][contenteditable="true"]'),
  );

  for (const el of candidates) {
    if (el.closest('[role="dialog"], [role="menu"], [role="navigation"]')) continue;
    if (el.getAttribute('aria-disabled') === 'true') continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    return el;
  }

  return null;
}

function moveCaretToEnd(doc: Document, el: HTMLElement): void {
  if (typeof window.getSelection !== 'function' || typeof doc.createRange !== 'function') return;
  try {
    const sel = window.getSelection();
    if (!sel) return;
    const range = doc.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch {
    // Ignore selection errors on synthetic DOM nodes
  }
}

function focusComposerSafely(doc: Document, composer: HTMLElement): void {
  try {
    composer.focus({ preventScroll: true });
  } catch {
    composer.focus();
  }
  // Lexical keeps `<p><br></p>` inside empty composers; only force caret to end when text exists
  // so empty Lexical editors show their native blinking caret immediately at position 0.
  if ((composer.textContent ?? '').length > 0) {
    moveCaretToEnd(doc, composer);
  }
}

function isMessageRowContainer(el: Element): boolean {
  if (el.matches(MESSAGE_ROW_FOCUS_STEAL_SELECTOR)) return true;
  if (el.getAttribute('tabindex') === '-1' && Boolean(el.closest('[role="log"], [role="grid"]'))) {
    return true;
  }
  return false;
}

export function createInstantTypeController(
  doc: Document,
  options: InstantTypeOptions,
): InstantTypeController {
  let started = false;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let isPointerDown = false;
  let lastPointerDragMoved = false;
  let hadSelectionOnDown = false;
  let lastDragOrMultiClickAt = 0;
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  const clearPendingTimers = (): void => {
    for (const t of pendingTimers) clearTimeout(t);
    pendingTimers.clear();
  };

  const scheduleTimer = (fn: () => void, delayMs: number): void => {
    const t = setTimeout(() => {
      pendingTimers.delete(t);
      if (started) fn();
    }, delayMs);
    pendingTimers.add(t);
  };

  const isTypeEverywhereActive = (): boolean => options.isEnabled();

  const canSafelyFocusComposer = (): boolean => {
    if (!started || !isTypeEverywhereActive()) return false;
    if (isMessengerMediaRoute(window.location.pathname)) return false;
    if (isPointerDown) return false;
    if (Date.now() - lastDragOrMultiClickAt < 250) return false;
    if (window.getSelection?.()?.toString().trim()) return false;
    if (doc.getElementById('mui-lightbox-modal') || doc.getElementById('mui-settings-modal-host')) {
      return false;
    }

    const active = doc.activeElement;
    if (active && active !== doc.body && active !== doc.documentElement) {
      if (isEditableElement(active)) return false;
      if (active.closest(EXCLUDED_CONTEXT_SELECTOR)) return false;
    }

    const rightSidebar = findRightSidebarContainer(doc);
    if (hasOpenFacebookDialogOrMenu(doc, rightSidebar)) return false;
    return true;
  };

  const tryFocusComposer = (): void => {
    if (!canSafelyFocusComposer()) return;
    const composer = findChatComposer(doc);
    if (!composer || !composer.isConnected) return;
    if (
      doc.activeElement === composer ||
      (doc.activeElement && composer.contains(doc.activeElement))
    ) {
      return;
    }
    focusComposerSafely(doc, composer);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!options.isEnabled()) return;
    if (event.defaultPrevented || event.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    // Only redirect printable non-space keystrokes (never hijack Spacebar video pause/scroll or nav keys)
    if (event.key.length !== 1 || event.key === ' ') return;

    if (isEditableElement(doc.activeElement) || isEditableElement(event.target)) return;
    if (hasOpenFacebookDialogOrMenu(doc, findRightSidebarContainer(doc))) return;

    const composer = findChatComposer(doc);
    if (!composer || !composer.isConnected) return;

    focusComposerSafely(doc, composer);
  };

  const onPointerDown = (event: MouseEvent): void => {
    if (event.button !== 0) {
      isPointerDown = false;
      lastPointerDragMoved = false;
      if (event.button === 2) {
        // Right-clicking a message opens/toggles Messenger's emote picker; never steal focus
        // back to the composer via focusin while the right-click popover flow is settling.
        lastDragOrMultiClickAt = Date.now();
      }
      return;
    }
    isPointerDown = true;
    lastPointerDragMoved = false;
    pointerDownX = event.clientX;
    pointerDownY = event.clientY;
    hadSelectionOnDown = Boolean(window.getSelection?.()?.toString().trim());
  };

  const onPointerUp = (event: MouseEvent): void => {
    if (!isPointerDown) return;
    const moved =
      Math.abs(event.clientX - pointerDownX) > DRAG_THRESHOLD_PX ||
      Math.abs(event.clientY - pointerDownY) > DRAG_THRESHOLD_PX;
    isPointerDown = false;
    lastPointerDragMoved = moved;
    if (moved) {
      lastDragOrMultiClickAt = Date.now();
    }
  };

  const onClick = (event: MouseEvent): void => {
    const moved =
      lastPointerDragMoved ||
      (isPointerDown &&
        (Math.abs(event.clientX - pointerDownX) > DRAG_THRESHOLD_PX ||
          Math.abs(event.clientY - pointerDownY) > DRAG_THRESHOLD_PX));
    const prevSelection = hadSelectionOnDown;
    isPointerDown = false;
    lastPointerDragMoved = false;
    hadSelectionOnDown = false;

    if (event.detail > 1 || moved || prevSelection) {
      lastDragOrMultiClickAt = Date.now();
      return;
    }

    if (!isTypeEverywhereActive()) return;
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (isMessengerMediaRoute(window.location.pathname)) return;

    // Never steal focus when the user selected text to copy
    if (window.getSelection?.()?.toString().trim()) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest(EXCLUDED_CONTEXT_SELECTOR)) return;

    const main = target.closest<HTMLElement>('[role="main"]');
    if (!main || main !== findActiveMainContainer(doc)) return;

    const rightSidebar = findRightSidebarContainer(doc);
    if (rightSidebar && (target === rightSidebar || rightSidebar.contains(target))) return;

    if (isEditableElement(target)) return;
    if (isInteractiveClickTarget(target, main)) return;
    if (hasOpenFacebookDialogOrMenu(doc, rightSidebar)) return;

    const composer = findChatComposer(doc);
    if (!composer || !composer.isConnected) return;
    if (
      doc.activeElement !== composer &&
      !(doc.activeElement && composer.contains(doc.activeElement))
    ) {
      focusComposerSafely(doc, composer);
    }

    // Re-assert focus right after Facebook's React FocusScope click handlers settle
    scheduleTimer(() => {
      if (canSafelyFocusComposer()) {
        const active = doc.activeElement;
        if (
          !active ||
          active === doc.body ||
          active === doc.documentElement ||
          isMessageRowContainer(active)
        ) {
          tryFocusComposer();
        }
      }
    }, 16);
  };

  const onFocusIn = (event: FocusEvent): void => {
    if (!isTypeEverywhereActive()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || isEditableElement(target)) return;
    if (target.closest(EXCLUDED_CONTEXT_SELECTOR)) return;

    const main = target.closest<HTMLElement>('[role="main"]');
    if (!main || main !== findActiveMainContainer(doc)) return;
    if (isInteractiveClickTarget(target, main)) return;

    // Facebook's roving-tabindex message rows (`div[data-scope="messages_table"]`) steal focus
    // whenever any message or whitespace beside a bubble is clicked -> gently return focus to composer!
    if (!isMessageRowContainer(target)) return;

    scheduleTimer(() => {
      const active = doc.activeElement;
      if (active === target || active === doc.body || active === doc.documentElement) {
        tryFocusComposer();
      }
    }, 24);
  };

  const scheduleRouteFocus = (): void => {
    if (!started || !isTypeEverywhereActive()) return;
    if (isMessengerMediaRoute(window.location.pathname)) return;
    scheduleTimer(tryFocusComposer, 80);
    scheduleTimer(tryFocusComposer, 260);
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('keydown', onKeyDown, true);
      doc.addEventListener('pointerdown', onPointerDown, true);
      window.addEventListener('pointerup', onPointerUp, true);
      window.addEventListener('pointercancel', onPointerUp, true);
      doc.addEventListener('click', onClick, false);
      doc.addEventListener('focusin', onFocusIn, false);
      scheduleRouteFocus();
    },

    onRouteChange() {
      scheduleRouteFocus();
    },

    destroy() {
      clearPendingTimers();
      if (!started) return;
      doc.removeEventListener('keydown', onKeyDown, true);
      doc.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      doc.removeEventListener('click', onClick, false);
      doc.removeEventListener('focusin', onFocusIn, false);
      isPointerDown = false;
      hadSelectionOnDown = false;
      started = false;
    },
  };
}
