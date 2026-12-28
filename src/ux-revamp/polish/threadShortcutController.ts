// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import {
  findChatRowCards,
  findRightSidebarContainer,
  hasOpenFacebookDialogOrMenu,
  isElementCssOrAttrHidden,
  type ChatRowCardRef,
} from '../messenger/domDetector';
import { findChatComposer, isEditableElement } from './instantTypeController';
import { SETTINGS_MODAL_HOST_ID } from './settingsModalController';

export interface ThreadShortcutOptions {
  isEnabled: () => boolean;
}

export interface ThreadShortcutController {
  start: () => void;
  destroy: () => void;
}

/** How long a jump counts as "in progress" while the URL still shows the previous chat. */
const PENDING_JUMP_MS = 1500;

type Jump = { step: 1 | -1 } | { index: number };

function parseJump(event: KeyboardEvent): Jump | null {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.code === 'ArrowDown') return { step: 1 };
  if (event.code === 'ArrowUp') return { step: -1 };
  // Match the physical key: Option+digit types symbols on macOS. Numpad digits stay free for Alt codes.
  const digit = event.code.match(/^Digit([1-9])$/);
  return digit ? { index: Number(digit[1]) - 1 } : null;
}

export function createThreadShortcutController(
  doc: Document,
  options: ThreadShortcutOptions,
): ThreadShortcutController {
  let started = false;
  let pendingJump: { href: string; fromPath: string; at: number } | null = null;

  const findCurrentIndex = (rows: ChatRowCardRef[]): number => {
    const path = window.location.pathname;
    if (
      pendingJump &&
      pendingJump.fromPath === path &&
      Date.now() - pendingJump.at < PENDING_JUMP_MS
    ) {
      const { href } = pendingJump;
      return rows.findIndex((row) => row.href === href);
    }
    const byPath = rows.findIndex((row) => `${path}/`.startsWith(`${row.href}/`));
    return byPath >= 0 ? byPath : rows.findIndex((row) => row.isActive);
  };

  const isBlocked = (target: EventTarget | null): boolean => {
    if (doc.getElementById(SETTINGS_MODAL_HOST_ID)) {
      return true;
    }
    if (isEditableElement(target)) {
      const composer = findChatComposer(doc);
      if (!composer || !(target instanceof Node) || !composer.contains(target)) return true;
    }
    return hasOpenFacebookDialogOrMenu(doc, findRightSidebarContainer(doc));
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!options.isEnabled() || event.defaultPrevented || event.isComposing) return;
    const jump = parseJump(event);
    if (!jump || isBlocked(event.target)) return;

    const rows = findChatRowCards(doc).filter((row) => !isElementCssOrAttrHidden(row.anchor));
    if (rows.length === 0) return;

    event.preventDefault();
    event.stopPropagation();
    // Holding the key would open, and mark as read, every chat on the way
    if (event.repeat) return;

    const current = findCurrentIndex(rows);
    const next = 'index' in jump ? jump.index : current + jump.step;
    const row = rows[next];
    if (!row || next === current) return;

    pendingJump = { href: row.href, fromPath: window.location.pathname, at: Date.now() };
    row.anchor.click();
    row.anchor.scrollIntoView?.({ block: 'nearest' });
  };

  return {
    start() {
      if (started) return;
      started = true;
      doc.addEventListener('keydown', onKeyDown, true);
    },

    destroy() {
      if (started) {
        doc.removeEventListener('keydown', onKeyDown, true);
        started = false;
      }
      pendingJump = null;
    },
  };
}
