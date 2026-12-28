// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { findActiveMainContainer, isElementCssOrAttrHidden } from '../messenger/domDetector';

export interface EnterSwapOptions {
  isEnabled: () => boolean;
}

export interface EnterSwapController {
  start: () => void;
  destroy: () => void;
}

const SEND_BUTTON_PATTERNS = [/nhấn enter để gửi/i, /press enter to send/i, /^gửi$/i, /^send$/i];

function findComposerForTarget(doc: Document, target: EventTarget | null): HTMLElement | null {
  const el = target instanceof HTMLElement ? target : doc.activeElement;
  if (!(el instanceof HTMLElement)) return null;
  const composer = el.closest<HTMLElement>('[role="textbox"][contenteditable="true"]');
  if (!composer) return null;
  if (!composer.closest('[role="main"]')) return null;
  if (composer.closest('[role="dialog"], [role="navigation"]')) return null;
  return composer;
}

function hasVisibleAutocompleteListbox(doc: Document): boolean {
  const listboxes = Array.from(doc.querySelectorAll<HTMLElement>('[role="listbox"]'));
  for (const lb of listboxes) {
    if (lb.closest('[role="navigation"]')) continue;
    // Ancestors count too: Facebook can leave a closed listbox mounted inside a hidden wrapper
    if (!isElementCssOrAttrHidden(lb)) return true;
  }
  return false;
}

function findNativeSendButton(doc: Document): HTMLElement | null {
  const main = findActiveMainContainer(doc);
  if (!main) return null;
  const buttons = Array.from(main.querySelectorAll<HTMLElement>('button, [role="button"]'));
  for (const btn of buttons) {
    if (btn.closest('[role="dialog"], [role="menu"], [role="grid"]')) continue;
    const label = (btn.getAttribute('aria-label') ?? btn.getAttribute('title') ?? '').trim();
    if (label && SEND_BUTTON_PATTERNS.some((rx) => rx.test(label))) {
      return btn;
    }
  }
  return null;
}

export function createEnterSwapController(
  doc: Document,
  options: EnterSwapOptions,
): EnterSwapController {
  let started = false;
  let isSyntheticEnter = false;

  const onKeyDownCapture = (event: KeyboardEvent): void => {
    if (!options.isEnabled() || isSyntheticEnter) return;
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    if (event.key !== 'Enter') return;

    const composer = findComposerForTarget(doc, event.target);
    if (!composer) return;
    if (hasVisibleAutocompleteListbox(doc)) return;

    // 1. Plain Enter -> insert newline instead of sending
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const dispatchTarget = event.target instanceof HTMLElement ? event.target : composer;
      const shiftEnterEvt = new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      });

      isSyntheticEnter = true;
      let notHandled: boolean;
      try {
        notHandled = dispatchTarget.dispatchEvent(shiftEnterEvt);
      } finally {
        isSyntheticEnter = false;
      }

      if (notHandled && typeof InputEvent !== 'undefined') {
        dispatchTarget.dispatchEvent(
          new InputEvent('beforeinput', {
            inputType: 'insertLineBreak',
            bubbles: true,
            cancelable: true,
          }),
        );
      }
      return;
    }

    // 2. Cmd+Enter (macOS) or Ctrl+Enter -> send message
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
      event.preventDefault();
      event.stopImmediatePropagation();

      const sendBtn = findNativeSendButton(doc);
      if (sendBtn) {
        sendBtn.click();
        return;
      }

      const dispatchTarget = event.target instanceof HTMLElement ? event.target : composer;
      isSyntheticEnter = true;
      try {
        dispatchTarget.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13,
            shiftKey: false,
            metaKey: false,
            ctrlKey: false,
            bubbles: true,
            cancelable: true,
          }),
        );
      } finally {
        isSyntheticEnter = false;
      }
    }
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('keydown', onKeyDownCapture, true);
    },

    destroy() {
      if (!started) return;
      doc.removeEventListener('keydown', onKeyDownCapture, true);
      started = false;
    },
  };
}
